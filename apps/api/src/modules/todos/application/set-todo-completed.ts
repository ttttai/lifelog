import type { Todo } from "@lifelog/contract";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { TodoRepository } from "./todo-repository";

export async function setTodoCompleted(
  deps: { todos: TodoRepository },
  access: GroupAccess,
  todoId: string,
  completed: boolean,
): Promise<Todo> {
  const todo = await deps.todos.setCompleted(access, todoId, completed);
  if (!todo) throw new AppError("not_found");
  return todo;
}
