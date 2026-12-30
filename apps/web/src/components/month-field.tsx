import type { YearMonth } from "@lifelog/contract";
import { cn } from "../lib/cn";
import { FormRow } from "./form-row";
import { inputClass } from "./input-class";

type Props = {
  label: string;
  value: YearMonth;
  /** 選べる最初と最後の月。 */
  min: YearMonth;
  max: YearMonth;
  readOnly: boolean;
  onChange: (month: YearMonth) => void;
};

export const clampMonth = (
  month: YearMonth,
  { min, max }: { min: YearMonth; max: YearMonth },
): YearMonth => (month < min ? min : month > max ? max : month);

const numbersBetween = (first: number, last: number) =>
  Array.from({ length: last - first + 1 }, (_, index) => first + index);

/** 年と月を選ぶ。PCのSafariには月を選ぶ標準の入力欄がないので、2つに分ける。 */
export function MonthField({
  label,
  value,
  min,
  max,
  readOnly,
  onChange,
}: Props) {
  const [year = "", month = ""] = value.split("-");
  const change = (next: YearMonth) => onChange(clampMonth(next, { min, max }));
  const months = numbersBetween(1, 12)
    .map((number) => String(number).padStart(2, "0"))
    .filter((each) => `${year}-${each}` >= min && `${year}-${each}` <= max);

  return (
    <FormRow label={label} wraps>
      <fieldset
        className="ml-auto flex min-w-0 flex-wrap justify-end gap-x-3"
        aria-disabled={readOnly || undefined}
      >
        <legend className="sr-only">{label}</legend>
        <Part
          label="年"
          value={year}
          options={numbersBetween(
            Number(min.slice(0, 4)),
            Number(max.slice(0, 4)),
          ).map(String)}
          onChange={(next) => change(`${next}-${month}`)}
        />
        <Part
          label="月"
          value={month}
          options={months}
          onChange={(next) => change(`${year}-${next}`)}
        />
      </fieldset>
    </FormRow>
  );
}

function Part({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={({ target }) => onChange(target.value)}
      className={cn(
        selectClass,
        "underline decoration-faint underline-offset-4",
      )}
    >
      {options.map((option) => (
        <option key={option} value={option}>
          {Number(option)}
          {label}
        </option>
      ))}
    </select>
  );
}

const selectClass = cn(
  inputClass,
  "cursor-pointer appearance-none [text-align-last:right]",
);
