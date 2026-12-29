import {
  type LocalDate,
  type Todo,
  toYearMonth,
  type YearMonth,
} from "@lifelog/contract";
import { isShownFor } from "../../lib/member-owner";
import { compare } from "./todo-groups";

/** 締切のあるTodoを、カレンダーに出す1件にする。memberを省略すると全体。 */
export const todoItems = (todos: Todo[], member?: string) =>
  todos.flatMap(({ id, title, dueDate, memberId, completedAt }) =>
    dueDate && isShownFor(memberId, member)
      ? [
          {
            key: `todo:${id}`,
            startDate: dueDate,
            endDate: dueDate,
            label: title,
            // 未完了が先になる。
            order: `${completedAt === null ? 0 : 1} ${title}`,
            checkbox:
              completedAt === null ? ("open" as const) : ("done" as const),
          },
        ]
      : [],
  );

/** その日が締切のもの。未完了、完了済み、タイトルの順。 */
export const dayTodos = (todos: Todo[], date: LocalDate): Todo[] =>
  todos
    .filter(({ dueDate }) => dueDate === date)
    .sort(
      (a, b) =>
        Number(a.completedAt !== null) - Number(b.completedAt !== null) ||
        compare(a.title, b.title) ||
        compare(a.id, b.id),
    );

/** その月が締切の、未完了の件数。 */
export const countOpenInMonth = (
  todos: Todo[],
  { month, member }: { month: YearMonth; member?: string },
) =>
  todos.filter(
    ({ dueDate, memberId, completedAt }) =>
      dueDate !== null &&
      toYearMonth(dueDate) === month &&
      completedAt === null &&
      isShownFor(memberId, member),
  ).length;
