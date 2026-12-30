import { parseYearMonth } from "@lifelog/contract";
import type { AssetSearch } from "../features/assets/asset-view";

// 正しくない値はないものとして扱う。グラフにない月は、画面で最後の月にする。
export const validateAssetSearch = ({
  range,
  asOf,
}: Record<string, unknown>): AssetSearch => ({
  range:
    range === "6m" || range === "3y" || range === "all" ? range : undefined,
  asOf: typeof asOf === "string" ? parseYearMonth(asOf) : undefined,
});
