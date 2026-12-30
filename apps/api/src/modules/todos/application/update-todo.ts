import type { Todo, TodoDraft } from "@lifelog/contract";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import { getTodo } from "./get-todo";
import type { TodoRepository } from "./todo-repository";
import { unknownReference } from "./unknown-reference";

export async function updateTodo(
  deps: { todos: TodoRepository },
  access: GroupAccess,
  todoId: string,
  { version, ...draft }: TodoDraft & { version: number },
): Promise<Todo> {
  const updated = await deps.todos.update(access, todoId, version, draft);
  if (updated) return updated;

  // 変えられなかった理由を、読み直して調べる。Todoがなければnot_foundになる。
  const current = await getTodo(deps, access, todoId);
  // versionは増えるだけなので、同じままならメンバーか予定が原因。
  if (current.version === version) {
    throw await unknownReference(deps, access, draft);
  }
  throw new AppError("version_conflict");
}
