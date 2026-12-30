import type { CategoryKind } from "@lifelog/contract";
import { SegmentedControl } from "../../components/ui/segmented-control";
import { KINDS, kindTexts } from "./category-kinds";

const OPTIONS = KINDS.map((value) => ({
  value,
  label: kindTexts[value].label,
}));

type Props = { value: CategoryKind; onChange: (kind: CategoryKind) => void };

export function KindSwitch({ value, onChange }: Props) {
  return (
    <SegmentedControl
      label="カテゴリの種類"
      options={OPTIONS}
      value={value}
      onChange={onChange}
    />
  );
}
