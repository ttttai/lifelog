import type { ReactNode } from "react";
import { cn } from "../../lib/cn";
import { formatSignedYen, formatYen } from "../../lib/yen";

export type MonthTotals = { expense: number; income: number; balance: number };

type Props =
  /** 件数は、読み終わるまで省略する。 */
  | { view: "schedule"; events?: number; openTodos?: number }
  /** 合計は、読み終わるまで省略する。 */
  | { view: "account-book"; totals?: MonthTotals };

function Item({
  label,
  labelClassName,
  className,
  children,
}: {
  label: string;
  labelClassName?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <p className="flex items-baseline gap-1">
      <span className={cn("text-[11px] text-sub md:text-xs", labelClassName)}>
        {label}
      </span>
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

// 狭い画面では、名前と空きを除いた幅を、3つの金額を合わせた幅（em）で割る。
// 幅が足りていれば、13pxのままになる。
function sizesOf(amounts: string[]) {
  const { length } = amounts.join("");
  if (length <= 26) {
    return {
      amount: "max-md:text-[length:min(13px,calc((100cqw-90px)/18.6))]",
    };
  }
  if (length <= 33) {
    return {
      amount: "max-md:text-[length:min(13px,calc((100cqw-90px)/22.9))]",
    };
  }
  // 1つの金額が99億円までなら、320px幅に入る。
  return {
    amount: "max-md:text-[length:min(13px,calc((100cqw-78px)/28.9))]",
    label: "max-md:text-[9px]",
    row: "max-md:px-3",
  };
}

function Amounts({ totals }: { totals?: MonthTotals }) {
  const amounts = [
    {
      label: "支出",
      text: totals && formatYen(totals.expense),
      className: "text-expense",
    },
    {
      label: "収入",
      text: totals && formatYen(totals.income),
      className: "text-income",
    },
    { label: "収支", text: totals && formatSignedYen(totals.balance) },
  ];
  const sizes = sizesOf(amounts.map(({ text = "" }) => text));
  return (
    // 金額は桁が多いので、幅の狭い画面では空きを均等に使う。
    <Row
      className={cn(
        "[container-type:inline-size] max-md:justify-between max-md:gap-x-1.5",
        sizes.row,
      )}
    >
      {amounts.map(({ label, text = "–", className }) => (
        <Item
          key={label}
          label={label}
          labelClassName={sizes.label}
          className={cn(className, sizes.amount)}
        >
          {text}
        </Item>
      ))}
    </Row>
  );
}

// 中身が変わってもカレンダーが動かないように、高さを固定して1行にする。
function Row({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      data-testid="month-summary"
      className={cn(
        "flex h-8 shrink-0 items-center gap-x-4 overflow-hidden whitespace-nowrap px-[18px] md:h-9 md:px-6",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function MonthSummary(props: Props) {
  if (props.view === "account-book") return <Amounts totals={props.totals} />;
  return (
    <Row>
      <CountItem label="予定" count={props.events} />
      <CountItem label="未完了のTodo" count={props.openTodos} />
    </Row>
  );
}
