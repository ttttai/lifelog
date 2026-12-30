import {
  type NewRecord,
  type Todo,
  type TodoDraft,
  todoProblemMessage,
} from "@lifelog/contract";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import {
  acceptRepeatedUpdate,
  createOnce,
  hasSameFields,
} from "../../../shared/application/repeated-save";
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

export const createTodo = (
  deps: { todos: TodoRepository },
  access: GroupAccess,
  { id, ...draft }: NewRecord<TodoDraft>,
): Promise<{ saved: Todo; isNew: boolean }> =>
  createOnce<Todo>({
    create: () => deps.todos.create(access, id, draft),
    find: () => deps.todos.find(access, id),
    // 完了かどうかは別に送るので、比べず、変えもしない。
    isSame: (saved) => hasSameFields<TodoDraft>(saved, draft),
    replace: ({ version }) =>
      updateTodo(deps, access, id, { ...draft, version }),
    isIdTaken: () => deps.todos.isIdTaken(access, id),
    refusal: () => unknownReference(deps, access, draft),
  });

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

export async function deleteTodo(
  deps: { todos: TodoRepository },
  access: GroupAccess,
  todoId: string,
): Promise<void> {
  if (!(await deps.todos.delete(access, todoId))) {
    throw new AppError("not_found");
  }
}

/** メンバーか予定がなくて保存できなかったときに、どちらが原因かを読み直して調べる。 */
async function unknownReference(
  deps: { todos: TodoRepository },
  access: GroupAccess,
  draft: TodoDraft,
): Promise<AppError> {
  const missing = await deps.todos.findMissingReferences(access, draft);
  return new AppError("validation_failed", [
    ...(missing.member
      ? [
          {
            path: "memberId",
            message: todoProblemMessage("memberId", "not_member"),
          },
        ]
      : []),
    ...(missing.event
      ? [
          {
            path: "eventId",
            message: todoProblemMessage("eventId", "event_not_found"),
          },
        ]
      : []),
  ]);
}
