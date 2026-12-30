import { Link } from "@tanstack/react-router";
import { useId } from "react";
import { CategoryLabel } from "../../components/category-label";
import { Chevron } from "../../components/chevron";
import { categoryColors } from "../../lib/category-colors";
import { cn } from "../../lib/cn";
import { ignoreRepeatedTap } from "../../lib/use-repeated-tap";
import { formatYen } from "../../lib/yen";
import { type CategoryAmount, shareLabel } from "./breakdown";
import { CategoryChart } from "./category-chart";

/** カテゴリ別の金額。押すと、そのカテゴリの明細に進む。 */
export function CategoryBreakdown({ items }: { items: CategoryAmount[] }) {
  return (
    <>
      {/* 支出は画面の主な内容なので、見出しは読み上げだけにする。 */}
      <Section
        name="支出"
        headingClassName="sr-only"
        items={items.filter(({ kind }) => kind === "expense")}
        withChart
      />
      <Section
        name="収入"
        headingClassName="pt-4 pb-1 text-xs/4 font-bold text-sub"
        items={items.filter(({ kind }) => kind === "income")}
      />
    </>
  );
}

function Section({
  name,
  headingClassName,
  items,
  withChart = false,
}: {
  name: string;
  headingClassName: string;
  items: CategoryAmount[];
  withChart?: boolean;
}) {
  const headingId = useId();
  if (items.length === 0) return null;
  const largest = Math.max(...items.map(({ amount }) => amount));
  const total = items.reduce((sum, { amount }) => sum + amount, 0);
  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className={headingClassName}>
        {name}
      </h2>
      <div
        className={cn(
          withChart &&
            "md:grid md:grid-cols-[13rem_minmax(0,1fr)] md:items-start md:gap-x-8",
        )}
      >
        {withChart && <CategoryChart name={name} items={items} total={total} />}
        <ul>
          {items.map((item) => (
            <li key={item.category.id}>
              <Row item={item} largest={largest} total={total} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Row({
  item: { category, amount },
  largest,
  total,
}: {
  item: CategoryAmount;
  largest: number;
  total: number;
}) {
  return (
    <Link
      to="/account-book"
      search={(current) => ({
        ...current,
        tab: "entries",
        category: category.id,
      })}
      state={{ openedFromBreakdown: true }}
      // 同じ場所に明細の行が出るので、ダブルタップで編集まで開いてしまう。
      onClick={ignoreRepeatedTap}
      className="grid min-h-[57px] grid-cols-[minmax(0,1fr)_auto] content-center items-center gap-x-3 gap-y-2 rounded-lg py-2 focus-visible:outline-2 focus-visible:outline-link"
    >
      <span className="flex items-center justify-between gap-3 text-[15px]/5">
        <CategoryLabel category={category} />{" "}
        <span className="flex shrink-0 items-baseline gap-2 tabular-nums">
          <span className="text-[12px] text-sub">
            {shareLabel(amount, total)}
          </span>{" "}
          <span className="font-bold">{formatYen(amount)}</span>
        </span>
      </span>
      <Chevron />
      {/* 金額を見比べるための飾り。 */}
      <span
        aria-hidden="true"
        className="h-1.5 overflow-hidden rounded-full bg-surface"
      >
        <span
          data-testid="category-bar"
          className={cn(
            "block h-full min-w-1.5 rounded-full",
            categoryColors[category.color].dot,
          )}
          style={{ width: `${(amount / largest) * 100}%` }}
        />
      </span>
    </Link>
  );
}
