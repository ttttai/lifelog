import type { Event } from "@lifelog/contract";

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
