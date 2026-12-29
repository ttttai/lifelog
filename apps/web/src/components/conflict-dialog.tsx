import type { RefObject } from "react";
import { focusHeading } from "../lib/focus-heading";
import type { Conflict } from "../lib/use-editing";
import { ConfirmDialog } from "./ui/confirm-dialog";

/** ほかの人が先に変更していたときに、編集に戻るか、最新を読み込むかを選ぶ。 */
export function ConflictDialog({
  conflict,
  saveButton,
}: {
  conflict: Conflict;
  saveButton: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <ConfirmDialog
      title="ほかの人が先に変更しました"
      description="保存せずに止めました。最新の内容を読み込むと、いま入力した内容は消えます。"
      cancelLabel="編集に戻る"
      actionLabel="最新を読み込む"
      pending={conflict.reload === "loading"}
      interruptible
      error={
        conflict.reload === "failed"
          ? "読み込めませんでした。もう一度お試しください"
          : undefined
      }
      onCancel={conflict.backToEditing}
      onAction={conflict.loadLatest}
      onReturnFocus={() => {
        // 削除されていれば、保存のボタンはない。
        if (saveButton.current) saveButton.current.focus();
        else focusHeading();
      }}
    />
  );
}
