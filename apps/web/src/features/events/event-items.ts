import {
  addDays,
  addMonths,
  type Event,
  type Group,
  type LocalDate,
  occurrencesBetween,
  toYearMonth,
  type YearMonth,
} from "@lifelog/contract";
import { compareText } from "../../lib/compare-text";
import { eventColor } from "../../lib/event-color";
import { isShownFor, ownerName } from "../../lib/member-owner";
import { gridRange } from "../../lib/month-range";
import { fullPeriodLabel, periodLabel } from "./period-label";
import { recurrenceLabels } from "./recurrence-label";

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

// 空のものは省く。
const joinDetails = (...details: (string | false | undefined)[]) =>
  details.filter(Boolean).join("・");

/** 予定の1回分を、カレンダーに出す1件にする。memberを省略すると全体。 */
export function eventItems(
  events: Event[],
  { month, member }: { month: YearMonth; member?: string },
) {
  const { from, to } = gridRange(month);
  return occurrencesOf(events, member, from, to).map(
    ({ event, startDate, endDate, key, order }) => ({
      startDate,
      endDate,
      key,
      label: event.title,
      barClass: eventColor(event.category).bar,
      order,
    }),
  );
}

/** その日にかかる予定。終日が先、次に開始時刻、最後に予定名の順。 */
export function dayEvents(
  events: Event[],
  {
    date,
    members,
    member,
  }: { date: LocalDate; members: Group["members"]; member?: string },
) {
  return occurrencesOf(events, member, date, date)
    .sort((a, b) => compareText(a.order, b.order))
    .map(({ event, startDate, endDate, key }) => ({
      key,
      eventId: event.id,
      title: event.title,
      colorClass: eventColor(event.category).dot,
      details: joinDetails(
        periodLabel({ ...event, startDate, endDate }),
        ownerName(event.memberId, members),
        event.category?.name,
      ),
    }));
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
    .sort((a, b) => compareText(a.order, b.order))
    .filter(({ event }) => !seen.has(event.id) && seen.add(event.id))
    .map(({ event, startDate, endDate }) => ({
      id: event.id,
      title: event.title,
      colorClass: eventColor(event.category).dot,
      details: joinDetails(
        fullPeriodLabel({ ...event, startDate, endDate }, today),
        ownerName(event.memberId, members),
        event.category?.name,
        event.recurrence !== "none" && recurrenceLabels[event.recurrence],
      ),
    }));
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
