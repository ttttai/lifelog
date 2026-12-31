import type { LocalDate } from "../calendar/month-grid";
import { addMonths, dateInMonth, toYearMonth } from "../calendar/year-month";

/** 入力画面に並べる数。「すべて」と合わせて、4列2段になる。 */
const FREQUENT_COUNT = 7;
const RECENT_MONTHS = 3;

/** よく使うカテゴリを選ぶために、記録を数える期間。両端の日を含む。 */
export function recentUsePeriod(today: LocalDate): {
  from: LocalDate;
  to: LocalDate;
} {
  const month = addMonths(toYearMonth(today), -RECENT_MONTHS);
  return { from: dateInMonth(month, Number(today.slice(8))), to: today };
}

/**
 * よく使うカテゴリ。categoriesは設定で決めた順に渡し、その順のまま返す。
 * usesは、カテゴリごとの使った件数。
 */
export function frequentCategories<T extends { id: string; hidden: boolean }>(
  categories: T[],
  uses: ReadonlyMap<string, number>,
): T[] {
  const usesOf = ({ id }: T) => uses.get(id) ?? 0;
  const visible = categories.filter(({ hidden }) => !hidden);
  // 件数が同じものは、並べ替えても元の順のまま残る。
  const chosen = new Set(
    visible.toSorted((a, b) => usesOf(b) - usesOf(a)).slice(0, FREQUENT_COUNT),
  );
  return visible.filter((category) => chosen.has(category));
}
