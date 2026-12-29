import type { AccountBookEntry, Group, LocalDate } from "@lifelog/contract";
import { useId } from "react";
import { compareText } from "../../lib/compare-text";
import { monthDayLabel, weekdayName } from "../../lib/date-label";
import { dayEntryItems, type EntryItem } from "./entry-items";
import { EntryRow } from "./entry-row";

type Day = { date: LocalDate; items: EntryItem[] };

/** 新しい日から、日付ごとに分ける。選んだメンバーの分がない日は含めない。 */
export const entryDays = (
  entries: AccountBookEntry[],
  who: { members: Group["members"]; member?: string },
): Day[] =>
  [...new Set(entries.map(({ date }) => date))]
    .sort((a, b) => compareText(b, a))
    .map((date) => ({ date, items: dayEntryItems(entries, { date, ...who }) }))
    .filter(({ items }) => items.length > 0);

/** 日付ごとに見出しを付けた明細。 */
export function EntryList({ days }: { days: Day[] }) {
  return days.map((day) => <DaySection key={day.date} {...day} />);
}

function DaySection({ date, items }: Day) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="pb-3">
      <h2 id={headingId} className="px-1 pt-1 text-xs/4 font-bold text-sub">
        <time dateTime={date}>
          {monthDayLabel(date)}({weekdayName(date)})
        </time>
      </h2>
      <ul className="flex flex-col gap-1.5 pt-1.5">
        {items.map((item) => (
          <li key={item.key}>
            <EntryRow item={item} />
          </li>
        ))}
      </ul>
    </section>
  );
}
