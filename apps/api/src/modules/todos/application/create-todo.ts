import type { Todo, TodoDraft } from "@lifelog/contract";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { TodoRepository } from "./todo-repository";
import { unknownReference } from "./unknown-reference";

export async function createTodo(
  deps: { todos: TodoRepository },
  access: GroupAccess,
  draft: TodoDraft,
): Promise<Todo> {
  const todo = await deps.todos.create(access, draft);
  if (!todo) throw await unknownReference(deps, access, draft);
  return todo;
}
