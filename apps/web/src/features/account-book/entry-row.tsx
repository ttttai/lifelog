import { Link } from "@tanstack/react-router";
import { cn } from "../../lib/cn";
import { formatSignedYen, formatYen } from "../../lib/yen";
import type { EntryItem } from "./entry-items";

const rowClass = "flex min-h-[52px] gap-2.5 rounded-[10px] bg-surface px-3.5";

/** 明細の1行。押すと編集に進む。 */
export function EntryRow({ item }: { item: EntryItem }) {
  const { transactionId, kind, title, colorClass, details, amount } = item;
  const content = (
    <>
      <span className={cn("my-3 w-1 shrink-0 rounded-xs", colorClass)} />
      <div className="min-w-0 flex-1 pt-1.5 pb-2">
        <p className="text-sm/5 font-medium wrap-anywhere">{title}</p>
        <p className="mt-0.5 text-[11px]/4 text-ink/70 wrap-anywhere">
          {details}
        </p>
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
  // 固定費の画面を作るまでは、押せない行にする。
  if (!transactionId) return <div className={rowClass}>{content}</div>;
  return (
    <Link
      to="/transactions/$transactionId/edit"
      params={{ transactionId }}
      className={cn(
        rowClass,
        "focus-visible:outline-2 focus-visible:outline-link",
      )}
    >
      {content}
    </Link>
  );
}
