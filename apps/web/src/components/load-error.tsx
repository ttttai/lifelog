import type { Ref } from "react";
import { cn } from "../lib/cn";
import { Screen } from "./screen";
import { Button } from "./ui/button";

export const CONNECTION_FAILED = "サーバーにつながりません";
const RETRY = "もう一度試す";
export const RETRYING = "もう一度読み込んでいます";

export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <Screen className="items-center justify-center gap-4">
      <p role="alert">{CONNECTION_FAILED}</p>
      <Button onClick={onRetry}>{RETRY}</Button>
    </Screen>
  );
}

type RetryProps = {
  retrying: boolean;
  onRetry: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
};

/** 試し直している間も、押したボタンを残す。 */
export function RetryButton({
  retrying,
  onRetry,
  buttonRef,
  className,
}: RetryProps & { className?: string }) {
  // disabledにするとフォーカスが外れる。
  return (
    <Button
      ref={buttonRef}
      aria-disabled={retrying}
      onClick={() => {
        if (!retrying) onRetry();
      }}
      className={cn("w-auto", className)}
    >
      {RETRY}
    </Button>
  );
}

/** 表示中の内容を残したまま、位置の基準になる親の下の方に重ねて出す。 */
export function LoadErrorNotice({
  retrying,
  onRetry,
  buttonRef,
  className,
}: RetryProps & { className?: string }) {
  return (
    <div
      className={cn(
        "absolute inset-x-3 bottom-3 mx-auto flex max-w-[380px] items-center justify-between gap-2 rounded-xl border border-line bg-white py-2 pr-2 pl-4 text-sm shadow-lg",
        className,
      )}
    >
      {/* 同じ文のままだと、もう一度失敗しても読み上げられない。 */}
      <p role="alert">{retrying ? RETRYING : CONNECTION_FAILED}</p>
      <RetryButton
        retrying={retrying}
        onRetry={onRetry}
        buttonRef={buttonRef}
        className="shrink-0"
      />
    </div>
  );
}
