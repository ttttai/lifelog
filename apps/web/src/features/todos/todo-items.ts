import {
  type LocalDate,
  type Todo,
  toYearMonth,
  type YearMonth,
} from "@lifelog/contract";
import { compareText } from "../../lib/compare-text";
import { isShownFor } from "../../lib/member-owner";

// 同じ日が締切のものの順。未完了、完了済み、タイトルの順。
const byStatusAndTitle = (a: Todo, b: Todo) =>
  Number(a.completedAt !== null) - Number(b.completedAt !== null) ||
  compareText(a.title, b.title) ||
  compareText(a.id, b.id);

/** 締切のあるTodoを、カレンダーに出す1件にする。memberを省略すると全体。 */
export const todoItems = (todos: Todo[], member?: string) =>
  [...todos]
    .sort(byStatusAndTitle)
    .flatMap(({ id, title, dueDate, memberId, completedAt }, index) =>
      dueDate && isShownFor(memberId, member)
        ? [
            {
              key: `todo:${id}`,
              startDate: dueDate,
              endDate: dueDate,
              label: title,
              // 1日の詳細と同じ順にする。文字として比べるので、桁をそろえる。
              order: String(index).padStart(6, "0"),
              checkbox:
                completedAt === null ? ("open" as const) : ("done" as const),
            },
          ]
        : [],
    );

/** その日が締切のもの。カレンダーのマスと同じ順。 */
export const dayTodos = (todos: Todo[], date: LocalDate): Todo[] =>
  todos.filter(({ dueDate }) => dueDate === date).sort(byStatusAndTitle);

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
