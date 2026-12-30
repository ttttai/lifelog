import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { RETRYING, RetryButton } from "../../components/load-error";
import { BackIcon, backClass } from "../../components/sub-header";
import { focusHeading } from "../../lib/focus-heading";

export function BackButton({ onBack }: { onBack: () => void }) {
  return (
    <button
      type="button"
      aria-label="戻る"
      onClick={onBack}
      className={backClass}
    >
      <BackIcon />
    </button>
  );
}

// 見出しの下に、予定の内容の代わりに出すもの。
function Placeholder({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4">
      {children}
    </div>
  );
}

type Props = {
  /** 読み込めなかった。falseなら、読み込み中。 */
  failed: boolean;
  /** 失敗した後に、試し直している。 */
  retrying: boolean;
  onRetry: () => Promise<{ isError: boolean }>;
};

export function EventLoading({ failed, retrying, onRetry }: Props) {
  // 読み込めると押したボタンが消えるので、見出しに移る。待つ間にほかへ移っていれば、動かさない。
  const retry = async () => {
    const pressed = document.activeElement;
    const { isError } = await onRetry();
    const current = document.activeElement;
    if (!isError && (current === pressed || current === document.body)) {
      focusHeading();
    }
  };

  return (
    <Placeholder>
      {failed ? (
        <>
          {/* 同じ文のままだと、もう一度失敗しても読み上げられない。 */}
          <p role="alert">
            {retrying ? RETRYING : "予定を読み込めませんでした"}
          </p>
          <RetryButton retrying={retrying} onRetry={retry} className="w-full" />
        </>
      ) : (
        <p role="status" className="text-sub">
          読み込み中…
        </p>
      )}
    </Placeholder>
  );
}

export function EventDeleted() {
  return (
    <Placeholder>
      <p role="alert">この予定は削除されています</p>
      <Link to="/" replace className="text-link underline">
        カレンダーへ戻る
      </Link>
    </Placeholder>
  );
}
