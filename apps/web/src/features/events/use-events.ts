import type { YearMonth } from "@lifelog/contract";
import {
  usePrefetchQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { neighborMonths } from "../../lib/month-range";
import { eventQuery, monthEventsQuery } from "./event-queries";

/** 1か月の表に出る予定。前後の月も先に読んでおく。 */
export function useMonthEvents(groupId: string, month: YearMonth) {
  const [previous, next] = neighborMonths(month);
  usePrefetchQuery(monthEventsQuery(groupId, previous));
  usePrefetchQuery(monthEventsQuery(groupId, next));
  return useQuery(monthEventsQuery(groupId, month));
}

/** 先に読んでおいた、前後の月の予定。消えているときだけ読む。 */
export const useNeighborMonthEvents = (groupId: string, month: YearMonth) =>
  useQuery({
    ...monthEventsQuery(groupId, month),
    staleTime: Number.POSITIVE_INFINITY,
  });

/** 1件の予定。dataは、削除されていればnull。eventIdを省略すると、読み込まない。 */
export const useEvent = (groupId: string, eventId: string | undefined) =>
  useQuery({
    ...eventQuery(useQueryClient(), groupId, eventId ?? ""),
    enabled: eventId !== undefined,
  });
