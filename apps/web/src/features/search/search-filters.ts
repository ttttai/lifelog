import {
  addDays,
  addMonths,
  dateInMonth,
  type LocalDate,
  toYearMonth,
} from "@lifelog/contract";
import type { SearchItem } from "./search-item";

/** 探す種類。省略するとすべて。 */
export type SearchTarget = "event" | "todo" | "account-book";

export const TARGETS = ["event", "todo", "account-book"] as const;

/** 今日から見て決まる期間。 */
export type Period = "month" | "year" | "past-year";

export type DateRange = { from?: LocalDate; to?: LocalDate };

/** 絞り込みの条件。どれも、省略すると絞らない。 */
export type SearchFilters = DateRange & {
  member?: string;
  eventCategories?: string[];
  entryCategories?: string[];
  /** 選んだ日付（fromとto）とは、一緒に使わない。 */
  period?: Period;
};

/** その種類に関係する条件だけにする。 */
export function filtersFor(
  target: SearchTarget | undefined,
  { eventCategories, entryCategories, ...common }: SearchFilters,
): SearchFilters {
  return {
    ...common,
    ...((!target || target === "event") && { eventCategories }),
    ...((!target || target === "account-book") && { entryCategories }),
  };
}

export const hasFilters = (filters: SearchFilters) =>
  Object.values(filters).some((value) => value !== undefined);

/** 選んだ種類で見つかったもの。読み終わっていなければundefined。 */
export function foundFor(
  target: SearchTarget | undefined,
  found: Partial<Record<SearchTarget, SearchItem[]>>,
  { eventCategories, entryCategories }: SearchFilters,
): SearchItem[] | undefined {
  if (target) return found[target];
  const hasCategories = Boolean(eventCategories || entryCategories);
  const parts = [
    hasCategories && !eventCategories ? [] : found.event,
    // Todoにはカテゴリがない。
    hasCategories ? [] : found.todo,
    hasCategories && !entryCategories ? [] : found["account-book"],
  ];
  const loaded = parts.filter((part) => part !== undefined);
  return loaded.length === parts.length ? loaded.flat() : undefined;
}

/** 探す期間。絞らなければ、どちらの日付もない。 */
export function rangeOf(
  { period, from, to }: SearchFilters,
  today: LocalDate,
): DateRange {
  const month = toYearMonth(today);
  const year = today.slice(0, 4);
  switch (period) {
    case "month":
      return { from: `${month}-01`, to: dateInMonth(month, 31) };
    case "year":
      return { from: `${year}-01-01`, to: `${year}-12-31` };
    case "past-year": {
      const day = Number(today.slice(8));
      const yearAgo = dateInMonth(addMonths(month, -12), day);
      return { from: addDays(yearAgo, 1), to: today };
    }
    default:
      return { ...(from && { from }), ...(to && { to }) };
  }
}

export const isRangeReversed = ({ from, to }: DateRange) =>
  from !== undefined && to !== undefined && from > to;

const slashDate = (date: LocalDate) =>
  `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`;

/** 今月の中だけなら、年を付けない。 */
export function rangeLabel({ from, to }: DateRange, today: LocalDate): string {
  const yearOf = (date: LocalDate) => `${Number(date.slice(0, 4))}/`;
  const isThisMonth = [from, to].every(
    (date) => date && toYearMonth(date) === toYearMonth(today),
  );
  const start = from && `${isThisMonth ? "" : yearOf(from)}${slashDate(from)}`;
  const isSameYear = from && to && yearOf(from) === yearOf(to);
  const end = to && `${isSameYear ? "" : yearOf(to)}${slashDate(to)}`;
  return `${start ?? ""}〜${end ?? ""}`;
}
