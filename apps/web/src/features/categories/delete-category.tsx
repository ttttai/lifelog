import {
  type Category,
  type CategoryUsage,
  canMoveRecords,
  type Group,
} from "@lifelog/contract";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { CategoryLabel } from "../../components/category-label";
import { ChoiceRow } from "../../components/choice-row";
import { ConfirmDialog } from "../../components/ui/confirm-dialog";
import { Sheet } from "../../components/ui/sheet";
import { ApiError, isNotFound } from "../../lib/api-client";
import type { CategoryChoice } from "../../lib/category-choice";
import { focusHeading } from "../../lib/focus-heading";
import { kindTexts } from "./category-kinds";
import { categoriesQuery } from "./category-queries";
import {
  useCheckCategoryUsage,
  useDeleteCategory,
} from "./use-category-mutations";

/** 移す先を選ぶ画面の開け閉め。ブラウザの「戻る」でも閉じる。 */
export type MoveSheet = {
  isOpen: boolean;
  open: () => void;
  close: () => void;
};

type Props = {
  group: Group;
  category: Category;
  sheet: MoveSheet;
  /** 記録を読み直すために、変わったかもしれないときに呼ぶ。 */
  onChange: () => void;
  onDeleted: () => void;
  /** 相手が先に削除していた。 */
  onMissing: () => void;
};

/** 編集画面の一番下に置く、カテゴリを削除するボタン。使っている記録があれば、移す先を選んでから消す。 */
export function DeleteCategory({
  group,
  category: { id, kind, name },
  sheet,
  onChange,
  onDeleted,
  onMissing,
}: Props) {
  const check = useCheckCategoryUsage(group.id, id);
  const remove = useDeleteCategory(group.id, kind, id, onChange);
  const [usage, setUsage] = useState<CategoryUsage>();
  // moveToは、nullが「なし」、undefinedが移す記録のないとき。
  const [confirming, setConfirming] = useState<{
    moveTo?: CategoryChoice | null;
  }>();
  // 描き直すまで状態は変わらないので、続けて押された分はここで防ぐ。
  const busy = useRef(false);
  const choosing = useRef(false);
  const button = useRef<HTMLButtonElement>(null);
  const uses = usage && describeUsage(kindTexts[kind].record, usage);

  const start = () => {
    if (busy.current) return;
    busy.current = true;
    check.mutate(undefined, {
      onSuccess: (latest) => {
        setUsage(latest);
        if (latest.records + latest.fixedCosts === 0) setConfirming({});
        else sheet.open();
      },
      onError: (error) => {
        if (isNotFound(error)) onMissing();
      },
      onSettled: () => {
        busy.current = false;
      },
    });
  };
  const returnFocus = () => {
    // 相手が先に削除していれば、削除のボタンはない。
    if (button.current) button.current.focus();
    else focusHeading();
  };

  return (
    <div className="mt-auto flex flex-col items-center pt-8">
      {check.isError && (
        <p role="alert" className="text-center text-[13px]/[19px] text-danger">
          使っている{kindTexts[kind].record}
          を確かめられませんでした。もう一度お試しください
        </p>
      )}
      <button
        ref={button}
        type="button"
        aria-disabled={check.isPending || undefined}
        onClick={start}
        className="min-h-11 cursor-pointer px-4 text-sm font-medium text-danger"
      >
        カテゴリを削除
      </button>
      {sheet.isOpen && uses && (
        <MoveToSheet
          group={group}
          category={{ id, kind, name }}
          uses={uses}
          onSelect={(moveTo) => {
            choosing.current = true;
            setConfirming({ moveTo });
            sheet.close();
          }}
          onClose={sheet.close}
          onReturnFocus={() => {
            // 選んだ後は、続けて確認の画面が開く。
            if (!choosing.current) returnFocus();
            choosing.current = false;
          }}
        />
      )}
      {confirming && (
        <ConfirmDialog
          title={`「${name}」を削除しますか？`}
          description={`${describeMove(kind, uses, confirming.moveTo)}\n削除すると、元に戻せません。`}
          cancelLabel="キャンセル"
          actionLabel={
            confirming.moveTo === undefined ? "削除する" : "移して削除"
          }
          danger
          pending={remove.isPending || remove.isSuccess}
          error={remove.isError ? failureOf(remove.error) : undefined}
          onCancel={() => {
            setConfirming(undefined);
            remove.reset();
          }}
          onAction={() => {
            if (busy.current) return;
            busy.current = true;
            const { moveTo } = confirming;
            remove.mutate(moveTo ? moveTo.id : moveTo, {
              onSuccess: onDeleted,
              onError: (error) => {
                busy.current = false;
                if (isNotFound(error)) onMissing();
              },
            });
          }}
          onReturnFocus={returnFocus}
        />
      )}
    </div>
  );
}

const describeUsage = (
  record: string,
  { records, fixedCosts }: CategoryUsage,
) =>
  [
    records > 0 && `${record}${records}件`,
    fixedCosts > 0 && `固定費${fixedCosts}件`,
  ]
    .filter(Boolean)
    .join("と");

function describeMove(
  kind: Category["kind"],
  uses: string | undefined,
  moveTo: CategoryChoice | null | undefined,
) {
  if (moveTo === undefined) {
    return `このカテゴリを使っている${kindTexts[kind].record}はありません。`;
  }
  if (moveTo === null) {
    return `${uses}のカテゴリを「なし」にしてから削除します。`;
  }
  const move = `${uses}を「${moveTo.name}」に移してから削除します。`;
  return kind === "event"
    ? move
    : `${move}金額や日付、月の合計は変わりません。`;
}

const failureOf = (error: unknown) =>
  error instanceof ApiError && error.code === "version_conflict"
    ? "使っている記録か移す先が変わったため、削除できませんでした。「キャンセル」を押して、もう一度やり直してください"
    : "削除できませんでした。もう一度お試しください";

function MoveToSheet({
  group,
  category: { id, kind, name },
  uses,
  onSelect,
  onClose,
  onReturnFocus,
}: {
  group: Group;
  category: Pick<Category, "id" | "kind" | "name">;
  uses: string;
  onSelect: (moveTo: CategoryChoice | null) => void;
  onClose: () => void;
  onReturnFocus: () => void;
}) {
  const { data } = useQuery(categoriesQuery(group.id, kind));
  const choices =
    data?.categories.filter((each) => canMoveRecords({ id, kind }, each)) ?? [];
  const canMoveToNone = canMoveRecords({ id, kind }, null);
  return (
    <Sheet
      title="移す先のカテゴリ"
      fixedHeight
      onClose={onClose}
      onReturnFocus={onReturnFocus}
    >
      <p className="-mt-2 mb-3 px-1 text-[13px]/[19px] wrap-anywhere text-sub">
        「{name}」の{uses}を移します
      </p>
      <ul className="flex flex-col gap-1.5">
        {canMoveToNone && (
          <li>
            <ChoiceRow selected={false} onClick={() => onSelect(null)}>
              <span className="self-center text-sm font-medium">なし</span>
            </ChoiceRow>
          </li>
        )}
        {choices.map((choice) => (
          <li key={choice.id}>
            <ChoiceRow selected={false} onClick={() => onSelect(choice)}>
              <span className="min-w-0 self-center py-2 text-sm font-medium">
                <CategoryLabel category={choice} />
              </span>
            </ChoiceRow>
          </li>
        ))}
      </ul>
      {!canMoveToNone && choices.length === 0 && (
        <p className="px-1 text-sm text-sub">
          移せるカテゴリがありません。先に、ほかのカテゴリを追加するか、表示してください
        </p>
      )}
    </Sheet>
  );
}
