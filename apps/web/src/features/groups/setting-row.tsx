import { Link, type LinkProps } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Chevron } from "../../components/chevron";
import { cn } from "../../lib/cn";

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
  value?: ReactNode;
  suffix?: string;
  className?: string;
}) {
  return (
    <Link
      to={to}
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
      <Chevron className="mx-px" />
    </Link>
  );
}
