import type { NewRecord, Todo, TodoDraft } from "@lifelog/contract";
import type { GroupAccess } from "../../../shared/application/group-access";
import {
  createOnce,
  hasSameFields,
} from "../../../shared/application/repeated-save";
import type { TodoRepository } from "./todo-repository";
import { unknownReference } from "./unknown-reference";
import { updateTodo } from "./update-todo";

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
