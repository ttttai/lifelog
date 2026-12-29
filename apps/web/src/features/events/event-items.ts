import {
  addDays,
  addMonths,
  type Event,
  type Group,
  type LocalDate,
  monthGrid,
  occurrencesBetween,
  toYearMonth,
  type YearMonth,
} from "@lifelog/contract";
import { isShownFor, ownerOf } from "../../lib/member-owner";
import { fullPeriodLabel, periodLabel } from "./period-label";
import { recurrenceLabels } from "./recurrence-label";

/** カレンダーの1か月の表に出る、最初の日と最後の日。 */
export function gridRange(month: YearMonth): {
  from: LocalDate;
  to: LocalDate;
} {
  const dates = monthGrid(month);
  return { from: dates[0] as LocalDate, to: dates.at(-1) as LocalDate };
}

type Filter = { members: Group["members"]; member?: string };

// 選んだメンバーと全員の予定が、期間に出る回。
const occurrencesOf = (
  events: Event[],
  member: string | undefined,
  from: LocalDate,
  to: LocalDate,
) =>
  events
    .filter(({ memberId }) => isShownFor(memberId, member))
    .flatMap((event) =>
      occurrencesBetween(event, from, to).map((occurrence) => ({
        ...occurrence,
        event,
        key: `${event.id}:${occurrence.startDate}`,
        // 終日は時刻が空なので、先になる。
        order: `${event.startTime ?? ""} ${event.title}`,
      })),
    );

/** 予定の1回分を、カレンダーに出す1件にする。memberを省略すると全体。 */
export function eventItems(
  events: Event[],
  { month, members, member }: Filter & { month: YearMonth },
) {
  const { from, to } = gridRange(month);
  return occurrencesOf(events, member, from, to).map(
    ({ event, startDate, endDate, key, order }) => ({
      startDate,
      endDate,
      key,
      label: event.title,
      tone: ownerOf(event.memberId, members).tone,
      order,
    }),
  );
}

/** その日にかかる予定。終日が先、次に開始時刻、最後に予定名の順。 */
export function dayEvents(
  events: Event[],
  { date, members, member }: Filter & { date: LocalDate },
) {
  return occurrencesOf(events, member, date, date)
    .sort((a, b) => (a.order < b.order ? -1 : a.order > b.order ? 1 : 0))
    .map(({ event, startDate, endDate, key }) => {
      const { tone, name } = ownerOf(event.memberId, members);
      return {
        key,
        eventId: event.id,
        title: event.title,
        tone,
        when: periodLabel({ ...event, startDate, endDate }),
        owner: name,
      };
    });
}

/** その月にある予定を、日付の順に1行ずつ。繰り返しの予定は、その月の最初の回だけにする。 */
export function eventsInMonth(
  events: Event[],
  {
    month,
    members,
    today,
  }: { month: YearMonth; members: Group["members"]; today: LocalDate },
) {
  const from = `${month}-01`;
  const to = addDays(`${addMonths(month, 1)}-01`, -1);
  const seen = new Set<string>();
  return occurrencesOf(events, undefined, from, to)
    .map((occurrence) => ({
      ...occurrence,
      order: `${occurrence.startDate} ${occurrence.order}`,
    }))
    .sort((a, b) => (a.order < b.order ? -1 : a.order > b.order ? 1 : 0))
    .filter(({ event }) => !seen.has(event.id) && seen.add(event.id))
    .map(({ event, startDate, endDate }) => {
      const { tone, name } = ownerOf(event.memberId, members);
      return {
        id: event.id,
        title: event.title,
        tone,
        details: [
          fullPeriodLabel({ ...event, startDate, endDate }, today),
          name,
          event.recurrence !== "none" && recurrenceLabels[event.recurrence],
        ]
          .filter(Boolean)
          .join("・"),
      };
    });
}

/** 表示中の月に1日でも重なる件数。 */
export const countInMonth = (
  items: { startDate: LocalDate; endDate: LocalDate }[],
  month: YearMonth,
) =>
  items.filter(
    ({ startDate, endDate }) =>
      toYearMonth(startDate) <= month && toYearMonth(endDate) >= month,
  ).length;
