import { addMonths, parseYearMonth, type YearMonth } from "@lifelog/contract";
import {
  type UseQueryResult,
  usePrefetchQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { eventQuery, monthEventsQuery } from "./event-queries";

/** 読み込めなかったか。試し直している間も、押したボタンが消えないようにtrueのままにする。
    画面を開く前の、先読みの失敗は数えない。 */
export const hasFailed = (query: UseQueryResult) =>
  query.isError || (query.isPending && query.isFetchedAfterMount);

/** 1か月の表に出る予定。前後の月も先に読んでおく。 */
export function useMonthEvents(groupId: string, month: YearMonth) {
  // 表示できない月の代わりに今の月を渡すと、何も増えない。
  const neighbor = (count: number) =>
    parseYearMonth(addMonths(month, count)) ?? month;
  usePrefetchQuery(monthEventsQuery(groupId, neighbor(-1)));
  usePrefetchQuery(monthEventsQuery(groupId, neighbor(1)));
  return useQuery(monthEventsQuery(groupId, month));
}

/** 1件の予定。dataは、削除されていればnull。 */
export const useEvent = (groupId: string, eventId: string) =>
  useQuery(eventQuery(useQueryClient(), groupId, eventId));
