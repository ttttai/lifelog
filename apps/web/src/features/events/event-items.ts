import {
  type Event,
  type Group,
  type LocalDate,
  monthGrid,
  occurrencesBetween,
  toYearMonth,
  type YearMonth,
} from "@lifelog/contract";
import { periodLabel } from "./period-label";

export type Tone = "first" | "second" | "everyone";

const tones: Record<Group["members"][number]["color"], Tone> = {
  blue: "first",
  rose: "second",
};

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
    .filter(
      ({ memberId }) => !member || memberId === null || memberId === member,
    )
    .flatMap((event) =>
      occurrencesBetween(event, from, to).map((occurrence) => ({
        ...occurrence,
        event,
        key: `${event.id}:${occurrence.startDate}`,
        // 終日は時刻が空なので、先になる。
        order: `${event.startTime ?? ""} ${event.title}`,
      })),
    );

const ownerOf = (event: Event, members: Group["members"]) =>
  members.find(({ id }) => id === event.memberId);

// 参加したばかりの相手の予定は、メンバーを読み直すまで全員の色になる。
const toneOf = (event: Event, members: Group["members"]): Tone => {
  const owner = ownerOf(event, members);
  return owner ? tones[owner.color] : "everyone";
};

/** 誰の予定か。まだ読み直していない相手の名前はわからないので、省略する。 */
export const eventOwner = (event: Event, members: Group["members"]) => ({
  tone: toneOf(event, members),
  name: event.memberId === null ? "全員" : ownerOf(event, members)?.displayName,
});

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
      tone: toneOf(event, members),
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
      const { tone, name } = eventOwner(event, members);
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

/** 表示中の月に1日でも重なる件数。 */
export const countInMonth = (
  items: { startDate: LocalDate; endDate: LocalDate }[],
  month: YearMonth,
) =>
  items.filter(
    ({ startDate, endDate }) =>
      toYearMonth(startDate) <= month && toYearMonth(endDate) >= month,
  ).length;
