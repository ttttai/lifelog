import { useRef, useState } from "react";
import { focusHeading } from "../lib/focus-heading";
import { ConfirmDialog } from "./ui/confirm-dialog";

type Props = {
  /** ボタンの名前。 */
  label: string;
  /** 削除するものの名前。 */
  name: string;
  /** 削除すると何が起きるか。 */
  description?: string;
  /** 削除している間と、削除してから画面を離れるまでの間。 */
  pending: boolean;
  failed: boolean;
  /** 削除する。失敗したらonErrorを呼ぶ。 */
  onDelete: (onError: () => void) => void;
  /** 削除をやめたので、失敗したことを忘れる。 */
  onReset: () => void;
};

/** 画面の一番下に置く、確かめてから削除するボタン。 */
export function DeleteAction({
  label,
  name,
  description,
  pending,
  failed,
  onDelete,
  onReset,
}: Props) {
  const [confirming, setConfirming] = useState(false);
  // pendingは描き直すまで変わらないので、続けて押された分はここで防ぐ。
  const deleting = useRef(false);
  const button = useRef<HTMLButtonElement>(null);

  return (
    <div className="mt-auto flex justify-center pt-8">
      <button
        ref={button}
        type="button"
        onClick={() => setConfirming(true)}
        className="min-h-11 cursor-pointer px-4 text-sm font-medium text-danger"
      >
        {label}
      </button>
      {confirming && (
        <ConfirmDialog
          title={`「${name}」を削除しますか？`}
          description={description}
          cancelLabel="キャンセル"
          actionLabel="削除する"
          danger
          pending={pending}
          error={
            failed ? "削除できませんでした。もう一度お試しください" : undefined
          }
          onCancel={() => {
            setConfirming(false);
            onReset();
          }}
          onAction={() => {
            if (deleting.current) return;
            deleting.current = true;
            onDelete(() => {
              deleting.current = false;
            });
          }}
          onReturnFocus={() => {
            // 相手が先に削除していれば、削除のボタンはない。
            if (button.current) button.current.focus();
            else focusHeading();
          }}
        />
      )}
    </div>
  );
}
