import {
  accountsFor,
  addMonths,
  type Group,
  latestAssetTotal,
  type YearMonth,
} from "@lifelog/contract";
import { useQuery } from "@tanstack/react-query";
import { SummaryCard } from "../../components/summary-card";
import { formatYen } from "../../lib/yen";
import { assetsQuery } from "./asset-queries";
import { useAmountHidden } from "./use-amount-hidden";

/** 1年以上前の月には年も付ける。幅320pxでも目のマークと重ならないように、短く書く。 */
const cardLabel = (recorded: YearMonth, month: YearMonth) =>
  recorded > addMonths(month, -12)
    ? `資産（${Number(recorded.slice(5))}月末）`
    : `資産 ${recorded.replace("-", "/")}`;

/** 家計簿で見ている月の資産額。記録がなければ、それより前で一番新しい記録の金額。 */
export function AssetCard({
  group,
  month,
  member,
}: {
  group: Group;
  month: YearMonth;
  /** 省略すると全体。 */
  member?: string;
}) {
  const { data } = useQuery(assetsQuery(group.id));
  const { hidden, toggle } = useAmountHidden();
  const latest =
    data &&
    latestAssetTotal(data.records, accountsFor(data.accounts, member), month);

  return (
    <SummaryCard
      to="/assets"
      label={latest ? cardLabel(latest.month, month) : "資産"}
      action={
        latest && (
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
        {!latest ? (
          <span className="text-xs font-medium">
            {!data
              ? "–"
              : data.records.length === 0
                ? "月末の金額を記録"
                : "記録なし"}
          </span>
        ) : hidden ? (
          <>
            <span aria-hidden="true">￥••••••••</span>
            <span className="sr-only">隠しています</span>
          </>
        ) : (
          formatYen(latest.total)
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
