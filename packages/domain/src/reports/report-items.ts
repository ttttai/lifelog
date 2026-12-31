import type { LocalDate } from "../calendar/month-grid";
import type { CategoryColor } from "../categories/category-rules";
import { type Occurrence, occurrencesBetween } from "../events/occurrences";

// カードが長くなりすぎず、LINEの大きさの上限にもかからない件数。
export const REPORT_ITEMS_MAX = 10;

/** 上限までの項目と、出しきれなかった件数。 */
export type ReportList<Item> = { items: Item[]; omitted: number };

export type ReportEvent = {
  title: string;
  startDate: LocalDate;
  endDate: LocalDate;
  /** nullは終日。 */
  startTime: string | null;
  /** nullはカテゴリなし。 */
  color: CategoryColor | null;
  /** 一人だけの予定の、その人の名前。二人の予定はnull。 */
  memberName: string | null;
};

export type ReportTodo = {
  title: string;
  dueDate: LocalDate;
  memberName: string | null;
};

export type ReportMember = { id: string; displayName: string };

export type EventSource = Parameters<typeof occurrencesBetween>[0] & {
  title: string;
  startTime: string | null;
  memberId: string | null;
  category: { color: CategoryColor } | null;
};

export type TodoSource = {
  title: string;
  dueDate: LocalDate | null;
  completedAt: string | null;
  memberId: string | null;
};

type Range = { from: LocalDate; to: LocalDate };

const limit = <Item>(items: Item[]): ReportList<Item> => ({
  items: items.slice(0, REPORT_ITEMS_MAX),
  omitted: Math.max(0, items.length - REPORT_ITEMS_MAX),
});

const nameOf = (members: ReportMember[], memberId: string | null) =>
  members.find(({ id }) => id === memberId)?.displayName ?? null;

/** 期間にかかる予定を、早い順に並べる。同じ日は終日が先。 */
export function reportEvents(
  events: EventSource[],
  { from, to }: Range,
  members: ReportMember[],
): ReportList<ReportEvent> {
  const key = ({ startDate, startTime }: ReportEvent) =>
    `${startDate} ${startTime ?? ""}`;
  return limit(
    events
      .flatMap((event) =>
        occurrencesBetween(event, from, to).map(
          (occurrence: Occurrence): ReportEvent => ({
            ...occurrence,
            title: event.title,
            startTime: event.startTime,
            color: event.category?.color ?? null,
            memberName: nameOf(members, event.memberId),
          }),
        ),
      )
      .toSorted((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0)),
  );
}

/** 期間に締切がある、終わっていないTodo。順番は変えない。 */
export function reportTodos(
  todos: TodoSource[],
  { from, to }: Range,
  members: ReportMember[],
): ReportList<ReportTodo> {
  return limit(
    todos.flatMap(({ title, dueDate, completedAt, memberId }) =>
      dueDate !== null &&
      dueDate >= from &&
      dueDate <= to &&
      completedAt === null
        ? [{ title, dueDate, memberName: nameOf(members, memberId) }]
        : [],
    ),
  );
}
