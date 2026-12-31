import {
  type Event,
  eventsResponseSchema,
  FIRST_DATE,
  type Group,
  LAST_DATE,
  type LocalDate,
  nearestOccurrences,
} from "@lifelog/contract";
import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { isNotFound, requestJson } from "../../lib/api-client";
import { compareText } from "../../lib/compare-text";
import { eventColor } from "../../lib/event-color";
import { ownerName } from "../../lib/member-owner";
import { checkGroup } from "../../lib/query-client";
import { monthsKey } from "./event-queries";
import { recurrenceLabels } from "./recurrence-label";

/** 言葉で探した予定。月ごとの予定と同じキーの下に置き、保存や削除に合わせて直す。 */
export const eventSearchQuery = (groupId: string, text: string) =>
  queryOptions({
    queryKey: [...monthsKey(groupId), "search", text],
    // 詳細から戻ったときに、すぐ出して同じ位置に戻れるようにする。
    gcTime: 30 * 60_000,
    // 言葉を変えるたびに、画面が読み込み中に戻らないようにする。
    placeholderData: keepPreviousData,
    refetchOnReconnect: true,
    queryFn: async ({ client }) => {
      try {
        return await requestJson(
          `/api/groups/${groupId}/events/search?${new URLSearchParams({ q: text })}`,
          { schema: eventsResponseSchema },
        );
      } catch (error) {
        if (isNotFound(error)) checkGroup(client);
        throw error;
      }
    },
  });

/** 検索の結果に出す行。繰り返しの予定は、前回と次回だけにする。 */
export function searchedEvents(
  events: Event[],
  { members, today }: { members: Group["members"]; today: LocalDate },
) {
  const range = { from: FIRST_DATE, to: LAST_DATE, today };
  return (
    [...events]
      // 同じ日は、終日が先、次に開始時刻の順にする。
      .sort((a, b) => compareText(a.startTime ?? "", b.startTime ?? ""))
      .flatMap((event) => {
        const { previous, next } = nearestOccurrences(event, range);
        return [previous, next]
          .filter((occurrence) => occurrence !== undefined)
          .map(({ startDate, endDate }) => ({
            key: `event:${event.id}:${startDate}`,
            record: { type: "event" as const, id: event.id },
            title: event.title,
            details: [
              "予定",
              event.recurrence !== "none" && recurrenceLabels[event.recurrence],
              event.category?.name,
              ownerName(event.memberId, members),
            ]
              .filter(Boolean)
              .join("・"),
            startDate,
            endDate,
            colorClass: eventColor(event.category).dot,
          }));
      })
  );
}
