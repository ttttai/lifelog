import type { LocalDate } from "./month-grid";
import { dayOfWeek } from "./year-month";

// 2022年以降の「国民の祝日に関する法律」の決まりで計算する。内閣府の一覧は翌年までしかなく、
// 取り込むと毎年の更新が要るため。2021年以前は祝日の日や名前が違ったので、一部が実際と異なる。

// 内閣府の一覧と同じく、振替休日と国民の休日はどちらも「休日」と呼ぶ。
const OTHER_HOLIDAY_NAME = "休日";

export function holidayName(date: LocalDate): string | undefined {
  return holidaysOf(Number(date.slice(0, 4))).get(date);
}

function holidaysOf(year: number): Map<LocalDate, string> {
  const national = nationalHolidaysOf(year);
  const holidays = new Map(national);

  for (const date of national.keys()) {
    // 振替休日: 祝日が日曜なら、その後の最初の祝日でない日。
    if (dayOfWeek(date) === 0) {
      let substitute = addDays(date, 1);
      while (national.has(substitute)) {
        substitute = addDays(substitute, 1);
      }
      holidays.set(substitute, OTHER_HOLIDAY_NAME);
    }
    // 国民の休日: 前日と翌日が祝日の、祝日でない日。
    const between = addDays(date, 1);
    if (!national.has(between) && national.has(addDays(date, 2))) {
      holidays.set(between, OTHER_HOLIDAY_NAME);
    }
  }
  return holidays;
}

/** 法律で名前が決まっている「国民の祝日」。 */
function nationalHolidaysOf(year: number): Map<LocalDate, string> {
  const on = (month: number, day: number): LocalDate =>
    `${year}-${pad(month)}-${pad(day)}`;
  const nthMonday = (month: number, nth: number): LocalDate => {
    const firstMonday = 1 + ((8 - dayOfWeek(on(month, 1))) % 7);
    return on(month, firstMonday + (nth - 1) * 7);
  };

  return new Map([
    [on(1, 1), "元日"],
    [nthMonday(1, 2), "成人の日"],
    [on(2, 11), "建国記念の日"],
    [on(2, 23), "天皇誕生日"],
    [on(3, equinoxDay(year, 20.8431)), "春分の日"],
    [on(4, 29), "昭和の日"],
    [on(5, 3), "憲法記念日"],
    [on(5, 4), "みどりの日"],
    [on(5, 5), "こどもの日"],
    [nthMonday(7, 3), "海の日"],
    [on(8, 11), "山の日"],
    [nthMonday(9, 3), "敬老の日"],
    [on(9, equinoxDay(year, 23.2488)), "秋分の日"],
    [nthMonday(10, 2), "スポーツの日"],
    [on(11, 3), "文化の日"],
    [on(11, 23), "勤労感謝の日"],
  ]);
}

// 春分の日と秋分の日は前年に官報で決まるので、広く使われる近似式で求める（1980〜2099年）。
function equinoxDay(year: number, dayIn1980: number): number {
  const elapsed = year - 1980;
  return Math.floor(dayIn1980 + 0.242194 * elapsed - Math.floor(elapsed / 4));
}

function addDays(date: LocalDate, count: number): LocalDate {
  const time = new Date(date);
  time.setUTCDate(time.getUTCDate() + count);
  return time.toISOString().slice(0, 10);
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}
