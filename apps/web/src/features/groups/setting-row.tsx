import { Link, type LinkProps } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { cn } from "../../lib/cn";
import { useSavedNotice } from "./saved-notice";

// 押すと次の画面に進む行。長い名前は省略する。
export function SettingRow({
  to,
  label,
  labelClassName = "text-[15px] font-medium",
  valueClassName = "text-[13px] text-sub",
  value,
  suffix,
  className,
}: {
  to: LinkProps["to"];
  label: string;
  labelClassName?: string;
  valueClassName?: string;
  value: ReactNode;
  suffix?: string;
  className?: string;
}) {
  const { clear } = useSavedNotice();
  return (
    <Link
      to={to}
      onClick={clear}
      className={cn(
        "flex min-h-14 items-center gap-3 border-b border-line",
        className,
      )}
    >
      <span className={`shrink-0 ${labelClassName}`}>{label}</span>
      <span className={`flex min-w-0 flex-1 justify-end ${valueClassName}`}>
        <span className="truncate">{value}</span>
        {suffix && <span className="shrink-0">{suffix}</span>}
      </span>
      <svg
        aria-hidden="true"
        viewBox="0 0 7 12"
        className="h-3 w-[7px] shrink-0 overflow-visible fill-none stroke-faint stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"
      >
        <path d="M1 1L6 6L1 11" />
      </svg>
    </Link>
  );
}
