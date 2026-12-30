import { SegmentedControl } from "../../components/ui/segmented-control";
import type { AssetRange } from "./asset-view";

const RANGES = [
  { value: "6m", label: "6か月" },
  { value: "1y", label: "1年" },
  { value: "3y", label: "3年" },
  { value: "all", label: "すべて" },
] as const;

export function RangeSwitch({
  value,
  onChange,
}: {
  value?: AssetRange;
  onChange: (range: AssetRange | undefined) => void;
}) {
  return (
    <SegmentedControl
      label="グラフの期間"
      options={RANGES}
      value={value ?? "1y"}
      onChange={(range) => onChange(range === "1y" ? undefined : range)}
    />
  );
}
