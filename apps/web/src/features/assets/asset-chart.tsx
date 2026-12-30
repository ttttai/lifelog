import type { YearMonth } from "@lifelog/contract";
import { useId } from "react";
import { axisLabel, axisTicks } from "../../lib/chart-scale";
import { cn } from "../../lib/cn";
import { monthLabel } from "../../lib/date-label";
import { formatYen } from "../../lib/yen";

const PLOT_HEIGHT = 184;
// 隣の色と見分けるための、棒の中のすき間。
const GAP = 2;

export type ChartSeries = {
  key: string;
  color?: string;
  /** 記録がない月はundefined。 */
  amountOf: (month: YearMonth) => number | undefined;
};

type Props = {
  months: YearMonth[];
  /** 下から積む順。 */
  series: ChartSeries[];
  value: YearMonth;
  onChange: (month: YearMonth) => void;
};

/** 下から順に積んだときの、それぞれの位置と高さ。 */
function stack(amounts: number[], max: number) {
  let bottom = 0;
  return amounts.map((amount) => {
    const full = (amount / max) * PLOT_HEIGHT;
    // 一番下のほかは、下側を空ける。細いものも消さない。
    const height = bottom === 0 || full === 0 ? full : Math.max(full - GAP, 1);
    bottom += full;
    return { bottom: bottom - height, height };
  });
}

// 開いたときは、最後の月が見えるようにする。
const scrollToEnd = (element: HTMLElement | null) => {
  if (element) element.scrollLeft = element.scrollWidth;
};

/** 月ごとの資産の積み上げ棒グラフ。月はラジオボタンなので、矢印キーでも選べる。 */
export function AssetChart({ months, series, value, onChange }: Props) {
  const name = useId();
  const columns = months.map((month) => {
    const amounts = series.map(({ amountOf }) => amountOf(month));
    return {
      month,
      amounts: amounts.map((amount = 0) => amount),
      total: amounts.some((amount) => amount !== undefined)
        ? amounts.reduce<number>((sum, amount = 0) => sum + amount, 0)
        : undefined,
    };
  });
  const ticks = axisTicks(Math.max(...columns.map(({ total = 0 }) => total)));
  const max = ticks.at(-1) as number;
  // 1年を超えると月の名前が並びきらないので、1月に年を出す。
  const isLong = months.length > 12;
  const isEveryMonth = months.length <= 6;
  const labelOf = (month: YearMonth, index: number) => {
    const number = Number(month.slice(5));
    if (month === value) return `${number}月`;
    if (!isLong) return (isEveryMonth || number % 2 === 0) && `${number}月`;
    // 年は1月から右に向けて書く。選んだ月の名前と重なるときと、右端で切れるときは出さない。
    const toValue = months.indexOf(value) - index;
    const fits = (toValue < -3 || toValue > 8) && months.length - index > 5;
    return number === 1 && fits && `${month.slice(0, 4)}年`;
  };

  return (
    <fieldset className="mt-4 flex min-w-0">
      <legend className="sr-only">金額を出す月</legend>
      <div
        aria-hidden="true"
        className="relative w-10 shrink-0 text-[10.5px]/none text-sub tabular-nums"
        style={{ height: PLOT_HEIGHT }}
      >
        {ticks.map((tick) => (
          <span
            key={tick}
            className="absolute right-1.5 translate-y-1/2 whitespace-nowrap"
            style={{ bottom: `${(tick / max) * 100}%` }}
          >
            {axisLabel(tick)}
          </span>
        ))}
      </div>
      <div className="relative min-w-0 flex-1">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0"
          style={{ height: PLOT_HEIGHT }}
        >
          {ticks.map((tick) => (
            <span
              key={tick}
              className={cn(
                "absolute inset-x-0 h-px",
                tick === 0 ? "bg-slate-300" : "bg-line",
              )}
              style={{ bottom: `${(tick / max) * 100}%` }}
            />
          ))}
        </div>
        {/* 上に飛び出す選んだ印が、横に動かすときに切れないようにする。 */}
        <div
          key={months.length}
          ref={scrollToEnd}
          className="-mt-2 overflow-x-auto overflow-y-hidden pt-2"
        >
          {/* 右端の月の名前が切れないように空ける。 */}
          <div className="flex pr-1.5">
            {columns.map(({ month, amounts, total }, index) => (
              <label
                key={month}
                className="relative flex min-w-1.5 flex-1 flex-col items-center"
              >
                <input
                  type="radio"
                  name={name}
                  checked={month === value}
                  onChange={() => onChange(month)}
                  aria-label={`${monthLabel(month)}末 ${total === undefined ? "記録なし" : formatYen(total)}`}
                  className="peer absolute inset-0 z-10 cursor-pointer appearance-none outline-none"
                />
                {/* 選んだ印は、値から決める。iOS 27のSafariは、:checkedが変わっても
                    隣の要素を描き直さないことがある。 */}
                <span
                  className={cn(
                    "absolute inset-y-0 -top-1.5 w-[min(26px,100%)] rounded-md peer-focus-visible:outline-2 peer-focus-visible:-outline-offset-2 peer-focus-visible:outline-link",
                    month === value && "bg-line",
                  )}
                />
                <span
                  className="relative w-[min(16px,62%)]"
                  style={{ height: PLOT_HEIGHT }}
                >
                  {stack(amounts, max).map(
                    (bar, i) =>
                      bar.height > 0 && (
                        <span
                          key={series[i]?.key}
                          data-testid="asset-bar"
                          className={cn("absolute inset-x-0", series[i]?.color)}
                          style={bar}
                        />
                      ),
                  )}
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "relative flex h-6 w-0 items-center text-[10.5px] whitespace-nowrap",
                    month === value ? "font-bold text-ink" : "text-sub",
                    isLong && month !== value ? "-ml-1" : "justify-center",
                  )}
                >
                  {labelOf(month, index)}
                </span>
              </label>
            ))}
          </div>
        </div>
      </div>
    </fieldset>
  );
}
