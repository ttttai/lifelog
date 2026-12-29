import { dayOfWeek, type LocalDate } from "@lifelog/contract";

export const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"] as const;

export const weekdayName = (date: LocalDate) => WEEKDAYS[dayOfWeek(date)];

export const monthDayLabel = (date: LocalDate) =>
  `${Number(date.slice(5, 7))}月${Number(date.slice(8))}日`;
