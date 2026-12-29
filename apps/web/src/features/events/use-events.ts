import {
  addMonths,
  eventsResponseSchema,
  parseYearMonth,
  type YearMonth,
} from "@lifelog/contract";
import {
  queryOptions,
  usePrefetchQuery,
  useQuery,
} from "@tanstack/react-query";
import { ApiError, requestJson } from "../../lib/api-client";
import { ME_QUERY_KEY } from "../../lib/query-client";
import { gridRange } from "./event-items";

// 月ごとに分けて持つので、ほかの月の予定が出ることはない。
function monthEventsQuery(groupId: string, month: YearMonth) {
  const { from, to } = gridRange(month);
  return queryOptions({
    queryKey: ["events", groupId, from, to],
    queryFn: async ({ client }) => {
      try {
        return await requestJson(
          `/api/groups/${groupId}/events?from=${from}&to=${to}`,
          { schema: eventsResponseSchema },
        );
      } catch (error) {
        // グループから外れているので、自分の情報を読み直して画面を切り替える。
        if (error instanceof ApiError && error.code === "not_found") {
          void client.invalidateQueries({ queryKey: ME_QUERY_KEY });
        }
        throw error;
      }
    },
  });
}

/** 1か月の表に出る予定。前後の月も先に読んでおく。 */
export function useMonthEvents(groupId: string, month: YearMonth) {
  // 表示できない月の代わりに今の月を渡すと、何も増えない。
  const neighbor = (count: number) =>
    parseYearMonth(addMonths(month, count)) ?? month;
  usePrefetchQuery(monthEventsQuery(groupId, neighbor(-1)));
  usePrefetchQuery(monthEventsQuery(groupId, neighbor(1)));
  return useQuery(monthEventsQuery(groupId, month));
}
