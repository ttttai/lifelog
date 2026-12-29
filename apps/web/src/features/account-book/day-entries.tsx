import { useId } from "react";
import type { EntryItem } from "./entry-items";
import { EntryRow } from "./entry-row";

const SECTIONS = [
  { kind: "expense", name: "支出" },
  { kind: "income", name: "収入" },
] as const;

/** 1日の詳細に出す、その日の支出と収入。ない方は見出しも出さない。 */
export function DayEntries({ items }: { items: EntryItem[] }) {
  return SECTIONS.map(({ kind, name }) => (
    <Section
      key={kind}
      name={name}
      items={items.filter((item) => item.kind === kind)}
    />
  ));
}

function Section({ name, items }: { name: string; items: EntryItem[] }) {
  const headingId = useId();
  if (items.length === 0) return null;
  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId} className="px-1 text-xs font-bold text-sub">
        {name}
      </h3>
      <ul className="flex flex-col gap-1.5 pt-2">
        {items.map((item) => (
          <li key={item.key}>
            <EntryRow item={item} />
          </li>
        ))}
      </ul>
    </section>
  );
}
