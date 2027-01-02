import { SegmentedControl } from "../../components/ui/segmented-control";

/** 画面の種類。省略すると予定。 */
export type CalendarView = "account-book";

const OPTIONS = [
  { value: "schedule", label: "カレンダー" },
  { value: "account-book", label: "家計簿" },
] as const;

type Props = {
  value?: CalendarView;
  onChange: (view: CalendarView | undefined) => void;
  className?: string;
};

export function ViewSwitch({ value, onChange, className }: Props) {
  return (
    <SegmentedControl
      label="表示する内容"
      options={OPTIONS}
      value={value ?? "schedule"}
      onChange={(view) => onChange(view === "schedule" ? undefined : view)}
      className={className}
    />
  );
}
