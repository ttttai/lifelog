import type { Group, LocalDate, Transaction } from "@lifelog/contract";
import { useQuery } from "@tanstack/react-query";
import { useId, useRef } from "react";
import { ConflictDialog } from "../../components/conflict-dialog";
import { DeleteAction } from "../../components/delete-action";
import { CancelButton, SaveButton } from "../../components/form-header";
import { BackButton, ItemLoading } from "../../components/item-placeholders";
import { Screen } from "../../components/screen";
import { SubHeader } from "../../components/sub-header";
import { isNotFound } from "../../lib/api-client";
import type {
  CategoryGridSlot,
  CategoryPickerSlot,
} from "../../lib/category-choice";
import { hasFailed } from "../../lib/query-client";
import { useEditing } from "../../lib/use-editing";
import { formatYen } from "../../lib/yen";
import { EntryDeleted } from "./entry-deleted";
import { TransactionForm } from "./transaction-form";
import { editValues } from "./transaction-form-values";
import { transactionQuery } from "./transaction-queries";
import {
  useDeleteTransaction,
  useUpdateTransaction,
} from "./use-transaction-mutations";

const kindNames = { expense: "支出", income: "収入" };

type Props = {
  group: Group;
  transactionId: string;
  categoryGrid: CategoryGridSlot;
  categoryPicker: CategoryPickerSlot;
  /** 削除されていたときに、onCloseで戻るボタンの名前。 */
  backLabel: string;
  /** 日付がわかっていれば渡す。 */
  onClose: (date?: LocalDate) => void;
  onSaved: (transaction: Transaction) => void;
};

export function EditTransactionScreen({
  group,
  transactionId,
  categoryGrid,
  categoryPicker,
  backLabel,
  onClose,
  onSaved,
}: Props) {
  const formId = useId();
  const query = useQuery(transactionQuery(group.id, transactionId));
  const update = useUpdateTransaction(group.id, transactionId);
  const remove = useDeleteTransaction(group.id, transactionId);
  const { opened, conflict, showDeleted, handleSaveError } = useEditing(query);
  const saveButton = useRef<HTMLButtonElement>(null);
  // 読み込むまでと、削除されていたときは、どちらかわからない。
  const kindName = opened ? kindNames[opened.kind] : "";

  // 中身が入れ替わっても見出しは残す。作り直すと、見出しに移したフォーカスが外れる。
  return (
    <Screen className="px-5 pt-1 pb-4 has-data-amount-keypad:pb-0">
      <SubHeader
        title={kindName ? `${kindName}を編集` : "編集"}
        leading={
          opened ? (
            <CancelButton onCancel={() => onClose(opened.date)} />
          ) : (
            <BackButton onBack={() => onClose(query.data?.date)} />
          )
        }
        action={
          opened && (
            <SaveButton
              ref={saveButton}
              form={formId}
              saving={update.isPending || update.isSuccess}
            />
          )
        }
      />
      {opened === undefined && (
        <ItemLoading
          failureMessage="記録を読み込めませんでした"
          failed={hasFailed(query)}
          retrying={query.isFetching}
          onRetry={() => query.refetch()}
        />
      )}
      {opened === null && (
        <EntryDeleted
          message="この記録は削除されています"
          backLabel={backLabel}
          onBack={() => onClose()}
        />
      )}
      {opened && (
        <>
          <TransactionForm
            // 最新を読み込んだら、入力を置き換える。
            key={opened.version}
            id={formId}
            group={group}
            kind={opened.kind}
            initialValues={editValues(opened, group)}
            startsWithAmount="never"
            categoryGrid={categoryGrid}
            categoryPicker={categoryPicker}
            onSave={(draft, onError) =>
              update.mutate(
                { ...draft, version: opened.version },
                {
                  onSuccess: (transaction) => onSaved(transaction),
                  onError: (error) => handleSaveError(error, onError),
                },
              )
            }
          />
          <DeleteAction
            label={`${kindName}を削除`}
            name={`${opened.category.name} ${formatYen(opened.amount)}`}
            pending={remove.isPending || remove.isSuccess}
            failed={remove.isError}
            onDelete={(onError) =>
              remove.mutate(undefined, {
                onSuccess: () => onClose(opened.date),
                onError: (error) => {
                  if (isNotFound(error)) showDeleted();
                  else onError();
                },
              })
            }
            onReset={remove.reset}
          />
        </>
      )}
      {conflict && (
        <ConflictDialog conflict={conflict} saveButton={saveButton} />
      )}
    </Screen>
  );
}
