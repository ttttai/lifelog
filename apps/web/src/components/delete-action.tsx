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
  /** ほかの保存と重ならないように、押せなくする。 */
  disabled?: boolean;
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
  disabled,
  pending,
  failed,
  onDelete,
  onReset,
}: Props) {
  // 開いた後に説明が変わって、読んでいる途中で文が動かないようにする。
  const [confirming, setConfirming] = useState<{ description?: string }>();
  // pendingは描き直すまで変わらないので、続けて押された分はここで防ぐ。
  const deleting = useRef(false);
  const button = useRef<HTMLButtonElement>(null);

  return (
    <div className="mt-auto flex justify-center pt-8">
      <button
        ref={button}
        type="button"
        disabled={disabled}
        onClick={() => setConfirming({ description })}
        className="min-h-11 cursor-pointer disabled:cursor-default disabled:opacity-50 px-4 text-sm font-medium text-danger"
      >
        {label}
      </button>
      {confirming && (
        <ConfirmDialog
          title={`「${name}」を削除しますか？`}
          description={confirming.description}
          cancelLabel="キャンセル"
          actionLabel="削除する"
          danger
          pending={pending}
          error={
            failed ? "削除できませんでした。もう一度お試しください" : undefined
          }
          onCancel={() => {
            setConfirming(undefined);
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
