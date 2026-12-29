import type { LocalDate } from "@lifelog/contract";

/** 月の表に出す1件。何を表すかは、カレンダーは知らない。 */
export type CalendarItem = {
  key: string;
  startDate: LocalDate;
  endDate: LocalDate;
  label: string;
  /** 同じ日に始まり、長さも同じものを並べる順。 */
  order: string;
} & (
  | { tone: "first" | "second" | "everyone"; checkbox?: undefined }
  /** 帯の代わりに、飾りのチェック欄と名前を灰色で描く。帯より後に並べる。 */
  | { checkbox: "open" | "done"; tone?: undefined }
);

export type BarTone = NonNullable<CalendarItem["tone"]>;
