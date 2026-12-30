import { Link } from "@tanstack/react-router";
import { useId } from "react";
import { cn } from "../../lib/cn";
import type { dayEvents } from "./event-items";
import { barClasses } from "./tone-classes";

type Props = { items: ReturnType<typeof dayEvents> };

/** 1日の詳細に出す、その日の予定。なければ見出しも出さない。 */
export function DayEvents({ items }: Props) {
  const headingId = useId();
  if (items.length === 0) return null;
  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId} className="px-1 text-xs font-bold text-sub">
        予定
      </h3>
      <ul className="flex flex-col gap-1.5 pt-2">
        {items.map(({ key, eventId, title, tone, when, owner }) => (
          <li key={key}>
            <Link
              to="/events/$eventId"
              params={{ eventId }}
              className="flex min-h-[52px] gap-2.5 rounded-[10px] bg-surface px-3.5 focus-visible:outline-2 focus-visible:outline-link"
            >
              <span
                className={cn("my-3 w-1 shrink-0 rounded-xs", barClasses[tone])}
              />
              <div className="min-w-0 flex-1 pt-1.5 pb-2">
                <p className="text-sm/5 font-medium wrap-anywhere">{title}</p>
                <p className="mt-0.5 text-[11px]/4 text-ink/70 wrap-anywhere">
                  {owner ? `${when}・${owner}` : when}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
