import { toYearMonth } from "@lifelog/contract";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { cn } from "../../lib/cn";
import { formatSignedYen, formatYen } from "../../lib/yen";
import type { EntryItem } from "./entry-items";

/** 押すと編集に進む行の見た目。 */
export const entryRowClass =
  "flex min-h-[52px] gap-2.5 rounded-[10px] bg-surface px-3.5 focus-visible:outline-2 focus-visible:outline-link";

type ContentProps = Pick<
  EntryItem,
  "kind" | "title" | "colorClass" | "details" | "amount"
> & {
  /** 2行目の下に出すもの。 */
  children?: ReactNode;
};

/** 行の中身。左にカテゴリの色、右に金額を置く。 */
export function EntryRowContent({
  kind,
  title,
  colorClass,
  details,
  amount,
  children,
}: ContentProps) {
  return (
    <>
      <span className={cn("my-3 w-1 shrink-0 rounded-xs", colorClass)} />
      <div className="min-w-0 flex-1 pt-1.5 pb-2">
        <p className="text-sm/5 font-medium wrap-anywhere">{title}</p>
        {/* 「割り勘」などの途中ではなく、区切りで折り返す。 */}
        <p className="mt-0.5 text-[11px]/4 break-keep text-ink/70 wrap-anywhere">
          {details}
        </p>
        {children}
      </div>
      <p
        className={cn(
          "shrink-0 self-center text-[15px] font-bold tabular-nums",
          kind === "expense" ? "text-expense" : "text-income",
        )}
      >
        {kind === "expense" ? formatYen(amount) : formatSignedYen(amount)}
      </p>
    </>
  );
}

/** 明細の1行。固定費では、その月から変える編集に進む。 */
export function EntryRow({ item }: { item: EntryItem }) {
  const { source, date } = item;
  if (source.type === "fixedCost") {
    return (
      <Link
        to="/fixed-costs/$fixedCostId/edit"
        params={{ fixedCostId: source.id }}
        search={{ from: toYearMonth(date) }}
        className={entryRowClass}
      >
        <EntryRowContent {...item} />
      </Link>
    );
  }
  return (
    <Link
      to="/transactions/$transactionId/edit"
      params={{ transactionId: source.id }}
      className={entryRowClass}
    >
      <EntryRowContent {...item} />
    </Link>
  );
}
