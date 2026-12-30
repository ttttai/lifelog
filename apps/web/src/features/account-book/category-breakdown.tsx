import { Link } from "@tanstack/react-router";
import { useId } from "react";
import { CategoryLabel } from "../../components/category-label";
import { Chevron } from "../../components/chevron";
import { shareLabel } from "../../lib/share-label";
import { ignoreRepeatedTap } from "../../lib/use-repeated-tap";
import { formatYen } from "../../lib/yen";
import type { CategoryAmount } from "./breakdown";
import { CategoryChart } from "./category-chart";

/** カテゴリ別の支出。押すと、そのカテゴリの明細に進む。 */
export function CategoryBreakdown({ items }: { items: CategoryAmount[] }) {
  const headingId = useId();
  if (items.length === 0) return null;
  const total = items.reduce((sum, { amount }) => sum + amount, 0);
  return (
    <section
      aria-labelledby={headingId}
      className="md:grid md:grid-cols-[min(13rem,40%)_minmax(0,1fr)] md:items-start md:gap-x-8"
    >
      {/* 円グラフの中に出ているので、見出しは読み上げだけにする。 */}
      <h2 id={headingId} className="sr-only">
        支出
      </h2>
      <CategoryChart items={items} total={total} />
      <ul className="divide-y divide-line">
        {items.map((item) => (
          <li key={item.category.id}>
            <Row item={item} total={total} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Row({
  item: { category, amount },
  total,
}: {
  item: CategoryAmount;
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
      className="flex min-h-[45px] items-center gap-3 rounded-lg py-2 text-sm/5 focus-visible:outline-2 focus-visible:outline-link"
    >
      {/* 文字を大きくしてカテゴリと並ばないときは、割合と金額を次の行に出す。 */}
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
        <span className="min-w-0 flex-[1_1_5rem]">
          <CategoryLabel category={category} />
        </span>{" "}
        <span className="ml-auto flex flex-wrap items-baseline justify-end gap-x-3 tabular-nums">
          <span className="text-[13px] text-sub">
            {shareLabel(amount, total)}
          </span>{" "}
          {/* 割合の右端をそろえるために、よくある桁数の幅を空けておく。 */}
          <span className="min-w-[96px] text-right font-bold">
            {formatYen(amount)}
          </span>
        </span>
      </span>
      <Chevron />
    </Link>
  );
}
