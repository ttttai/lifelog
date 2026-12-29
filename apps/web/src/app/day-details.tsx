import type {
  AccountBookEntry,
  Event,
  Group,
  LocalDate,
  Todo,
} from "@lifelog/contract";
import { RETRYING, RetryButton } from "../components/load-error";
import { DayEntries } from "../features/account-book/day-entries";
import { dayEntryItems } from "../features/account-book/entry-items";
import { DayEvents } from "../features/events/day-events";
import { dayEvents } from "../features/events/event-items";
import { DayTodos } from "../features/todos/day-todos";
import { dayTodos } from "../features/todos/todo-items";
import { isShownFor } from "../lib/member-owner";

/** 読み込んだもの。itemsは読み終わるまで省略する。 */
type Loaded<T> = {
  items?: T[];
  /** 読み込めなかった。itemsがあれば、前に読んだものを出す。 */
  failed: boolean;
  /** 失敗した後に、試し直している。 */
  retrying: boolean;
};

type Props = {
  date: LocalDate;
  group: Group;
  /** 省略すると全体。 */
  member?: string;
  events: Loaded<Event>;
  /** 押して保存を待つ分も反映したもの。 */
  todos: Loaded<Todo>;
  /** 固定費も含む。 */
  entries: Loaded<AccountBookEntry>;
  onTodoChange: (todo: Todo, completed: boolean) => void;
  /** 読み込めなかったものだけを、もう一度読む。 */
  onRetry: () => void;
};

/** 1日の詳細の中身。読めたものから出し、残りの様子は最後に1つだけ出す。 */
export function DayDetails({
  date,
  group,
  member,
  events,
  todos,
  entries,
  onTodoChange,
  onRetry,
}: Props) {
  const eventItems =
    events.items &&
    dayEvents(events.items, { date, members: group.members, member });
  const todoItems = todos.items && dayTodos(todos.items, date);
  const entryItems =
    entries.items &&
    dayEntryItems(entries.items, { date, members: group.members, member });
  const unread = [
    { name: "予定", ...events },
    { name: "Todo", ...todos },
    { name: "家計簿", ...entries },
  ].filter(({ items }) => !items);
  const failed = unread.filter(({ failed }) => failed);
  const retrying = failed.some(({ retrying }) => retrying);
  const isEmpty =
    eventItems?.length === 0 &&
    entryItems?.length === 0 &&
    todoItems?.every(({ memberId }) => !isShownFor(memberId, member));
  const message =
    failed.length > 0
      ? // 同じ文のままだと、もう一度失敗しても読み上げられない。
        retrying
        ? RETRYING
        : `${failed.map(({ name }) => name).join("と")}を読み込めませんでした`
      : unread.length > 0
        ? "読み込み中…"
        : isEmpty && "予定もTodoも家計簿の記録もありません";

  return (
    <>
      {eventItems && <DayEvents items={eventItems} />}
      {todoItems && (
        <DayTodos
          members={group.members}
          todos={todoItems}
          member={member}
          onChange={onTodoChange}
        />
      )}
      {entryItems && <DayEntries items={entryItems} />}
      {/* 変わったことを読み上げるために、文がないときも置いておく。 */}
      <p role="status" className="px-1 text-sm text-sub empty:hidden">
        {message}
      </p>
      {failed.length > 0 && (
        <RetryButton
          retrying={retrying}
          onRetry={onRetry}
          className="mx-1 self-start text-sm"
        />
      )}
    </>
  );
}
