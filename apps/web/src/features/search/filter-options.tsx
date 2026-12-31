import type { Category, Group, LocalDate } from "@lifelog/contract";
import { isLocalDate, LAST_DATE } from "@lifelog/contract";
import { type ReactNode, useId, useState } from "react";
import { pickerClass } from "../../components/input-class";
import { RETRYING, RetryButton } from "../../components/load-error";
import { CheckMark } from "../../components/ui/checkbox";
import { categoryColors } from "../../lib/category-colors";
import { cn } from "../../lib/cn";
import { selfFirst } from "../../lib/member-owner";
import {
  type DateRange,
  isRangeReversed,
  type Period,
  rangeLabel,
  rangeOf,
  type SearchFilters,
} from "./search-filters";

export const RANGE_REVERSED = "終了日は開始日以後にしてください";

type OptionProps = {
  name: string;
  checked: boolean;
  onSelect: () => void;
  /** 右に出す補足。 */
  aside?: ReactNode;
  children: ReactNode;
};

/** 1つだけ選ぶ一覧の行。 */
function OptionRow({ name, checked, onSelect, aside, children }: OptionProps) {
  return (
    <label className="relative flex min-h-[54px] cursor-pointer items-center gap-3 border-b border-line py-2 last:border-b-0 has-focus-visible:outline-2 has-focus-visible:outline-link">
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onSelect}
        className="absolute inset-0 cursor-pointer appearance-none outline-none"
      />
      <span
        className={cn(
          "min-w-0 flex-1 text-[15px] wrap-anywhere",
          checked && "font-bold",
        )}
      >
        {children}
      </span>
      {aside && <span className="text-xs text-sub tabular-nums">{aside}</span>}
      {checked && <CheckMark className="h-[9px] w-3 shrink-0" />}
    </label>
  );
}

export function MemberOptions({
  group,
  value,
  onChange,
}: {
  group: Group;
  value?: string;
  onChange: (member: string | undefined) => void;
}) {
  const name = useId();
  const options = [{ id: undefined, displayName: "全体" }, ...selfFirst(group)];
  return options.map(({ id, displayName }) => (
    <OptionRow
      key={id ?? ""}
      name={name}
      checked={id === value}
      onSelect={() => onChange(id)}
    >
      {displayName}
    </OptionRow>
  ));
}

const PERIODS = [
  { value: undefined, label: "すべての期間" },
  { value: "month", label: "今月" },
  { value: "year", label: "今年" },
  { value: "past-year", label: "過去1年" },
] as const;

export const periodName = (period: Period) =>
  PERIODS.find(({ value }) => value === period)?.label;

export function PeriodOptions({
  today,
  value,
  onChange,
}: {
  today: LocalDate;
  value: Pick<SearchFilters, "period" | "from" | "to">;
  onChange: (value: Pick<SearchFilters, "period" | "from" | "to">) => void;
}) {
  const name = useId();
  const errorId = useId();
  // 日付を選ぶ欄は、どちらの日付も入れていない間も出しておく。
  const [picking, setPicking] = useState(Boolean(value.from || value.to));
  const isPicking = !value.period && picking;
  const isReversed = isRangeReversed(value);

  const pickDate = (changed: DateRange) =>
    onChange({ period: undefined, from: value.from, to: value.to, ...changed });
  const dateField = (label: string, key: "from" | "to") => (
    <DateField
      label={label}
      value={value[key]}
      errorId={isReversed ? errorId : undefined}
      onChange={(date) => pickDate({ [key]: date })}
    />
  );

  return (
    <>
      {PERIODS.map(({ value: period, label }) => (
        <OptionRow
          key={label}
          name={name}
          checked={!isPicking && period === value.period}
          onSelect={() => {
            setPicking(false);
            onChange({ period, from: undefined, to: undefined });
          }}
          aside={period && rangeLabel(rangeOf({ period }, today), today)}
        >
          {label}
        </OptionRow>
      ))}
      <OptionRow
        name={name}
        checked={isPicking}
        onSelect={() => {
          setPicking(true);
          pickDate({});
        }}
        aside={
          !isPicking && (
            <svg
              aria-hidden="true"
              viewBox="0 0 5 8"
              className="mr-1 h-2.5 w-1.5 overflow-visible fill-none stroke-current stroke-[1.5] [stroke-linecap:round] [stroke-linejoin:round]"
            >
              <path d="M0 0 4 4 0 8" />
            </svg>
          )
        }
      >
        日付を選ぶ
      </OptionRow>
      {isPicking && (
        <div className="pb-2">
          {dateField("開始日", "from")}
          {dateField("終了日", "to")}
          <p id={errorId} role="alert" className="text-xs text-danger">
            {isReversed && RANGE_REVERSED}
          </p>
        </div>
      )}
    </>
  );
}

/** 年を打っている途中の「0002年」のような値も残し、使える日付になったときだけ伝える。 */
function DateField({
  label,
  value,
  errorId,
  onChange,
}: {
  label: string;
  value?: LocalDate;
  errorId?: string;
  onChange: (date: LocalDate | undefined) => void;
}) {
  const [typed, setTyped] = useState(value ?? "");
  return (
    <label className="flex min-h-[54px] items-center justify-between gap-3 text-sm">
      {label}
      <input
        type="date"
        value={typed}
        max={LAST_DATE}
        aria-invalid={errorId !== undefined}
        aria-describedby={errorId}
        onChange={(event) => {
          const next = event.target.value;
          setTyped(next);
          onChange(isLocalDate(next) ? next : undefined);
        }}
        // iOSでは空の欄の幅がなくなるので、日付が入ったときと同じ幅をとる。
        className={cn(pickerClass, "min-w-32 rounded-lg bg-surface px-3")}
      />
    </label>
  );
}

/** カテゴリの一覧。itemsは、読み終わるまで省略する。 */
export type CategoryGroup = {
  title: string;
  /** 条件のどちらに入れるか。 */
  key: "eventCategories" | "entryCategories";
  items?: Category[];
};

export function CategoryOptions({
  groups,
  value,
  onChange,
  failure,
}: {
  groups: CategoryGroup[];
  value: SearchFilters;
  onChange: (changed: SearchFilters) => void;
  /** 読み込めなかったときに渡す。 */
  failure?: { retrying: boolean; onRetry: () => void };
}) {
  const toggle = (key: CategoryGroup["key"], id: string) => {
    const current = value[key] ?? [];
    const next = current.includes(id)
      ? current.filter((each) => each !== id)
      : [...current, id];
    onChange({ [key]: next.length > 0 ? next : undefined });
  };
  if (groups.some(({ items }) => !items)) {
    return (
      <>
        <p role="status" className="pt-3 text-sm text-sub">
          {!failure
            ? "読み込み中…"
            : failure.retrying
              ? RETRYING
              : "カテゴリを読み込めませんでした"}
        </p>
        {failure && <RetryButton {...failure} className="mt-3 text-sm" />}
      </>
    );
  }
  return groups.map(({ title, key, items = [] }) => (
    <fieldset key={title} className="mb-5 min-w-0">
      <legend className="mb-2 text-xs/4 font-bold text-sub">{title}</legend>
      <div className="flex flex-wrap gap-2">
        {items.map(({ id, name, color }) => {
          const checked = value[key]?.includes(id) ?? false;
          return (
            <label
              key={id}
              className={cn(
                "relative flex min-h-9 max-w-full cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] font-medium outline-offset-2 has-focus-visible:outline-2 has-focus-visible:outline-link",
                checked ? "border-ink bg-ink text-white" : "border-line",
              )}
            >
              <input
                type="checkbox"
                aria-label={name}
                checked={checked}
                onChange={() => toggle(key, id)}
                // 見た目は36pxのまま、押せる範囲を44pxに広げる。
                className="absolute inset-x-0 -inset-y-[5px] cursor-pointer appearance-none outline-none"
              />
              <span
                className={cn(
                  "size-2.5 shrink-0 rounded-full",
                  categoryColors[color].dot,
                )}
              />
              <span className="min-w-0 wrap-anywhere">{name}</span>
              {checked && <CheckMark className="ml-0.5 h-[7px] w-2.5" />}
            </label>
          );
        })}
      </div>
    </fieldset>
  ));
}
