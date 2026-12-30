import type { LocalDate } from "./month-grid";

// 日本には夏時間がないので、時差は常に9時間。
const JAPAN_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const inJapan = (now: Date) => new Date(now.getTime() + JAPAN_OFFSET_MS);

/** 端末の時間帯に関係なく、日本の今日の日付を返す。 */
export function todayInJapan(now: Date): LocalDate {
  return inJapan(now).toISOString().slice(0, 10);
}

/** 端末の時間帯に関係なく、日本の今の時刻の「時」を返す。 */
export function hourInJapan(now: Date): number {
  return inJapan(now).getUTCHours();
}

/** 日本時間の次の0時までの時間。 */
export function msUntilNextDayInJapan(now: Date): number {
  return DAY_MS - ((now.getTime() + JAPAN_OFFSET_MS) % DAY_MS);
}
