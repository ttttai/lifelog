import { Link, type LinkProps } from "@tanstack/react-router";
import type { ReactNode } from "react";

/** 右に置く操作の見た目。 */
export const headerActionClass =
  "flex min-h-11 cursor-pointer items-center text-sm font-bold text-link aria-disabled:cursor-default aria-disabled:opacity-50";

/** 左に置く、戻る矢印の見た目。 */
export const backClass = "flex size-11 cursor-pointer items-center";

// 左に戻る操作、中央に見出し、右に操作を置く。
export function SubHeader({
  title,
  leading,
  action,
}: {
  title: string;
  leading: ReactNode;
  action?: ReactNode;
}) {
  return (
    <header className="grid min-h-11 grid-cols-[1fr_auto_1fr] items-center">
      <div className="justify-self-start">{leading}</div>
      <h1 className="text-center text-[17px] font-bold wrap-anywhere">
        {title}
      </h1>
      <div className="justify-self-end">{action}</div>
    </header>
  );
}

export function BackIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 6 12"
      className="h-3 w-1.5 overflow-visible fill-none stroke-ink stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"
    >
      <path d="M6 0L0 6L6 12" />
    </svg>
  );
}

/** 履歴を戻ると、直接開いたときにアプリの外へ出るので、行き先を決める。 */
export function BackLink({ to, search }: Pick<LinkProps, "to" | "search">) {
  return (
    <Link
      to={to}
      search={search}
      // 親の画面への戻りは、今の画面として扱わない。
      activeOptions={{ exact: true }}
      aria-label="戻る"
      className={backClass}
    >
      <BackIcon />
    </Link>
  );
}
