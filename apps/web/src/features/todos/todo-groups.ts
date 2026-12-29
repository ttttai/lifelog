import { isOverdue, type LocalDate, type Todo } from "@lifelog/contract";

export const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// APIと同じ順にして、読み直したときに並びが変わらないようにする。
const byDueDate = (a: Todo, b: Todo) =>
  compare(a.dueDate ?? "", b.dueDate ?? "") ||
  compare(a.title, b.title) ||
  compare(a.id, b.id);

/** 未完了のTodoを、期限切れ、これから、締切なしに分ける。 */
export function groupOpenTodos(
  todos: Todo[],
  today: LocalDate,
): { overdue: Todo[]; upcoming: Todo[]; noDueDate: Todo[] } {
  const sorted = [...todos].sort(byDueDate);
  const dated = sorted.filter(({ dueDate }) => dueDate !== null);
  return {
    overdue: dated.filter((todo) => isOverdue(todo, today)),
    upcoming: dated.filter((todo) => !isOverdue(todo, today)),
    noDueDate: sorted.filter(({ dueDate }) => dueDate === null),
  };
}

/** 予定に紐づくTodoの順。未完了を締切の近い順、その後に完了済みを新しい順に並べる。 */
export const sortEventTodos = (todos: Todo[]): Todo[] =>
  [...todos].sort(
    (a, b) =>
      Number(a.completedAt !== null) - Number(b.completedAt !== null) ||
      compare(b.completedAt ?? "", a.completedAt ?? "") ||
      Number(a.dueDate === null) - Number(b.dueDate === null) ||
      byDueDate(a, b),
  );
