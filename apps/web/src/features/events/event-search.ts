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
import { isShownFor, ownerName } from "../../lib/member-owner";
import { checkGroup } from "../../lib/query-client";
import { type RecordSearch, recordSearchParams } from "../../lib/record-search";
import { searchesKey } from "./event-queries";
import { recurrenceLabels } from "./recurrence-label";

/** 言葉で探した予定。保存や削除に合わせて直す。 */
export const eventSearchQuery = (groupId: string, search: RecordSearch) =>
  queryOptions({
    queryKey: [...searchesKey(groupId), recordSearchParams(search)],
    // 詳細から戻ったときに、すぐ出して同じ位置に戻れるようにする。
    gcTime: 30 * 60_000,
    // 言葉を変えるたびに、画面が読み込み中に戻らないようにする。
    placeholderData: keepPreviousData,
    refetchOnReconnect: true,
    queryFn: async ({ client }) => {
      try {
        return await requestJson(
          `/api/groups/${groupId}/events/search?${recordSearchParams(search)}`,
          { schema: eventsResponseSchema },
        );
      } catch (error) {
        if (isNotFound(error)) checkGroup(client);
        throw error;
      }
    },
  });

type SearchedOptions = {
  members: Group["members"];
  today: LocalDate;
  /** 省略すると全体。 */
  member?: string;
  from?: LocalDate;
  to?: LocalDate;
};

/** 検索の結果に出す行。繰り返しの予定は、前回と次回だけにする。 */
export function searchedEvents(
  events: Event[],
  {
    members,
    today,
    member,
    from = FIRST_DATE,
    to = LAST_DATE,
  }: SearchedOptions,
) {
  return (
    events
      .filter(({ memberId }) => isShownFor(memberId, member))
      // 同じ日は、終日が先、次に開始時刻の順にする。
      .sort((a, b) => compareText(a.startTime ?? "", b.startTime ?? ""))
      .flatMap((event) => {
        const { previous, next } = nearestOccurrences(event, {
          from,
          to,
          today,
        });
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
