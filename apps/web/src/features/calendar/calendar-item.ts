import type { LocalDate } from "@lifelog/contract";

/** 月の表に出す1件。何を表すかは、カレンダーは知らない。 */
export type CalendarItem = {
  key: string;
  startDate: LocalDate;
  endDate: LocalDate;
  label: string;
  tone: "first" | "second" | "everyone";
  /** 同じ日に始まり、長さも同じものを並べる順。 */
  order: string;
};
