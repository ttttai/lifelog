import type { Group } from "@lifelog/contract";
import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { DeleteAction } from "../../components/delete-action";
import { CancelButton, SaveButton } from "../../components/form-header";
import {
  BackButton,
  ItemDeleted,
  ItemLoading,
} from "../../components/item-placeholders";
import { Screen } from "../../components/screen";
import { SubHeader } from "../../components/sub-header";
import { isNotFound } from "../../lib/api-client";
import { hasFailed } from "../../lib/query-client";
import { useEditing } from "../../lib/use-editing";
import { AccountForm } from "./account-form";
import { assetsQuery } from "./asset-queries";
import {
  useDeleteAssetAccount,
  useUpdateAssetAccount,
} from "./use-asset-mutations";

type Props = {
  group: Group;
  accountId: string;
  onClose: () => void;
  onSaved: () => void;
};

export function EditAccountScreen({
  group,
  accountId,
  onClose,
  onSaved,
}: Props) {
  const formId = useId();
  const query = useQuery({
    ...assetsQuery(group.id),
    // 一覧になければ、削除されている。
    select: ({ accounts }) =>
      accounts.find(({ id }) => id === accountId) ?? null,
  });
  const update = useUpdateAssetAccount(group.id, accountId);
  const remove = useDeleteAssetAccount(group.id, accountId);
  const { opened, showDeleted, handleSaveError } = useEditing(query);

  // 中身が入れ替わっても見出しは残す。作り直すと、見出しに移したフォーカスが外れる。
  return (
    <Screen className="px-5 pt-1 pb-4">
      <SubHeader
        title="口座を編集"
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
              form={formId}
              saving={update.isPending || update.isSuccess}
            />
          )
        }
      />
      {opened === undefined && (
        <ItemLoading
          failureMessage="口座を読み込めませんでした"
          failed={hasFailed(query)}
          retrying={query.isFetching}
          onRetry={() => query.refetch()}
        />
      )}
      {opened === null && (
        <ItemDeleted message="この口座は削除されています">
          <button
            type="button"
            onClick={() => onClose()}
            className="cursor-pointer text-link underline"
          >
            前の画面へ戻る
          </button>
        </ItemDeleted>
      )}
      {opened && (
        <>
          <AccountForm
            id={formId}
            group={group}
            initialValues={opened}
            onSave={({ name, kind, memberId }, onError) =>
              update.mutate(
                { name, kind, memberId },
                {
                  onSuccess: () => onSaved(),
                  onError: (error) => handleSaveError(error, onError),
                },
              )
            }
          />
          <DeleteAction
            label="口座を削除"
            name={opened.name}
            description="過去の月の金額もすべて消えます。解約した口座は、0円と記録すれば、過去の金額が残ります"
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
        </>
      )}
    </Screen>
  );
}
