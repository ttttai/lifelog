import { categoryColors } from "../../lib/category-colors";
import { shareLabel } from "../../lib/share-label";
import { formatYen } from "../../lib/yen";
import type { CategoryAmount } from "./breakdown";

const RADIUS = 83;
const WIDTH = 34;
// 隣の色と見分けるための、1周を100としたすき間。
const GAP = 0.4;

/**
 * 支出の割合の円グラフ。一覧と同じ順に、真上から時計回りに並べる。
 * 同じ内容が一覧にあるので、読み上げない。
 */
export function CategoryChart({
  items,
  total,
}: {
  items: CategoryAmount[];
  total: number;
}) {
  const slices = items.map((item, index) => ({
    ...item,
    percent: (item.amount / total) * 100,
    start:
      (items.slice(0, index).reduce((sum, { amount }) => sum + amount, 0) /
        total) *
      100,
  }));
  return (
    <svg
      aria-hidden="true"
      data-testid="category-chart"
      viewBox="0 0 200 200"
      className="mx-auto my-2 w-39 max-w-full md:w-full"
    >
      <g transform="rotate(-90 100 100)" fill="none" strokeWidth={WIDTH}>
        {slices.map(({ category, amount, percent, start }) => {
          // 1つだけなら、すき間のない輪にする。細いものも消さない。
          const length =
            slices.length === 1 ? 100 : Math.max(percent - GAP, percent / 2);
          return (
            <circle
              key={category.id}
              cx={100}
              cy={100}
              r={RADIUS}
              pathLength={100}
              strokeDasharray={`${length} ${100 - length}`}
              strokeDashoffset={-start}
              className={categoryColors[category.color].stroke}
            >
              <title>
                {`${category.name} ${formatYen(amount)}（${shareLabel(amount, total)}）`}
              </title>
            </circle>
          );
        })}
      </g>
      <text x={100} y={90} textAnchor="middle" className="fill-sub text-[14px]">
        支出
      </text>
      <text
        x={100}
        y={112}
        textAnchor="middle"
        // 桁が多いときは、輪の内側に収まる幅に縮める。
        textLength={formatYen(total).length > 10 ? 118 : undefined}
        lengthAdjust="spacingAndGlyphs"
        className="fill-ink text-[18px] font-bold tabular-nums"
      >
        {formatYen(total)}
      </text>
    </svg>
  );
}
