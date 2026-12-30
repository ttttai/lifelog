import type { MonthTotal } from "@lifelog/contract";
import { axisLabel, axisTicks } from "../../lib/chart-scale";
import { cn } from "../../lib/cn";

const PLOT_HEIGHT = 172;
// 0の線と棒の間の空き。
const GAP = 1;
// 少ない金額も消えない高さ。
const MIN_BAR = 2;

/** 0より上に収入、下に支出を出す棒グラフ。同じ内容が下の一覧にあるので、読み上げない。 */
export function BalanceChart({ totals }: { totals: MonthTotal[] }) {
  // 上下で比べられるように、同じ間隔の目盛りにする。
  const [, step = 1] = axisTicks(
    Math.max(...totals.flatMap(({ expense, income }) => [expense, income])),
    2,
  );
  const countOf = (amounts: number[]) =>
    Math.max(Math.ceil(Math.max(...amounts) / step), 1);
  const above = countOf(totals.map(({ income }) => income));
  const below = countOf(totals.map(({ expense }) => expense));
  const heightOf = (amount: number) =>
    (amount / step / (above + below)) * PLOT_HEIGHT;
  const zero = heightOf(above * step);
  const ticks = Array.from(
    { length: above + below + 1 },
    (_, index) => above - index,
  );
  const last = totals.at(-1)?.month;

  return (
    <div
      aria-hidden="true"
      data-testid="balance-chart"
      className="relative mt-7 mb-12 pl-10 text-[10.5px]/none text-sub"
      style={{ height: PLOT_HEIGHT }}
    >
      {ticks.map((tick) => (
        <div
          key={tick}
          className={cn(
            "absolute inset-x-0 ml-10 h-px",
            tick === 0 ? "bg-faint" : "bg-line",
          )}
          style={{ top: zero - heightOf(tick * step) }}
        >
          <span className="absolute right-full mr-1.5 -translate-y-1/2 whitespace-nowrap tabular-nums">
            {axisLabel(Math.abs(tick) * step)}
          </span>
        </div>
      ))}
      <span className="absolute bottom-full pb-1 font-bold">収入</span>
      <span className="absolute top-full pt-1.5 font-bold">支出</span>
      <div className="relative flex h-full pr-1.5">
        {Array.from({ length: 12 }, (_, index) => {
          const total = totals[index];
          return (
            <div
              // 月の数と順番は変わらない。
              // biome-ignore lint/suspicious/noArrayIndexKey: 上のとおり
              key={index}
              className="relative flex-1"
            >
              {total && (
                <>
                  <Bar
                    className="bg-income"
                    edge={{ bottom: PLOT_HEIGHT - zero + GAP }}
                    amount={total.income}
                    height={heightOf(total.income) - GAP}
                  />
                  <Bar
                    className="bg-expense"
                    edge={{ top: zero + GAP }}
                    amount={total.expense}
                    height={heightOf(total.expense) - GAP}
                  />
                </>
              )}
              <span
                className={cn(
                  "absolute inset-x-0 top-full flex justify-center pt-6 whitespace-nowrap",
                  total?.month === last && "font-bold text-ink",
                )}
              >
                {(index % 2 === 1 || total?.month === last) &&
                  // 隣の偶数の月と重なるので、最後の月を優先する。
                  Math.abs(index + 1 - totals.length) !== 1 &&
                  `${index + 1}月`}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Bar({
  className,
  amount,
  edge,
  height,
}: {
  className: string;
  amount: number;
  /** 0の線に近い側の位置。 */
  edge: { top: number } | { bottom: number };
  height: number;
}) {
  if (amount === 0) return null;
  return (
    <span
      className={cn(
        "absolute left-1/2 w-[min(16px,62%)] -translate-x-1/2 rounded-[3px]",
        className,
      )}
      style={{ ...edge, height: Math.max(height, MIN_BAR) }}
    />
  );
}
