import { isLocalDate, type LocalDate } from "@lifelog/contract";
import type {
  SearchFilters,
  SearchTarget,
} from "../features/search/search-filters";

/** 検索の画面で探すものを決める、検索パラメータ。メンバーは、ほかの画面と同じ所にある。 */
export type SearchParams = Omit<SearchFilters, "member"> & {
  /** 探す言葉。省略すると、言葉では絞らない。 */
  q?: string;
  target?: SearchTarget;
};

const toDate = (value: unknown): LocalDate | undefined =>
  typeof value === "string" && isLocalDate(value) ? value : undefined;

function toIds(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const ids = value.filter((id) => typeof id === "string");
  return ids.length > 0 ? ids : undefined;
}

// 正しくない値はないものとして扱う。
export function validateSearchParams({
  q,
  target,
  eventCategories,
  entryCategories,
  period,
  from,
  to,
}: Record<string, unknown>): SearchParams {
  const known =
    period === "month" || period === "year" || period === "past-year"
      ? period
      : undefined;
  return {
    q: typeof q === "string" && q.trim() !== "" ? q.trim() : undefined,
    target:
      target === "event" || target === "todo" || target === "account-book"
        ? target
        : undefined,
    eventCategories: toIds(eventCategories),
    entryCategories: toIds(entryCategories),
    period: known,
    from: known ? undefined : toDate(from),
    to: known ? undefined : toDate(to),
  };
}
