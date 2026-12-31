import type { Category, CategoryKind, Group } from "@lifelog/contract";
import { useQuery } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import { CategoryLabel } from "../../components/category-label";
import { ChoiceRow } from "../../components/choice-row";
import { RETRYING, RetryButton } from "../../components/load-error";
import { BackIcon, backClass } from "../../components/sub-header";
import { Button } from "../../components/ui/button";
import { Sheet } from "../../components/ui/sheet";
import type { CategoryChoice } from "../../lib/category-choice";
import { hasFailed } from "../../lib/query-client";
import { retryWithFocus } from "../../lib/retry-with-focus";
import {
  ignoreOpeningTap,
  ignoreRepeatedTap,
} from "../../lib/use-repeated-tap";
import { CategoryForm } from "./category-form";
import { newValues } from "./category-form-values";
import { categoriesQuery } from "./category-queries";
import { useCreateCategory } from "./use-category-mutations";

type Props = {
  group: Group;
  kind: CategoryKind;
  selected: CategoryChoice | null;
  /** 保存してあるもの。非表示になっていても選べる。 */
  saved: CategoryChoice | null;
  /** 一覧に出さないカテゴリの番号。 */
  excluded?: string[];
  /** nullは「なし」。予定のときだけ選べる。 */
  onSelect: (category: CategoryChoice | null) => void;
  /** 選ぶ代わりに、新しく作る欄を出す。 */
  adding: boolean;
  onAdd: () => void;
  /** 作るのをやめて、選ぶ画面に戻る。 */
  onBack: () => void;
  onClose: () => void;
  onReturnFocus: () => void;
};

const focusSheet = (inside: Element | null) =>
  inside?.closest<HTMLElement>("[role=dialog]")?.focus({ preventScroll: true });

/** カテゴリを1つ選ぶ画面。置いている間、開いている。 */
export function CategoryPicker({
  group,
  kind,
  selected,
  saved,
  excluded = [],
  onSelect,
  adding,
  onAdd,
  onBack,
  onClose,
  onReturnFocus,
}: Props) {
  const query = useQuery(categoriesQuery(group.id, kind));
  const categories = query.data?.categories;
  const failed = hasFailed(query);
  // 使っていない色を選んでおくために、一覧を待つ。
  const showsForm = adding && categories !== undefined;
  const list = useRef<HTMLUListElement>(null);
  // 押したボタンは画面が替わると消えるので、フォーカスを移す。
  const cameBack = useRef(false);
  const [enterForm] = useState(() => (form: HTMLElement | null) => {
    if (!form) return;
    cameBack.current = true;
    focusSheet(form);
    // 押したボタンと同じ場所に、色の並びが出てくる。
    return ignoreOpeningTap(form);
  });
  const [enterChoices] = useState(() => (addButton: HTMLElement | null) => {
    if (!addButton || !cameBack.current) return;
    cameBack.current = false;
    addButton.focus();
  });

  return (
    <Sheet
      title={showsForm ? "カテゴリを追加" : "カテゴリ"}
      fixedHeight
      onClose={onClose}
      onReturnFocus={onReturnFocus}
      leading={
        showsForm && (
          <button
            type="button"
            aria-label="戻る"
            onClick={onBack}
            className={backClass}
          >
            <BackIcon />
          </button>
        )
      }
    >
      {showsForm ? (
        <div ref={enterForm} className="px-1">
          <NewCategory
            group={group}
            kind={kind}
            categories={categories}
            onCreated={onSelect}
          />
        </div>
      ) : (
        <>
          <ul ref={list} className="flex flex-col gap-1.5">
            {kind === "event" && (
              <li>
                <ChoiceRow
                  selected={selected === null}
                  onClick={() => onSelect(null)}
                >
                  <span className="self-center text-sm font-medium">なし</span>
                </ChoiceRow>
              </li>
            )}
            {choices(categories, selected, saved)
              .filter(({ id }) => !excluded.includes(id))
              .map(({ id, name, color }) => (
                <li key={id}>
                  <ChoiceRow
                    selected={id === selected?.id}
                    onClick={() => onSelect({ id, name, color })}
                  >
                    <span className="min-w-0 self-center py-2 text-sm font-medium">
                      <CategoryLabel category={{ name, color }} />
                    </span>
                  </ChoiceRow>
                </li>
              ))}
          </ul>
          {categories ? (
            <button
              ref={enterChoices}
              type="button"
              onClick={onAdd}
              className="mt-1 min-h-11 cursor-pointer px-1 text-sm font-medium text-link"
            >
              ＋ カテゴリを追加
            </button>
          ) : (
            <p role="status" className="px-1 pt-3 text-sm text-sub">
              {/* 同じ文のままだと、もう一度失敗しても読み上げられない。 */}
              {!failed
                ? "読み込み中…"
                : query.isFetching
                  ? RETRYING
                  : "カテゴリを読み込めませんでした"}
            </p>
          )}
          {!categories && failed && (
            <RetryButton
              retrying={query.isFetching}
              onRetry={() =>
                retryWithFocus(query.refetch, () => focusSheet(list.current))
              }
              className="mx-1 mt-3 text-sm"
            />
          )}
        </>
      )}
    </Sheet>
  );
}

/** 選べるもの。非表示のものは、保存してあるときだけ保存できる。一覧を読めていない間は、付いているものだけを出す。 */
function choices(
  categories: Category[] | undefined,
  selected: CategoryChoice | null,
  saved: CategoryChoice | null,
): CategoryChoice[] {
  if (categories) {
    return categories.filter(({ id, hidden }) => !hidden || id === saved?.id);
  }
  return [saved, selected?.id === saved?.id ? null : selected].filter(
    (category) => category !== null,
  );
}

// 保存を待つ間に戻ったら、後から選ばれないように、保存ごと切り離す。
function NewCategory({
  group,
  kind,
  categories,
  onCreated,
}: {
  group: Group;
  kind: CategoryKind;
  categories: Category[];
  onCreated: (category: CategoryChoice) => void;
}) {
  const formId = useId();
  const create = useCreateCategory(group.id, kind);
  return (
    <>
      <CategoryForm
        id={formId}
        kind={kind}
        initialValues={newValues(categories)}
        onSave={(draft, onError) =>
          create.mutate(draft, {
            onSuccess: ({ id, name, color }) => onCreated({ id, name, color }),
            onError,
          })
        }
      />
      {/* disabledにするとフォーカスが外れる。二重の送信はフォームで防ぐ。 */}
      <Button
        type="submit"
        form={formId}
        // 保存がすぐに済むと、ダブルタップの間に閉じる。
        onClick={ignoreRepeatedTap}
        aria-disabled={create.isPending || create.isSuccess || undefined}
        className="mt-5"
      >
        保存
      </Button>
    </>
  );
}
