import {
  type Group,
  isOverdue,
  type LocalDate,
  type Todo,
  todayInJapan,
  todosResponseSchema,
} from "@lifelog/contract";
import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { isShownFor, ownerName } from "../../lib/member-owner";
import { read, todoKeys } from "./todo-queries";

/** 言葉で探したTodo。完了済みも含む。 */
export const todoSearchQuery = (groupId: string, text: string) =>
  queryOptions({
    queryKey: [...todoKeys.searches(groupId), text],
    // 編集から戻ったときに、すぐ出して同じ位置に戻れるようにする。
    gcTime: 30 * 60_000,
    // 言葉を変えるたびに、画面が読み込み中に戻らないようにする。
    placeholderData: keepPreviousData,
    refetchOnReconnect: true,
    queryFn: ({ client }) =>
      read(
        client,
        `/api/groups/${groupId}/todos/search?${new URLSearchParams({ q: text })}`,
        todosResponseSchema,
      ),
  });

/** 締切の日。締切のない完了済みは、完了した日。 */
const dateOf = ({ dueDate, completedAt }: Todo) =>
  dueDate ?? (completedAt && todayInJapan(new Date(completedAt)));

type SearchedOptions = {
  members: Group["members"];
  today: LocalDate;
  /** 省略すると全体。 */
  member?: string;
  from?: LocalDate;
  to?: LocalDate;
};

/** 検索の結果に出す行。期間で絞ると、日付のないものは出さない。 */
export const searchedTodos = (
  todos: Todo[],
  { members, today, member, from, to }: SearchedOptions,
) =>
  todos.flatMap((todo) => {
    const isCompleted = todo.completedAt !== null;
    const date = dateOf(todo);
    const isInRange = date
      ? (!from || from <= date) && (!to || date <= to)
      : !from && !to;
    if (!isInRange || !isShownFor(todo.memberId, member)) return [];
    return {
      key: `todo:${todo.id}`,
      record: { type: "todo" as const, id: todo.id },
      title: todo.title,
      details: [
        isCompleted ? "完了したTodo" : "Todo",
        ownerName(todo.memberId, members),
      ]
        .filter(Boolean)
        .join("・"),
      startDate: date,
      endDate: date,
      checkbox: isCompleted ? ("done" as const) : ("open" as const),
      isOverdue: isOverdue(todo, today),
    };
  });
