import { AlertDialog } from "radix-ui";
import type { ReactNode } from "react";
import { usePaused } from "../../lib/paused";
import { Button } from "./button";

type Props = {
  title: string;
  description?: string;
  /** 説明の下で選ぶもの。 */
  children?: ReactNode;
  cancelLabel: string;
  actionLabel: string;
  /** 取り消せない操作は赤にする。 */
  danger?: boolean;
  /** 実行している間は、押し直せない。 */
  pending: boolean;
  /** 実行している間も、やめて閉じられる。 */
  interruptible?: boolean;
  /** 実行に失敗した理由。 */
  error?: string;
  onCancel: () => void;
  onAction: () => void;
  /** 閉じた後に、開く前の場所へフォーカスを戻す。 */
  onReturnFocus: () => void;
};

/** 置いている間、開いている。最初は、何も変えない方のボタンを選ぶ。 */
export function ConfirmDialog({
  title,
  description,
  children,
  cancelLabel,
  actionLabel,
  danger,
  pending,
  interruptible,
  error,
  onCancel,
  onAction,
  onReturnFocus,
}: Props) {
  const paused = usePaused();
  const locked = pending && !interruptible;
  return (
    <AlertDialog.Root
      open
      onOpenChange={() => {
        // ログインの画面でEscapeを押しても、下にあるものは閉じない。
        if (!locked && !paused) onCancel();
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay
          inert={paused}
          className="fixed inset-0 z-20 bg-black/35 motion-safe:animate-dim-in"
        />
        <AlertDialog.Content
          inert={paused}
          {...(!description && { "aria-describedby": undefined })}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            onReturnFocus();
          }}
          className="fixed inset-x-0 top-1/2 z-20 mx-auto max-h-[90dvh] w-[330px] max-w-[calc(100vw-2rem)] -translate-y-1/2 overflow-y-auto rounded-[18px] bg-white px-4 pt-[22px] pb-4 outline-none"
        >
          <AlertDialog.Title className="px-1 text-center text-[17px]/6 font-bold wrap-anywhere">
            {title}
          </AlertDialog.Title>
          {description && (
            <AlertDialog.Description className="mt-6 px-1 text-[13px]/[19px] whitespace-pre-line text-sub">
              {description}
            </AlertDialog.Description>
          )}
          {children}
          {error && (
            <p
              role="alert"
              className="mt-4 px-1 text-[13px]/[19px] text-danger"
            >
              {error}
            </p>
          )}
          <div className="mt-8 grid grid-cols-2 gap-3">
            <AlertDialog.Cancel asChild>
              <Button
                variant="secondary"
                aria-disabled={locked || undefined}
                className="min-h-11 rounded-[10px] px-2 text-sm"
              >
                {cancelLabel}
              </Button>
            </AlertDialog.Cancel>
            {/* Actionを使うと、終わる前に閉じてしまう。 */}
            <Button
              variant={danger ? "danger" : "default"}
              aria-disabled={pending || undefined}
              onClick={() => {
                if (!pending) onAction();
              }}
              className="min-h-11 rounded-[10px] px-2 text-sm"
            >
              {actionLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
