import { formatYen } from "../../lib/yen";
import { type AssetChange, changeText } from "./asset-view";

/** 選んだ月の合計と、1つ前の記録との差。月を変えても下が動かないように、高さは変えない。 */
export function AssetSummary({
  label,
  total,
  change,
}: {
  label: string;
  /** 記録がなければundefined。 */
  total?: number;
  change?: AssetChange;
}) {
  return (
    <div role="status" className="px-1 pt-2 pb-2.5">
      <p className="text-xs text-sub">{label}</p>
      <p className="flex min-h-[1.4em] items-center text-[min(30px,9vw)] font-bold tabular-nums">
        {total === undefined ? (
          <span className="text-base font-medium text-sub">
            記録がありません
          </span>
        ) : (
          formatYen(total)
        )}
      </p>
      <p className="min-h-5 text-[13px]/5 tabular-nums">
        {change && changeText(change)}
      </p>
    </div>
  );
}
