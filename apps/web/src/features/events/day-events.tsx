import type { Event, Group, LocalDate } from "@lifelog/contract";
import { useId } from "react";
import { RETRYING, RetryButton } from "../../components/load-error";
import { cn } from "../../lib/cn";
import { dayEvents, type Tone } from "./event-items";

// Tailwindが拾えるように、クラス名は組み立てずに書く。
const barClasses: Record<Tone, string> = {
  first: "bg-member-blue",
  second: "bg-member-rose",
  everyone: "bg-everyone",
};

type Props = {
  date: LocalDate;
  /** 読み終わるまで省略する。 */
  events?: Event[];
  /** 読み込めなかった。eventsがあれば、前に読んだものを出す。 */
  failed: boolean;
  /** 失敗した後に、試し直している。 */
  retrying: boolean;
  onRetry: () => void;
  members: Group["members"];
  /** 省略すると全体。 */
  member?: string;
};

/** 1日の詳細に出す、その日の予定。 */
export function DayEvents({
  date,
  events,
  failed,
  retrying,
  onRetry,
  members,
  member,
}: Props) {
  const headingId = useId();
  const items = events && dayEvents(events, { date, members, member });
  const message = items
    ? items.length === 0 && "予定はありません"
    : !failed
      ? "読み込み中…"
      : // 同じ文のままだと、もう一度失敗しても読み上げられない。
        retrying
        ? RETRYING
        : "予定を読み込めませんでした";

  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId} className="px-1 text-xs font-bold text-sub">
        予定
      </h3>
      {/* 変わったことを読み上げるために、文がないときも置いておく。 */}
      <p role="status" className="px-1 pt-2 text-sm text-sub empty:hidden">
        {message}
      </p>
      {!items && failed && (
        <RetryButton
          retrying={retrying}
          onRetry={onRetry}
          className="mx-1 mt-3 text-sm"
        />
      )}
      {items && items.length > 0 && (
        <ul className="flex flex-col gap-1.5 pt-2">
          {items.map(({ key, title, tone, when, owner }) => (
            <li
              key={key}
              className="flex min-h-[52px] gap-2.5 rounded-[10px] bg-surface px-3.5"
            >
              <span
                className={cn("my-3 w-1 shrink-0 rounded-xs", barClasses[tone])}
              />
              <div className="min-w-0 flex-1 pt-1.5 pb-2">
                <p className="text-sm/5 font-medium wrap-anywhere">{title}</p>
                <p className="mt-0.5 text-[11px]/4 text-sub wrap-anywhere">
                  {owner ? `${when}・${owner}` : when}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
