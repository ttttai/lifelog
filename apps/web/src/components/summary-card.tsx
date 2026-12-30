import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Chevron } from "./chevron";

/** 家計簿の上に置く、押すと画面に進むカード。actionは、リンクの中に入れずに重ねる操作。 */
export function SummaryCard({
  to,
  label,
  action,
  children,
}: {
  to: "/assets" | "/statistics";
  label: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="relative min-w-0 flex-1 md:max-w-60">
      <Link
        to={to}
        // 家計簿の月とメンバーを引き継ぐ。
        search={true}
        className="flex h-full min-h-[50px] items-center gap-1.5 rounded-[10px] bg-surface py-1.5 pr-2.5 pl-3 focus-visible:outline-2 focus-visible:outline-link"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[11px]/4 text-sub">{label}</span>{" "}
          {children}
        </span>
        <Chevron />
      </Link>
      {action}
    </div>
  );
}
