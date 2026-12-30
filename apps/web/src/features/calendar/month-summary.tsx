import type { ReactNode } from "react";
import { cn } from "../../lib/cn";
import { formatSignedYen, formatYen } from "../../lib/format-money";

type Props =
  /** 件数は、読み終わるまで省略する。 */
  | { view: "schedule"; events?: number; openTodos?: number }
  | { view: "account-book"; expense: number; income: number };

function Item({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <p className="flex items-baseline gap-1">
      <span className="text-[11px] text-sub md:text-xs">{label}</span>
      <span
        className={cn(
          "text-[13px] font-bold tabular-nums md:text-sm",
          className,
        )}
      >
        {children}
      </span>
    </p>
  );
}

// 件数が2桁までなら、変わっても隣が動かない幅を空けておく。
function CountItem({ label, count }: { label: string; count?: number }) {
  return (
    <Item label={label} className="min-w-[calc(2ch+1em)]">
      {count ?? <span className="inline-block w-[1ch] text-center">–</span>}件
    </Item>
  );
}

// 3つの金額の文字数の合計がこれを超えると、375px幅では13pxで1行に入らない。
const COMPACT_LENGTH = 26;

// 中身が変わってもカレンダーが動かないように、高さを固定して1行にする。
export function MonthSummary(props: Props) {
  const amounts =
    props.view === "account-book"
      ? {
          expense: formatYen(props.expense),
          income: formatYen(props.income),
          balance: formatSignedYen(props.income - props.expense),
        }
      : undefined;
  const compact =
    amounts !== undefined &&
    Object.values(amounts).join("").length > COMPACT_LENGTH;
  const amountSize = compact ? "max-md:text-[11px]" : undefined;

  return (
    <div
      data-testid="month-summary"
      className={cn(
        "flex h-8 shrink-0 items-center gap-x-4 overflow-hidden whitespace-nowrap px-[18px] md:h-9 md:px-6",
        // 金額は桁が多いので、幅の狭い画面では空きを均等に使う。
        amounts && "max-md:justify-between max-md:gap-x-1.5",
      )}
    >
      {props.view === "schedule" ? (
        <>
          <CountItem label="予定" count={props.events} />
          <CountItem label="未完了のTodo" count={props.openTodos} />
        </>
      ) : (
        <>
          <Item label="支出" className={cn("text-expense", amountSize)}>
            {amounts?.expense}
          </Item>
          <Item label="収入" className={cn("text-income", amountSize)}>
            {amounts?.income}
          </Item>
          <Item label="収支" className={amountSize}>
            {amounts?.balance}
          </Item>
        </>
      )}
    </div>
  );
}
