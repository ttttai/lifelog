import {
  type Event,
  type Group,
  type LocalDate,
  monthGrid,
  occurrencesBetween,
  toYearMonth,
  type YearMonth,
} from "@lifelog/contract";

type Tone = "first" | "second" | "everyone";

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

/** 予定の1回分を、カレンダーに出す1件にする。memberを省略すると全体。 */
export function eventItems(
  events: Event[],
  {
    month,
    members,
    member,
  }: { month: YearMonth; members: Group["members"]; member?: string },
) {
  const { from, to } = gridRange(month);
  // 参加したばかりの相手の予定は、メンバーを読み直すまで全員の色になる。
  const toneOf = (memberId: string | null): Tone => {
    const owner = members.find(({ id }) => id === memberId);
    return owner ? tones[owner.color] : "everyone";
  };

  return events
    .filter(
      ({ memberId }) => !member || memberId === null || memberId === member,
    )
    .flatMap((event) =>
      occurrencesBetween(event, from, to).map((occurrence) => ({
        ...occurrence,
        key: `${event.id}:${occurrence.startDate}`,
        label: event.title,
        tone: toneOf(event.memberId),
        // 終日は時刻が空なので、先になる。
        order: `${event.startTime ?? ""} ${event.title}`,
      })),
    );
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
