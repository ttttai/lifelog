import type { Group } from "@lifelog/contract";
import { useQuery } from "@tanstack/react-query";
import { SummaryCard } from "../../components/summary-card";
import { formatYen } from "../../lib/yen";
import { assetsQuery } from "./asset-queries";
import { assetView } from "./asset-view";
import { useAmountHidden } from "./use-amount-hidden";

/** 最後に記録した月の資産額。家計簿で見ている月では変わらない。 */
export function AssetCard({
  group,
  member,
}: {
  group: Group;
  /** 省略すると全体。 */
  member?: string;
}) {
  const { data } = useQuery(assetsQuery(group.id));
  const { hidden, toggle } = useAmountHidden();
  const view = data && assetView(data, { member });
  const total = view?.totalOf(view.month);

  return (
    <SummaryCard
      to="/assets"
      label={view ? `資産（${Number(view.month.slice(5))}月末）` : "資産"}
      action={
        total !== undefined && (
          <button
            type="button"
            aria-pressed={hidden}
            aria-label="資産額を隠す"
            onClick={toggle}
            // 見た目は小さいまま、押せる範囲を44pxにする。
            className="absolute -top-1.5 right-4 flex size-11 cursor-pointer touch-manipulation items-center justify-center rounded-lg text-sub focus-visible:outline-2 focus-visible:-outline-offset-8 focus-visible:outline-link"
          >
            <EyeIcon crossed={hidden} />
          </button>
        )
      }
    >
      <span className="block text-[min(14px,4vw)]/5 font-bold tabular-nums">
        {total === undefined ? (
          <span className="text-xs font-medium">
            {data ? "月末の金額を記録" : "–"}
          </span>
        ) : hidden ? (
          <>
            <span aria-hidden="true">￥••••••••</span>
            <span className="sr-only">隠しています</span>
          </>
        ) : (
          formatYen(total)
        )}
      </span>
    </SummaryCard>
  );
}

function EyeIcon({ crossed }: { crossed: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 14"
      className="h-3.5 w-5 overflow-visible fill-none stroke-current stroke-[1.5] [stroke-linecap:round] [stroke-linejoin:round]"
    >
      <path d="M1 7c2-3.7 5.2-6 9-6s7 2.3 9 6c-2 3.7-5.2 6-9 6S3 10.7 1 7Z" />
      <circle cx="10" cy="7" r="2.7" />
      {crossed && <path d="M3 14 17 0" />}
    </svg>
  );
}
