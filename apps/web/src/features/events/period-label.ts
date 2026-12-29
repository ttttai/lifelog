import type { Event, LocalDate } from "@lifelog/contract";
import { monthDayLabel, weekdayName } from "../../lib/date-label";

type Period = Pick<Event, "startDate" | "endDate" | "startTime" | "endTime">;

/** 予定の時刻か期間。両端の違う部分がわかる所から書く。 */
export function periodLabel({
  startDate,
  endDate,
  startTime,
  endTime,
}: Period): string {
  if (startDate === endDate) {
    return startTime ? `${startTime}〜${endTime}` : "終日";
  }
  const dateLabel = (date: string) => {
    const [year, month, day] = date.split("-").map(Number);
    if (startDate.slice(0, 4) !== endDate.slice(0, 4)) {
      return `${year}年${month}月${day}日`;
    }
    return startDate.slice(0, 7) === endDate.slice(0, 7)
      ? `${day}日`
      : `${month}月${day}日`;
  };
  const point = (date: string, time: string | null) =>
    time ? `${dateLabel(date)} ${time}` : dateLabel(date);
  return `${point(startDate, startTime)}〜${point(endDate, endTime)}`;
}

/** 予定の画面に出す期間。今年でなければ年も付ける。 */
export function fullPeriodLabel(
  { startDate, endDate, startTime, endTime }: Period,
  today: LocalDate,
): string {
  const yearOf = (date: LocalDate) => date.slice(0, 4);
  const label = (date: LocalDate) =>
    `${monthDayLabel(date)}(${weekdayName(date)})`;
  const withYear = (date: LocalDate) =>
    `${Number(yearOf(date))}年${label(date)}`;
  const sameYear = yearOf(startDate) === yearOf(endDate);

  const start =
    sameYear && yearOf(startDate) === yearOf(today)
      ? label(startDate)
      : withYear(startDate);
  if (startDate === endDate) {
    return startTime ? `${start} ${startTime}〜${endTime}` : `${start}・終日`;
  }
  const end = !sameYear
    ? withYear(endDate)
    : startDate.slice(0, 7) === endDate.slice(0, 7)
      ? `${Number(endDate.slice(8))}日(${weekdayName(endDate)})`
      : label(endDate);
  return startTime
    ? `${start} ${startTime}〜${end} ${endTime}`
    : `${start}〜${end}・終日`;
}
