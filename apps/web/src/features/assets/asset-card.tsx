import {
  accountsFor,
  addMonths,
  type Group,
  latestAssetTotal,
  type YearMonth,
} from "@lifelog/contract";
import { useQuery } from "@tanstack/react-query";
import { Eye, EyeOff } from "lucide-react";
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
  const EyeMark = hidden ? EyeOff : Eye;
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
            <EyeMark strokeWidth={1.75} className="size-5.5" />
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
