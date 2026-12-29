import type { RefObject } from "react";
import { focusHeading } from "../lib/focus-heading";
import type { Conflict } from "../lib/use-editing";
import { ConfirmDialog } from "./ui/confirm-dialog";

/**
 * 記録が先に変更されていたときに、編集に戻るか、最新を読み込むかを選ぶ。応答が届かなかった
 * 自分の保存のこともあるので、だれが変更したかは書かない。
 */
export function ConflictDialog({
  conflict,
  saveButton,
}: {
  conflict: Conflict;
  saveButton: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <ConfirmDialog
      title="この記録は、先に変更されています"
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
