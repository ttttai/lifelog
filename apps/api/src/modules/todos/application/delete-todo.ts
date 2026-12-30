import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { TodoRepository } from "./todo-repository";

export async function deleteTodo(
  deps: { todos: TodoRepository },
  access: GroupAccess,
  todoId: string,
): Promise<void> {
  if (!(await deps.todos.delete(access, todoId))) {
    throw new AppError("not_found");
  }
}
