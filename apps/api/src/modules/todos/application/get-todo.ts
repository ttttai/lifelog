import type { Todo } from "@lifelog/contract";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { TodoRepository } from "./todo-repository";

export async function getTodo(
  deps: { todos: TodoRepository },
  access: GroupAccess,
  todoId: string,
): Promise<Todo> {
  const todo = await deps.todos.find(access, todoId);
  if (!todo) throw new AppError("not_found");
  return todo;
}
