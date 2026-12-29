import {
  addMonths,
  dueDateFromEvent,
  type Group,
  type LocalDate,
  parseYearMonth,
  toYearMonth,
  type YearMonth,
} from "@lifelog/contract";
import { useRef, useState } from "react";
import { ChoiceRow } from "../../components/choice-row";
import { RETRYING, RetryButton } from "../../components/load-error";
import { MonthArrow } from "../../components/month-arrow";
import { Sheet } from "../../components/ui/sheet";
import { cn } from "../../lib/cn";
import { monthLabel } from "../../lib/date-label";
import { hasFailed } from "../../lib/query-client";
import { retryWithFocus } from "../../lib/retry-with-focus";
import { eventsInMonth } from "./event-items";
import { useEvent, useMonthEvents } from "./use-events";

type Choice = { id: string; title: string };

type ListProps = {
  group: Group;
  today: LocalDate;
  /** 選んである予定。 */
  selected: Choice | null;
  /** nullは「なし」。 */
  onSelect: (event: Choice | null) => void;
};

type Props = ListProps & {
  /** 最初に、この日の月を出す。省略すると、選んである予定の次の回の月か、今月。 */
  near?: LocalDate;
  onClose: () => void;
  onReturnFocus: () => void;
};

/** 予定を1つ選ぶ画面。置いている間、開いている。 */
export function EventPicker({ near, onClose, onReturnFocus, ...list }: Props) {
  const { group, today, selected } = list;
  const selectedEvent = useEvent(
    group.id,
    near === undefined ? selected?.id : undefined,
  );
  // 繰り返しの予定は、最初の回ではなく、次の回の月から始める。
  const start =
    near ??
    (selectedEvent.data ? dueDateFromEvent(selectedEvent.data, today) : today);
  const isLocating =
    near === undefined &&
    selected !== null &&
    selectedEvent.data === undefined &&
    !hasFailed(selectedEvent);

  return (
    <Sheet
      title="紐づく予定"
      fixedHeight
      onClose={onClose}
      onReturnFocus={onReturnFocus}
    >
      {isLocating ? (
        <p role="status" className="px-1 text-sm text-sub">
          読み込み中…
        </p>
      ) : (
        <MonthEvents
          initialMonth={
            parseYearMonth(toYearMonth(start)) ?? toYearMonth(today)
          }
          {...list}
        />
      )}
    </Sheet>
  );
}

function MonthEvents({
  group,
  today,
  selected,
  onSelect,
  initialMonth,
}: ListProps & { initialMonth: YearMonth }) {
  const [month, setMonth] = useState(initialMonth);
  const heading = useRef<HTMLHeadingElement>(null);
  const query = useMonthEvents(group.id, month);
  const events =
    query.data &&
    eventsInMonth(query.data.events, { month, members: group.members, today });
  const failed = hasFailed(query);
  const message = events
    ? events.length === 0 && "この月の予定はありません"
    : !failed
      ? "読み込み中…"
      : // 同じ文のままだと、もう一度失敗しても読み上げられない。
        query.isFetching
        ? RETRYING
        : "予定を読み込めませんでした";
  // カレンダーで表示できる範囲だけを動く。描き直す前に続けて押しても、1回ずつ進む。
  const shifted = (from: YearMonth, count: number) =>
    parseYearMonth(addMonths(from, count));
  const move = (count: number) =>
    shifted(month, count) &&
    (() => setMonth((current) => shifted(current, count) ?? current));

  return (
    <>
      {/* 予定が多い月でも、いつも同じ場所で月を移れるように、上の余白ごと残す。 */}
      <div className="sticky -top-3 z-10 -mt-3 bg-white pt-3 pb-1 md:-top-4 md:-mt-4 md:pt-4">
        {/* ほかの月を見ている間も、何を選んであるかがわかるようにする。 */}
        {selected && (
          <p className="truncate px-1 text-sm text-sub">
            選択中: {selected.title}
          </p>
        )}
        <div className="flex items-center justify-center">
          <MonthArrow direction="previous" onClick={move(-1) || undefined} />
          <h3
            ref={heading}
            tabIndex={-1}
            aria-live="polite"
            className="w-[7em] text-center text-base font-bold tabular-nums outline-none"
          >
            {monthLabel(month)}
          </h3>
          <MonthArrow direction="next" onClick={move(1) || undefined} />
        </div>
      </div>
      <ul className="flex flex-col gap-1.5">
        <li>
          <ChoiceRow
            selected={selected === null}
            onClick={() => onSelect(null)}
          >
            <span className="self-center text-sm font-medium">なし</span>
          </ChoiceRow>
        </li>
        {events?.map(({ id, title, colorClass, details }) => (
          <li key={id}>
            <ChoiceRow
              selected={id === selected?.id}
              onClick={() => onSelect({ id, title })}
            >
              <span
                className={cn("my-3 w-1 shrink-0 rounded-xs", colorClass)}
              />
              <span className="min-w-0 pt-1.5 pb-2">
                <span className="block text-sm/5 font-medium wrap-anywhere">
                  {title}
                </span>
                <span className="mt-0.5 block text-[11px]/4 text-sub wrap-anywhere">
                  {details}
                </span>
              </span>
            </ChoiceRow>
          </li>
        ))}
      </ul>
      {/* 変わったことを読み上げるために、文がないときも置いておく。 */}
      <p role="status" className="px-1 pt-3 text-sm text-sub empty:hidden">
        {message}
      </p>
      {!events && failed && (
        <RetryButton
          retrying={query.isFetching}
          onRetry={() =>
            retryWithFocus(query.refetch, () => heading.current?.focus())
          }
          className="mx-1 mt-3 text-sm"
        />
      )}
    </>
  );
}
