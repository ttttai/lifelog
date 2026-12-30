import { type AccountBookEntry, type Group, totalsOf } from "@lifelog/contract";
import { type ReactNode, useId } from "react";
import { cn } from "../../lib/cn";
import { compareText } from "../../lib/compare-text";
import { monthDayLabel, weekdayName } from "../../lib/date-label";
import { formatYen } from "../../lib/yen";
import { dayEntryItems, type EntryItem, entryItems } from "./entry-items";
import { EntryRow } from "./entry-row";

type Props = {
  entries: AccountBookEntry[];
  members: Group["members"];
  /** 省略すると全体。 */
  member?: string;
};

const KINDS = [
  { kind: "income", name: "収入", colorClass: "text-income" },
  { kind: "expense", name: "支出", colorClass: "text-expense" },
] as const;

/** すべてのカテゴリの明細。収入と支出に分け、それぞれ新しい日から並べる。 */
export function EntryListByKind({ entries, members, member }: Props) {
  const totals = totalsOf(entries, member);
  // 同じ日の中は、APIの並び順のままになる。
  const items = entryItems(
    entries.toSorted((a, b) => compareText(b.date, a.date)),
    { members, member, withDate: true },
  );
  return KINDS.map(({ kind, name, colorClass }) => (
    <Section
      key={kind}
      name={name}
      total={
        <p className={cn("text-sm/5 font-bold tabular-nums", colorClass)}>
          {formatYen(totals[kind])}
        </p>
      }
      items={items.filter((item) => item.kind === kind)}
    />
  ));
}

/** 1つのカテゴリの明細。新しい日から、日付ごとに分ける。 */
export function EntryListByDay({ entries, members, member }: Props) {
  return [...new Set(entries.map(({ date }) => date))]
    .sort((a, b) => compareText(b, a))
    .map((date) => (
      <Section
        key={date}
        name={
          <time dateTime={date}>
            {monthDayLabel(date)}({weekdayName(date)})
          </time>
        }
        items={dayEntryItems(entries, {
          date,
          members,
          member,
          withoutCategory: true,
        })}
      />
    ));
}

function Section({
  name,
  total,
  items,
}: {
  name: ReactNode;
  total?: ReactNode;
  items: EntryItem[];
}) {
  const headingId = useId();
  if (items.length === 0) return null;
  return (
    <section aria-labelledby={headingId} className="pb-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 px-1 pt-1">
        <h2 id={headingId} className="text-xs/4 font-bold text-sub">
          {name}
        </h2>
        {total}
      </div>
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
