import type { YearMonth } from "@lifelog/contract";

export const monthLabel = (month: YearMonth) =>
  `${month.slice(0, 4)}年${Number(month.slice(5))}月`;

export function MonthHeading({ month }: { month: YearMonth }) {
  return <h1 className="text-[22px] font-bold">{monthLabel(month)}</h1>;
}
