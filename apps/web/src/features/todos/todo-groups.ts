import { isOverdue, type LocalDate, type Todo } from "@lifelog/contract";

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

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
