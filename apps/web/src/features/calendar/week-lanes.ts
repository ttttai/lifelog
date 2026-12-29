import { addDays, daysBetween, type LocalDate } from "@lifelog/contract";
import type { CalendarItem } from "./calendar-item";

export type WeekBar = {
  item: CalendarItem;
  /** 0が一番上の段。 */
  lane: number;
  /** 0が日曜。 */
  startColumn: number;
  span: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
};

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** 帯が先、チェック欄が後。それぞれ、開始日が早い順、長い順、orderの順。 */
export const compareItems = (a: CalendarItem, b: CalendarItem) =>
  Number(a.checkbox !== undefined) - Number(b.checkbox !== undefined) ||
  compareText(a.startDate, b.startDate) ||
  compareText(b.endDate, a.endDate) ||
  compareText(a.order, b.order);

/** 1週間の帯を段に並べる。hiddenは、曜日ごとの省略した件数。 */
export function layoutWeek(
  items: CalendarItem[],
  weekStart: LocalDate,
  maxLanes: number,
): { bars: WeekBar[]; hidden: number[] } {
  const weekEnd = addDays(weekStart, 6);
  const all: WeekBar[] = [];
  // 段ごとに、埋まっている曜日をビットで持つ。長い予定の繰り返しは1日に数百回
  // 重なるので、並べた帯をすべて調べ直さない。
  const used: number[] = [];
  for (const item of items
    .filter(({ startDate, endDate }) => {
      return startDate <= weekEnd && endDate >= weekStart;
    })
    .sort(compareItems)) {
    const startColumn = Math.max(0, daysBetween(weekStart, item.startDate));
    const endColumn = Math.min(6, daysBetween(weekStart, item.endDate));
    const span = endColumn - startColumn + 1;
    const columns = ((1 << span) - 1) << startColumn;
    const isFree = (taken: number) => (taken & columns) === 0;
    // チェック欄は、帯の間が空いていても、その日のすべての帯の下に置く。
    const free = item.checkbox
      ? used.findLastIndex((taken) => !isFree(taken)) + 1
      : used.findIndex(isFree);
    const lane = free === -1 ? used.length : free;
    used[lane] = (used[lane] ?? 0) | columns;
    all.push({
      item,
      lane,
      startColumn,
      span,
      continuesBefore: item.startDate < weekStart,
      continuesAfter: item.endDate > weekEnd,
    });
  }

  let bars = all.filter(({ lane }) => lane < maxLanes);
  let hidden = all.filter(({ lane }) => lane >= maxLanes);
  // 省略がある日は、件数を出すために最後の段を空ける。複数日の帯を省略すると
  // ほかの日にも省略が増えるので、変わらなくなるまで繰り返す。
  for (;;) {
    const blocking = bars.filter(
      (bar) =>
        bar.lane === maxLanes - 1 &&
        hidden.some((other) => overlaps(other, bar)),
    );
    if (blocking.length === 0) break;
    bars = bars.filter((bar) => !blocking.includes(bar));
    hidden = [...hidden, ...blocking];
  }

  return {
    bars,
    hidden: Array.from(
      { length: 7 },
      (_, column) =>
        hidden.filter((bar) => overlaps(bar, { startColumn: column, span: 1 }))
          .length,
    ),
  };
}

type Columns = Pick<WeekBar, "startColumn" | "span">;

const overlaps = (a: Columns, b: Columns) =>
  a.startColumn < b.startColumn + b.span &&
  b.startColumn < a.startColumn + a.span;
