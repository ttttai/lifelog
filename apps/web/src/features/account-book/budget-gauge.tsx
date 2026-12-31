import type { BudgetGauge as Gauge } from "@lifelog/contract";
import { cn } from "../../lib/cn";
import { formatYen } from "../../lib/yen";

const isOver = ({ budget, used }: Gauge) => used > budget;

/** 使った額の棒。予算を超えたら、赤で満杯にする。金額は文字で出すので、読み上げない。 */
export function BudgetGauge({
  gauge,
  colorClass,
  className,
}: {
  gauge: Gauge;
  /** 使った額の部分の色。 */
  colorClass: string;
  className?: string;
}) {
  const { budget, used } = gauge;
  const over = isOver(gauge);
  return (
    <span
      aria-hidden="true"
      data-testid="budget-gauge"
      className={cn(
        "block h-[9px] w-full overflow-hidden rounded-full bg-line",
        className,
      )}
    >
      <span
        className={cn(
          "block h-full rounded-full",
          over ? "bg-danger" : colorClass,
        )}
        // 予算も使った額も0円なら、空にする。
        style={{ width: `${over ? 100 : used && (used / budget) * 100}%` }}
      />
    </span>
  );
}

/** 残りの額か、超えた額。 */
export function BudgetLeft({ gauge }: { gauge: Gauge }) {
  const left = gauge.budget - gauge.used;
  if (isOver(gauge)) {
    return <span className="text-danger">{formatYen(-left)} 超過</span>;
  }
  return (
    <span className={cn(left === 0 && "text-sub")}>あと {formatYen(left)}</span>
  );
}

/** 使った額と予算。 */
export function BudgetAmounts({ gauge: { budget, used } }: { gauge: Gauge }) {
  return (
    <>
      <span className="sr-only">使った額</span> {formatYen(used)} /{" "}
      <span className="sr-only">予算</span> {formatYen(budget)}
    </>
  );
}
