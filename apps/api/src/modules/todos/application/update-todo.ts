import type { Todo, TodoDraft } from "@lifelog/contract";
import type { GroupAccess } from "../../../shared/application/group-access";
import {
  acceptRepeatedUpdate,
  hasSameFields,
} from "../../../shared/application/repeated-save";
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
  return acceptRepeatedUpdate(
    current,
    version,
    hasSameFields<TodoDraft>(current, draft),
  );
}
