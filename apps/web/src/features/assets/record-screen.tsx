import type { AssetsResponse, Group, YearMonth } from "@lifelog/contract";
import { useQuery } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { DeleteAction } from "../../components/delete-action";
import { CancelButton, SaveButton } from "../../components/form-header";
import { ItemLoading } from "../../components/item-placeholders";
import { ReloadErrorNotice } from "../../components/load-error";
import { Screen } from "../../components/screen";
import { SubHeader } from "../../components/sub-header";
import { Button } from "../../components/ui/button";
import { ApiError } from "../../lib/api-client";
import { monthEndLabel } from "../../lib/date-label";
import { hasFailed } from "../../lib/query-client";
import { AddAccountScreen } from "./add-account-screen";
import { assetsQuery } from "./asset-queries";
import { RecordRows, RecordTotal } from "./record-rows";
import {
  parseRecord,
  type RecordEdits,
  type RecordErrors,
  recordRows,
} from "./record-values";
import {
  useDeleteAssetRecord,
  useSaveAssetRecord,
} from "./use-asset-mutations";

type Props = {
  group: Group;
  month: YearMonth;
  /** 今月。1年より前の月には、年も付ける。 */
  thisMonth: YearMonth;
  /** 口座を追加する画面。入力を残したまま、この画面の代わりに出す。 */
  accountSheet: { isOpen: boolean; open: () => void; close: () => void };
  onClose: () => void;
  onSaved: () => void;
};

/** 月末の資産をまとめて入れる画面。 */
export function RecordScreen({
  group,
  month,
  thisMonth,
  accountSheet,
  onClose,
  onSaved,
}: Props) {
  const formId = useId();
  const query = useQuery(assetsQuery(group.id));
  const save = useSaveAssetRecord(group.id, month);
  const [edits, setEdits] = useState<RecordEdits>({});
  const label = monthEndLabel(month, thisMonth);
  // 追加の画面から戻ったときだけ、押したボタンに戻す。
  const cameBack = useRef(false);

  if (accountSheet.isOpen) {
    return (
      <AddAccountScreen
        group={group}
        amountLabel={`${label}の金額`}
        onCancel={() => {
          cameBack.current = true;
          accountSheet.close();
        }}
        onAdded={({ id }, amount) => {
          cameBack.current = true;
          setEdits((current) => ({ ...current, [id]: amount }));
          accountSheet.close();
        }}
      />
    );
  }

  // 中身が入れ替わっても見出しは残す。作り直すと、見出しに移したフォーカスが外れる。
  return (
    <Screen className="px-5 pt-1 pb-4">
      <SubHeader
        title={`${label}の資産`}
        leading={<CancelButton onCancel={onClose} />}
        action={
          query.data &&
          query.data.accounts.length > 0 && (
            <SaveButton
              form={formId}
              saving={save.isPending || save.isSuccess}
            />
          )
        }
      />
      {query.data ? (
        <RecordForm
          id={formId}
          data={query.data}
          group={group}
          month={month}
          thisMonth={thisMonth}
          edits={edits}
          onEdit={(accountId, amount) =>
            setEdits((current) => ({ ...current, [accountId]: amount }))
          }
          save={save}
          onAddAccount={accountSheet.open}
          addButtonRef={(button) => {
            if (!button || !cameBack.current) return;
            cameBack.current = false;
            button.focus();
          }}
          onClose={onClose}
          onSaved={onSaved}
        />
      ) : (
        <ItemLoading
          failureMessage="資産を読み込めませんでした"
          failed={hasFailed(query)}
          retrying={query.isFetching}
          onRetry={() => query.refetch()}
        />
      )}
      <ReloadErrorNotice queries={[query]} />
    </Screen>
  );
}

const ADD_ACCOUNT = "＋ 口座を追加";

const failureMessage = (error: unknown) =>
  error instanceof ApiError && error.code === "version_conflict"
    ? "口座が変わっています。金額を確かめて、もう一度保存してください"
    : "保存できませんでした。もう一度お試しください";

type FormProps = {
  id: string;
  data: AssetsResponse;
  group: Group;
  month: YearMonth;
  thisMonth: YearMonth;
  edits: RecordEdits;
  onEdit: (accountId: string, amount: string) => void;
  save: ReturnType<typeof useSaveAssetRecord>;
  onAddAccount: () => void;
  addButtonRef: (button: HTMLButtonElement | null) => void;
  onClose: () => void;
  onSaved: () => void;
};

function RecordForm({
  id,
  data,
  group,
  month,
  thisMonth,
  edits,
  onEdit,
  save,
  onAddAccount,
  addButtonRef,
  onClose,
  onSaved,
}: FormProps) {
  const form = useRef<HTMLFormElement>(null);
  const remove = useDeleteAssetRecord(group.id, month);
  const [errors, setErrors] = useState<RecordErrors>({});
  // 描き直すまで保存中とわからないので、続けて押された分はここで防ぐ。
  const sending = useRef(false);
  const rows = recordRows(data, month);
  const isRecorded = data.records.some((record) => record.month === month);
  const previous = data.records.findLast((record) => record.month < month);
  const previousLabel = previous && monthEndLabel(previous.month, month);

  const submit = () => {
    if (sending.current) return;
    const parsed = parseRecord(rows, edits);
    if (parsed.errors) {
      const next = parsed.errors;
      flushSync(() => setErrors(next));
      form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
      return;
    }
    setErrors({});
    sending.current = true;
    save.mutate(parsed.balances, {
      onSuccess: () => onSaved(),
      onError: () => {
        sending.current = false;
      },
    });
  };

  if (rows.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-5">
        <p className="text-center text-sm text-balance text-sub">
          銀行口座や証券などの口座を追加して、月末の金額を入れます
        </p>
        <Button ref={addButtonRef} onClick={onAddAccount}>
          {ADD_ACCOUNT}
        </Button>
      </div>
    );
  }
  return (
    <>
      <form
        id={id}
        ref={form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {save.isError && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {failureMessage(save.error)}
          </p>
        )}
        {!isRecorded && previousLabel && (
          <p className="-mx-1 mt-2 rounded-[10px] bg-surface px-3 py-2.5 text-xs/5 text-pretty text-sub">
            {previousLabel}
            の金額を入れてあります。変わったところだけ直します。
          </p>
        )}
        <RecordRows
          id={id}
          rows={rows}
          group={group}
          edits={edits}
          errors={errors}
          readOnly={save.isPending || save.isSuccess}
          onEdit={(accountId, amount) => {
            // 送った後に変えた分は、保存されずに消えてしまう。
            if (sending.current) return;
            onEdit(accountId, amount);
            setErrors(({ [accountId]: _, ...rest }) => rest);
          }}
        />
        <RecordTotal
          rows={rows}
          edits={edits}
          previous={
            previous && { label: previousLabel ?? "", record: previous }
          }
        />
      </form>
      <button
        ref={addButtonRef}
        type="button"
        // 保存の答えが届くと画面を閉じるので、その間に入力を始められないようにする。
        disabled={save.isPending || save.isSuccess}
        onClick={onAddAccount}
        className="mt-2 min-h-11 cursor-pointer disabled:cursor-default disabled:opacity-50 self-start text-sm font-medium text-link"
      >
        {ADD_ACCOUNT}
      </button>
      {isRecorded && (
        <DeleteAction
          label="この月の記録を削除"
          name={`${monthEndLabel(month, thisMonth)}の資産`}
          description="口座と、ほかの月の記録は残ります"
          // 削除の後に保存が届くと、記録がまたできてしまう。
          disabled={save.isPending || save.isSuccess}
          pending={remove.isPending || remove.isSuccess}
          failed={remove.isError}
          onDelete={(onError) =>
            remove.mutate(undefined, {
              onSuccess: () => onClose(),
              onError: () => onError(),
            })
          }
          onReset={remove.reset}
        />
      )}
    </>
  );
}
