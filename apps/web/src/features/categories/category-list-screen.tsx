import type { Category, CategoryKind, Group } from "@lifelog/contract";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { flushSync } from "react-dom";
import { ItemLoading } from "../../components/item-placeholders";
import { LoadErrorNotice } from "../../components/load-error";
import { NoticeStack } from "../../components/saved-notice";
import { Screen } from "../../components/screen";
import {
  BackLink,
  headerActionClass,
  SubHeader,
} from "../../components/sub-header";
import { buttonVariants } from "../../components/ui/button";
import { hasFailed } from "../../lib/query-client";
import { useRepeatedTap } from "../../lib/use-repeated-tap";
import { categorySearch, kindTexts } from "./category-kinds";
import { moveShown } from "./category-list";
import { categoriesQuery } from "./category-queries";
import { CategoryRow } from "./category-row";
import { KindSwitch } from "./kind-switch";
import { createRowFocus } from "./row-focus";
import { useCategoryChanges } from "./use-category-changes";
import { useRowDrag } from "./use-row-drag";

const ADD = "カテゴリを追加";

type Props = {
  group: Group;
  kind: CategoryKind;
  onKindChange: (kind: CategoryKind) => void;
};

export function CategoryListScreen({ group, kind, onKindChange }: Props) {
  const { data } = useQuery(categoriesQuery(group.id, kind));
  const isEmpty = data?.categories.length === 0;
  // 保存を待つ間に種類を切り替えても、失敗した理由を、その種類に戻ったときに出す。
  const [failures, setFailures] = useState<
    Partial<Record<CategoryKind, string>>
  >({});

  return (
    <Screen className="px-5 pt-1">
      <SubHeader
        title="カテゴリ"
        leading={<BackLink to="/settings" />}
        action={
          // 1件もなければ、下のボタンだけにする。
          !isEmpty && (
            <Link
              to="/settings/categories/new"
              search={categorySearch(kind)}
              aria-label={ADD}
              className={headerActionClass}
            >
              追加
            </Link>
          )
        }
      />
      <div className="-mx-1 pt-2">
        <KindSwitch value={kind} onChange={onKindChange} />
      </div>
      {/* 前の種類の知らせや、動かしている途中の行を残さない。 */}
      <CategoryList
        key={kind}
        group={group}
        kind={kind}
        failure={failures[kind]}
        onFailureChange={(failure) =>
          setFailures((current) => ({ ...current, [kind]: failure }))
        }
      />
    </Screen>
  );
}

type ListProps = {
  group: Group;
  kind: CategoryKind;
  /** 最後に変更を保存できなかった理由。 */
  failure?: string;
  onFailureChange: (failure: string | undefined) => void;
};

function CategoryList({ group, kind, failure, onFailureChange }: ListProps) {
  const query = useQuery(categoriesQuery(group.id, kind));
  const changes = useCategoryChanges(
    group.id,
    kind,
    query.data?.categories,
    onFailureChange,
  );
  // 動かした結果などの読み上げ。
  const [message, setMessage] = useState("");
  const [focus] = useState(createRowFocus);
  const repeatedTap = useRepeatedTap();
  const helpId = useId();

  const move = (categories: Category[], from: number, to: number) => {
    const shown = categories.filter(({ hidden }) => !hidden);
    const moved = shown[from];
    if (!moved || to < 0 || to >= shown.length) return;
    const categoryIds = moveShown(categories, from, to).map(({ id }) => id);
    changes.change({ type: "order", categoryIds }, () => setMessage(""));
    // すぐに描き直し、続けて押した分は動かした後の並びから数える。
    flushSync(() =>
      setMessage(`${moved.name}を${shown.length}件中${to + 1}番目に移しました`),
    );
    focus.showRow(`handle:${moved.id}`);
  };
  const toggle = ({ id, name, hidden }: Category) => {
    if (repeatedTap.isRepeated(id)) return;
    repeatedTap.remember(id);
    changes.change(
      { type: "visibility", categoryId: id, hidden: !hidden },
      () => setMessage(""),
    );
    flushSync(() =>
      setMessage(`${name}を${hidden ? "表示" : "非表示に"}しました`),
    );
  };

  const drag = useRowDrag<Category>({
    // 続けてやめても、もう一度読み上げるように、前の文を消しておく。
    onStart: () => setMessage(""),
    // 動かしている間に相手が並び替えていても、増減がなければ、後から離した方の並びにする。
    onDrop: move,
    onCancel: () => setMessage("並び替えをやめました"),
  });
  const categories = drag.current?.rows ?? changes.categories;
  const shown = categories?.filter(({ hidden }) => !hidden) ?? [];
  const hidden = categories?.filter(({ hidden }) => hidden) ?? [];
  const isEmpty = categories?.length === 0;
  const loadFailed = hasFailed(query);

  const rowProps = (category: Category) => ({
    category,
    linkRef: focus.ref(`link:${category.id}`),
    toggleRef: focus.ref(`toggle:${category.id}`),
    onToggle: () => toggle(category),
  });

  return (
    <div
      ref={focus.screenRef}
      className="flex flex-1 flex-col"
      onClickCapture={repeatedTap.onClickCapture}
    >
      <p role="status" className="sr-only">
        {message}
      </p>
      {!categories && (
        <ItemLoading
          failureMessage="カテゴリを読み込めませんでした"
          failed={loadFailed}
          retrying={query.isFetching}
          onRetry={() => query.refetch()}
        />
      )}
      {isEmpty && (
        <div className="flex flex-1 flex-col items-center justify-center gap-5">
          <p className="text-center text-sm text-balance text-sub">
            {kindTexts[kind].empty}
          </p>
          <Link
            ref={focus.ref("add")}
            to="/settings/categories/new"
            search={categorySearch(kind)}
            className={buttonVariants()}
          >
            {ADD}
          </Link>
        </div>
      )}
      {categories && !isEmpty && (
        <>
          <p id={helpId} hidden>
            上下の矢印キーでも動かせます
          </p>
          {shown.length > 0 && (
            <ul className="mt-2">
              {shown.map((category, index) => (
                <CategoryRow
                  key={category.id}
                  {...rowProps(category)}
                  handle={{
                    ref: focus.ref(
                      `handle:${category.id}`,
                      `toggle:${category.id}`,
                    ),
                    descriptionId: helpId,
                    onPointerDown: (event) =>
                      drag.start(event, categories, index),
                    onMove: (by) => {
                      if (!drag.current) move(categories, index, index + by);
                    },
                  }}
                  dragging={
                    drag.current &&
                    (drag.current.from === index ? "self" : "other")
                  }
                  style={drag.styleOf(index)}
                />
              ))}
            </ul>
          )}
          {hidden.length > 0 && (
            <section aria-labelledby={`${helpId}-hidden`}>
              <h2
                id={`${helpId}-hidden`}
                className="mt-6 text-xs font-bold text-sub"
              >
                非表示のカテゴリ
              </h2>
              <ul>
                {hidden.map((category) => (
                  <CategoryRow key={category.id} {...rowProps(category)} />
                ))}
              </ul>
            </section>
          )}
          <p className="my-4 text-xs/[17px] text-pretty text-sub">
            左の印を持って動かすと並び替え、名前をタップすると名前と色を変えられます。非表示にしても、
            {kindTexts[kind].keeps}。
          </p>
          {/* 長い一覧の途中でも見え、最後までスクロールすれば行に重ならない。 */}
          <NoticeStack className="sticky bottom-[calc(12px+env(safe-area-inset-bottom))] z-20 mt-auto">
            {loadFailed && (
              <LoadErrorNotice
                retrying={query.isFetching}
                onRetry={() => query.refetch()}
                buttonRef={focus.ref("retry")}
              />
            )}
            {failure && (
              <p
                role="alert"
                className="rounded-xl border border-line bg-white px-4 py-3 text-sm text-danger shadow-lg"
              >
                {failure}
              </p>
            )}
          </NoticeStack>
        </>
      )}
    </div>
  );
}
