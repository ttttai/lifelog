import {
  type Event,
  type EventsResponse,
  eventSchema,
  eventsResponseSchema,
  type YearMonth,
} from "@lifelog/contract";
import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { ApiError, requestJson } from "../../lib/api-client";
import { ME_QUERY_KEY } from "../../lib/query-client";
import { gridRange } from "./event-items";

/** 読み込み済みのすべての月の予定。 */
export const monthsKey = (groupId: string) => ["events", groupId];
export const eventKey = (groupId: string, eventId: string) => [
  "event",
  groupId,
  eventId,
];

export const isNotFound = (error: unknown) =>
  error instanceof ApiError && error.code === "not_found";

/** グループから外れていれば、自分の情報を読み直して画面を切り替える。 */
export const checkGroup = (client: QueryClient) =>
  void client.invalidateQueries({ queryKey: ME_QUERY_KEY });

// 月ごとに分けて持つので、ほかの月の予定が出ることはない。
export function monthEventsQuery(groupId: string, month: YearMonth) {
  const { from, to } = gridRange(month);
  return queryOptions({
    queryKey: [...monthsKey(groupId), from, to],
    // 既定では、失敗してデータがない月は読み直さない。カレンダーは失敗しても
    // 残り、表示が読み込み中に戻ることもないので、いつも読み直す。
    refetchOnWindowFocus: true,
    // networkModeがalwaysだと、既定では通信が戻っても読み直さない。
    refetchOnReconnect: true,
    queryFn: async ({ client }) => {
      try {
        return await requestJson(
          `/api/groups/${groupId}/events?from=${from}&to=${to}`,
          { schema: eventsResponseSchema },
        );
      } catch (error) {
        if (isNotFound(error)) checkGroup(client);
        throw error;
      }
    },
  });
}

export const eventPath = (groupId: string, eventId: string) =>
  `/api/groups/${groupId}/events/${encodeURIComponent(eventId)}`;

/** 1件の予定。削除されていればnull。 */
export function eventQuery(
  client: QueryClient,
  groupId: string,
  eventId: string,
) {
  // 読み終わるまで、カレンダーで読んだものを出す。
  const cached = () =>
    client
      .getQueryCache()
      .findAll({ queryKey: monthsKey(groupId) })
      .map(({ state }) => ({
        event: (state.data as EventsResponse | undefined)?.events.find(
          ({ id }) => id === eventId,
        ),
        updatedAt: state.dataUpdatedAt,
      }))
      .filter(({ event }) => event)
      .sort((a, b) => b.updatedAt - a.updatedAt)[0];

  return queryOptions<Event | null>({
    queryKey: eventKey(groupId, eventId),
    initialData: () => cached()?.event,
    initialDataUpdatedAt: () => cached()?.updatedAt,
    queryFn: async () => {
      try {
        return await requestJson(eventPath(groupId, eventId), {
          schema: eventSchema,
        });
      } catch (error) {
        if (!isNotFound(error)) throw error;
        checkGroup(client);
        return null;
      }
    },
  });
}
