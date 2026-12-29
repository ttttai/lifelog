import type { ReactNode } from "react";
import { focusHeading } from "../lib/focus-heading";
import { retryWithFocus } from "../lib/retry-with-focus";
import { RETRYING, RetryButton } from "./load-error";
import { BackIcon, backClass } from "./sub-header";

export function BackButton({ onBack }: { onBack: () => void }) {
  return (
    <button
      type="button"
      aria-label="戻る"
      onClick={() => onBack()}
      className={backClass}
    >
      <BackIcon />
    </button>
  );
}

// 見出しの下に、1件の内容の代わりに出すもの。
function Placeholder({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4">
      {children}
    </div>
  );
}

type Props = {
  failureMessage: string;
  /** 読み込めなかった。falseなら、読み込み中。 */
  failed: boolean;
  /** 失敗した後に、試し直している。 */
  retrying: boolean;
  onRetry: () => Promise<{ isError: boolean }>;
};

export function ItemLoading({
  failureMessage,
  failed,
  retrying,
  onRetry,
}: Props) {
  return (
    <Placeholder>
      {failed ? (
        <>
          {/* 同じ文のままだと、もう一度失敗しても読み上げられない。 */}
          <p role="alert">{retrying ? RETRYING : failureMessage}</p>
          <RetryButton
            retrying={retrying}
            onRetry={() => retryWithFocus(onRetry, focusHeading)}
            className="w-full"
          />
        </>
      ) : (
        <p role="status" className="text-sub">
          読み込み中…
        </p>
      )}
    </Placeholder>
  );
}

/** 相手が先に削除していた。childrenは、ほかの画面へのリンク。 */
export function ItemDeleted({
  message,
  children,
}: {
  message: string;
  children: ReactNode;
}) {
  return (
    <Placeholder>
      <p role="alert">{message}</p>
      {children}
    </Placeholder>
  );
}
