import {
  addMonths,
  dateInMonth,
  daysBetween,
  type LocalDate,
  toYearMonth,
} from "@lifelog/contract";

/** fromからtoまでの、満の月数。fromはtoより後でないこと。 */
function fullMonths(from: LocalDate, to: LocalDate): number {
  const [start, end] = [toYearMonth(from), toYearMonth(to)];
  const months =
    (Number(end.slice(0, 4)) - Number(start.slice(0, 4))) * 12 +
    Number(end.slice(5)) -
    Number(start.slice(5));
  const reached = dateInMonth(addMonths(start, months), Number(from.slice(8)));
  return reached > to ? months - 1 : months;
}

/** 今日から見て、いつか。1か月以上は月で、1年以上は年で数える。 */
export function distanceLabel(date: LocalDate, today: LocalDate): string {
  if (date === today) return "今日";
  const isPast = date < today;
  const months = isPast ? fullMonths(date, today) : fullMonths(today, date);
  const distance =
    months >= 12
      ? `${Math.floor(months / 12)}年`
      : months >= 1
        ? `${months}か月`
        : `${Math.abs(daysBetween(date, today))}日`;
  return `${distance}${isPast ? "前" : "後"}`;
}
