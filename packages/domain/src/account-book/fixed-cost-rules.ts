import type { YearMonth } from "../calendar/month-grid";
import {
  FIRST_DATE,
  LAST_DATE,
  parseYearMonth,
  toYearMonth,
} from "../calendar/year-month";
import { parseName } from "../text/parse-text";
import type { ShareProblem, Split } from "./split";
import {
  type AmountProblem,
  amountProblem,
  splitProblem,
} from "./transaction-rules";

export const FIXED_COST_NAME_MAX_LENGTH = 100;

export type FixedCostContent = {
  name: string;
  /** 円の整数。 */
  amount: number;
  categoryId: string;
  /** 払う人。 */
  memberId: string;
  split: Split;
  dayOfMonth: number;
};

export type FixedCostDraft = FixedCostContent & { startMonth: YearMonth };
/** effectiveMonthから先を、この内容にする。名前は、すべての月で変わる。 */
export type FixedCostChange = FixedCostContent & { effectiveMonth: YearMonth };
/** nullは終わりなし。 */
export type FixedCostEnd = { endMonth: YearMonth | null };

type MonthField = "startMonth" | "effectiveMonth" | "endMonth";
export type FixedCostField = keyof FixedCostContent | MonthField;

export type FixedCostProblem =
  | AmountProblem
  | ShareProblem
  | "empty"
  | "too_long"
  | "invalid_day"
  | "invalid_month"
  // 次の5つは、保存するときに確かめる。
  | "before_start"
  | "after_end"
  | "not_member"
  | "category_unavailable"
  | "split_unavailable";

export type FixedCostError = { path: FixedCostField; reason: FixedCostProblem };

type Checked<Draft> =
  { ok: true; value: Draft } | { ok: false; errors: FixedCostError[] };

const monthErrors = (path: MonthField, month: string): FixedCostError[] =>
  parseYearMonth(month) ? [] : [{ path, reason: "invalid_month" }];

function checkContent<Draft extends FixedCostContent>(
  draft: Draft,
  errorsOfMonth: FixedCostError[],
): Checked<Draft> {
  const errors: FixedCostError[] = [];

  const name = parseName(draft.name, FIXED_COST_NAME_MAX_LENGTH);
  if (!name.ok) errors.push({ path: "name", reason: name.reason });

  const wrongAmount = amountProblem(draft.amount);
  if (wrongAmount) errors.push({ path: "amount", reason: wrongAmount });

  const wrongSplit = splitProblem(draft.amount, draft.split);
  if (wrongSplit) errors.push({ path: "split", reason: wrongSplit });

  const { dayOfMonth } = draft;
  if (!Number.isInteger(dayOfMonth) || dayOfMonth < 1 || dayOfMonth > 31) {
    errors.push({ path: "dayOfMonth", reason: "invalid_day" });
  }

  errors.push(...errorsOfMonth);
  if (!name.ok || errors.length > 0) return { ok: false, errors };
  return { ok: true, value: { ...draft, name: name.value } };
}

export const checkFixedCost = (draft: FixedCostDraft) =>
  checkContent(draft, monthErrors("startMonth", draft.startMonth));

export const checkFixedCostChange = (draft: FixedCostChange) =>
  checkContent(draft, monthErrors("effectiveMonth", draft.effectiveMonth));

export function checkFixedCostEnd(draft: FixedCostEnd): Checked<FixedCostEnd> {
  const errors =
    draft.endMonth === null ? [] : monthErrors("endMonth", draft.endMonth);
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: draft };
}

type Revisions = { effectiveMonth: YearMonth }[];

type MonthRange = { min: YearMonth; max: YearMonth };

/** 保存済みの固定費を終われる、最初と最後の月。 */
export const endableMonths = (cost: { revisions: Revisions }): MonthRange => ({
  min: cost.revisions[0]?.effectiveMonth ?? toYearMonth(FIRST_DATE),
  max: toYearMonth(LAST_DATE),
});

/** 保存済みの固定費を変えられる、最初と最後の月。 */
export const changeableMonths = (cost: {
  endMonth: YearMonth | null;
  revisions: Revisions;
}): MonthRange => {
  const { min, max } = endableMonths(cost);
  return { min, max: cost.endMonth ?? max };
};

/** 保存済みの固定費を、その月から変えられない理由。 */
export function effectiveMonthProblem(
  cost: { endMonth: YearMonth | null; revisions: Revisions },
  effectiveMonth: YearMonth,
): "before_start" | "after_end" | undefined {
  const { min, max } = changeableMonths(cost);
  if (effectiveMonth < min) return "before_start";
  return effectiveMonth > max ? "after_end" : undefined;
}

/** 保存済みの固定費を、その月で終われない理由。 */
export function endMonthProblem(
  cost: { revisions: Revisions },
  endMonth: YearMonth | null,
): "before_start" | undefined {
  return endMonth !== null && endMonth < endableMonths(cost).min
    ? "before_start"
    : undefined;
}
