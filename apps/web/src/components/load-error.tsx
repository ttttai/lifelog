import type { UseQueryResult } from "@tanstack/react-query";
import type { Ref } from "react";
import { cn } from "../lib/cn";
import { focusHeading } from "../lib/focus-heading";
import { isUnauthenticated, refetchAll } from "../lib/query-client";
import { retryWithFocus } from "../lib/retry-with-focus";
import { NoticeStack } from "./saved-notice";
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

/** 表示中の内容を残したまま伝える。ほかの知らせと重ならないように、NoticeStackの中に置く。 */
export function LoadErrorNotice({ retrying, onRetry, buttonRef }: RetryProps) {
  return (
    // 文字を大きくして文の幅が足りなくなったら、ボタンを次の行に送る。
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white py-2 pr-2 pl-4 text-sm shadow-lg">
      {/* 同じ文のままだと、もう一度失敗しても読み上げられない。 */}
      <p role="alert" className="flex-1 basis-28">
        {retrying ? RETRYING : CONNECTION_FAILED}
      </p>
      <RetryButton
        retrying={retrying}
        onRetry={onRetry}
        buttonRef={buttonRef}
        className="ml-auto"
      />
    </div>
  );
}

type ShownQuery = Pick<
  UseQueryResult,
  "data" | "error" | "isError" | "isFetching" | "refetch"
>;

/** 前に読んだ内容を出したまま、読み直せなかったことを知らせる。Screenの最後に置く。 */
export function ReloadErrorNotice({
  queries,
  className,
}: {
  queries: ShownQuery[];
  className?: string;
}) {
  // まだ何も読めていないものは、その場所で伝える。ログインが切れたときは、ログインの画面が出る。
  const failed = queries.filter(
    ({ data, error, isError }) =>
      isError && data !== undefined && !isUnauthenticated(error),
  );
  if (failed.length === 0) return null;
  return (
    // 長い内容の途中でも見え、最後までスクロールすれば内容に重ならない。
    <NoticeStack
      className={cn(
        "sticky bottom-[calc(12px+max(var(--bottom-menu,0px),env(safe-area-inset-bottom)))] z-10 shrink-0",
        className,
      )}
    >
      <LoadErrorNotice
        retrying={failed.some(({ isFetching }) => isFetching)}
        onRetry={() => retryWithFocus(() => refetchAll(failed), focusHeading)}
      />
    </NoticeStack>
  );
}
