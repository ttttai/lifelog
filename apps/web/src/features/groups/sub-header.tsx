import { Link, type LinkProps } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useSavedNotice } from "./saved-notice";

// 左に戻る矢印、中央に見出し、右に操作を置く。
export function SubHeader({
  title,
  backTo,
  action,
}: {
  title: string;
  backTo: LinkProps["to"];
  action?: ReactNode;
}) {
  const { clear } = useSavedNotice();
  return (
    <header className="grid min-h-11 grid-cols-[3rem_1fr_3rem] items-center">
      {/* 履歴を戻ると、直接開いたときにアプリの外へ出るので、行き先を決める。 */}
      <Link
        to={backTo}
        // 親の画面への戻りは、今の画面として扱わない。
        activeOptions={{ exact: true }}
        onClick={clear}
        aria-label="戻る"
        className="flex size-11 items-center"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 6 12"
          className="h-3 w-1.5 overflow-visible fill-none stroke-ink stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"
        >
          <path d="M6 0L0 6L6 12" />
        </svg>
      </Link>
      <h1 className="text-center text-[17px] font-bold wrap-anywhere">
        {title}
      </h1>
      {action}
    </header>
  );
}
