import type { LocalDate, Todo, TodosResponse } from "@lifelog/contract";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { CompletedPosition, TodoRepository } from "./todo-repository";

type Deps = { todos: TodoRepository };

const COMPLETED_PAGE_SIZE = 50;

export async function listOpenTodos(
  deps: Deps,
  access: GroupAccess,
): Promise<TodosResponse> {
  return { todos: await deps.todos.listOpen(access) };
}

export async function listDueTodos(
  deps: Deps,
  access: GroupAccess,
  range: { from: LocalDate; to: LocalDate },
): Promise<TodosResponse> {
  return { todos: await deps.todos.listDue(access, range) };
}

export async function searchTodos(
  deps: Deps,
  access: GroupAccess,
  text: string,
): Promise<TodosResponse> {
  return { todos: await deps.todos.search(access, text) };
}

export async function listEventTodos(
  deps: Deps,
  access: GroupAccess,
  eventId: string,
): Promise<TodosResponse> {
  const todos = await deps.todos.listByEvent(access, eventId);
  if (!todos) throw new AppError("not_found");
  return { todos };
}

/** nextは続きの位置。続きがなければundefined。 */
export async function listCompletedTodos(
  deps: Deps,
  access: GroupAccess,
  after: CompletedPosition | undefined,
): Promise<{ todos: Todo[]; next: CompletedPosition | undefined }> {
  // 1件多く読んで、続きがあるかを調べる。
  const found = await deps.todos.listCompleted(access, {
    after,
    limit: COMPLETED_PAGE_SIZE + 1,
  });
  const todos = found.slice(0, COMPLETED_PAGE_SIZE);
  const last = todos.at(-1);
  return {
    todos,
    next:
      found.length > COMPLETED_PAGE_SIZE && last?.completedAt
        ? { completedAt: last.completedAt, id: last.id }
        : undefined,
  };
}
