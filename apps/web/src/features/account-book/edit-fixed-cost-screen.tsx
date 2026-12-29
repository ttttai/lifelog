import {
  effectiveMonthProblem,
  type Group,
  type YearMonth,
} from "@lifelog/contract";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useId, useRef } from "react";
import { ConflictDialog } from "../../components/conflict-dialog";
import { DeleteAction } from "../../components/delete-action";
import { CancelButton, SaveButton } from "../../components/form-header";
import {
  BackButton,
  ItemDeleted,
  ItemLoading,
} from "../../components/item-placeholders";
import { clampMonth } from "../../components/month-field";
import { Screen } from "../../components/screen";
import { SubHeader } from "../../components/sub-header";
import { isNotFound } from "../../lib/api-client";
import type { CategoryPickerSlot } from "../../lib/category-choice";
import { hasFailed } from "../../lib/query-client";
import { useEditing } from "../../lib/use-editing";
import { EndFixedCost } from "./end-fixed-cost";
import { FixedCostForm } from "./fixed-cost-form";
import {
  changeableMonths,
  changeNotes,
  contentAt,
} from "./fixed-cost-form-values";
import { fixedCostsQuery } from "./fixed-cost-queries";
import {
  useChangeFixedCost,
  useDeleteFixedCost,
  useEndFixedCost,
} from "./use-fixed-cost-mutations";

type Props = {
  group: Group;
  fixedCostId: string;
  thisMonth: YearMonth;
  /** 最初に選んでおく月。省略するか、変えられない月なら、今月に一番近い月。 */
  from?: YearMonth;
  categoryPicker: CategoryPickerSlot;
  onClose: () => void;
};

export function EditFixedCostScreen({
  group,
  fixedCostId,
  thisMonth,
  from,
  categoryPicker,
  onClose,
}: Props) {
  const formId = useId();
  const query = useQuery({
    ...fixedCostsQuery(group.id),
    // 一覧になければ、削除されている。
    select: ({ fixedCosts }) =>
      fixedCosts.find(({ id }) => id === fixedCostId) ?? null,
  });
  const update = useChangeFixedCost(group.id, fixedCostId);
  const end = useEndFixedCost(group.id, fixedCostId);
  const remove = useDeleteFixedCost(group.id, fixedCostId);
  const { opened, loads, follow, conflict, showDeleted, handleSaveError } =
    useEditing(query);
  const saveButton = useRef<HTMLButtonElement>(null);
  // 保存と終了は同じversionを送る。重なると自分とぶつかるので、1つずつにする。
  const writing = useRef(false);
  const months = opened && {
    label: "いつから変えるか",
    ...changeableMonths(opened),
  };

  // 中身が入れ替わっても見出しは残す。作り直すと、見出しに移したフォーカスが外れる。
  return (
    <Screen className="px-5 pt-1 pb-4">
      <SubHeader
        title="固定費を編集"
        leading={
          opened ? (
            <CancelButton onCancel={onClose} />
          ) : (
            <BackButton onBack={onClose} />
          )
        }
        action={
          opened && (
            <SaveButton
              ref={saveButton}
              form={formId}
              saving={update.isPending || update.isSuccess || end.isPending}
            />
          )
        }
      />
      {opened === undefined && (
        <ItemLoading
          failureMessage="固定費を読み込めませんでした"
          failed={hasFailed(query)}
          retrying={query.isFetching}
          onRetry={() => query.refetch()}
        />
      )}
      {opened === null && (
        <ItemDeleted message="この固定費は削除されています">
          <Link
            to="/account-book"
            search={{ tab: "fixed-costs" }}
            replace
            className="text-link underline"
          >
            家計簿へ戻る
          </Link>
        </ItemDeleted>
      )}
      {opened && months && (
        <>
          <FixedCostForm
            // 最新を読み込んだら、入力を置き換える。
            key={loads}
            id={formId}
            group={group}
            initialName={opened.name}
            initialMonth={
              from && !effectiveMonthProblem(opened, from)
                ? from
                : clampMonth(thisMonth, months)
            }
            months={months}
            contentAt={(month) => contentAt(opened, month, group)}
            notesFor={(month, content) =>
              changeNotes({ cost: opened, month, content, thisMonth, group })
            }
            categoryPicker={categoryPicker}
            onSave={({ startMonth, ...content }, onError) => {
              if (writing.current) {
                onError();
                return;
              }
              writing.current = true;
              update.mutate(
                {
                  ...content,
                  effectiveMonth: startMonth,
                  version: opened.version,
                },
                {
                  onSuccess: () => onClose(),
                  onError: (error) => {
                    writing.current = false;
                    handleSaveError(error, onError);
                  },
                },
              );
            }}
          />
          <div className="mt-auto">
            <EndFixedCost
              cost={opened}
              thisMonth={thisMonth}
              pending={end.isPending}
              onChange={(endMonth, onDone) => {
                if (writing.current) return;
                writing.current = true;
                end.mutate(
                  { endMonth, version: opened.version },
                  {
                    onSuccess: (saved) => {
                      follow(saved);
                      onDone(false);
                    },
                    // 先に変更されていたことは、別の画面で伝える。
                    onError: (error) =>
                      handleSaveError(error, (rest) => onDone(Boolean(rest))),
                    onSettled: () => {
                      writing.current = false;
                    },
                  },
                );
              }}
            />
            <DeleteAction
              label="固定費を削除"
              name={opened.name}
              description="過去の月の記録からも消えます。過去の記録を残すには「終了」を使ってください"
              pending={remove.isPending || remove.isSuccess}
              failed={remove.isError}
              onDelete={(onError) =>
                remove.mutate(undefined, {
                  onSuccess: () => onClose(),
                  onError: (error) => {
                    if (isNotFound(error)) showDeleted();
                    else onError();
                  },
                })
              }
              onReset={remove.reset}
            />
          </div>
        </>
      )}
      {conflict && (
        <ConflictDialog conflict={conflict} saveButton={saveButton} />
      )}
    </Screen>
  );
}
