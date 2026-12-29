import { type Todo, todoSchema } from "@lifelog/contract";
import {
  MutationObserver,
  type QueryClient,
  useMutationState,
  useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";
import { isNotFound, requestJson } from "../../lib/api-client";
import { checkGroup } from "../../lib/query-client";
import { reloadedCompletion, reloadTodos, replaceTodo } from "./todo-cache";
import { todoPath } from "./todo-queries";

export type CompletionFailure = {
  todo: Todo;
  /** 完了にしようとしたか。falseなら、未完了に戻そうとした。 */
  completed: boolean;
  /** 相手が先に削除していた。 */
  deleted: boolean;
};

// 保存が終わっていない分。押した順に並ぶ。
const pendingFilters = (groupId: string) => ({
  mutationKey: ["todo-completion", groupId],
  status: "pending" as const,
});

const lastPress = (client: QueryClient, groupId: string, todoId: string) =>
  client
    .getMutationCache()
    .findAll(pendingFilters(groupId))
    .map(({ state }) => state.variables as Todo)
    .findLast(({ id }) => id === todoId);

/** 最後に押した状態を保存する。続けて押した途中の分は送らない。 */
function save(client: QueryClient, groupId: string, pressed: Todo) {
  const isLast = () => lastPress(client, groupId, pressed.id) === pressed;
  const observer = new MutationObserver(client, {
    mutationKey: pendingFilters(groupId).mutationKey,
    // 同じTodoの分は、前の答えを待ってから送る。
    scope: { id: `todo-completion:${pressed.id}` },
    mutationFn: async (todo: Todo) =>
      isLast()
        ? requestJson(`${todoPath(groupId, todo.id)}/completion`, {
            method: "PUT",
            body: { completed: todo.completedAt !== null },
            schema: todoSchema,
          })
        : undefined,
    onSuccess: async (saved) => {
      if (saved) await replaceTodo(client, groupId, saved.id, saved);
    },
    onError: async (error) => {
      if (!isNotFound(error)) return;
      await replaceTodo(client, groupId, pressed.id, null);
      checkGroup(client);
    },
    onSettled: () => {
      if (isLast()) reloadTodos(client, groupId);
    },
  });
  // 外さないと、終わった後もキャッシュに残り続ける。
  return observer.mutate(pressed).finally(() => observer.reset());
}

/** 保存を待っているTodoを、押した後の状態で返す。 */
export function usePressedTodos(groupId: string) {
  const pending = useMutationState({
    filters: pendingFilters(groupId),
    select: ({ state }) => state.variables as Todo,
  });
  // 同じTodoは、後に押した分で上書きする。
  const pressed = new Map(pending.map((todo) => [todo.id, todo]));
  return {
    pressed: [...pressed.values()],
    /** 保存を待つ間は、押した後の状態にして返す。 */
    withPress: (todo: Todo): Todo => {
      const press = pressed.get(todo.id);
      return press ? { ...todo, completedAt: press.completedAt } : todo;
    },
  };
}

/** Todoの完了と取り消し。どの画面から押しても、同じ状態になる。 */
export function useTodoCompletion(groupId: string) {
  const client = useQueryClient();
  const [failures, setFailures] = useState<CompletionFailure[]>([]);
  // 答えを受け取れなかっただけで、読み直すと望んだ状態になっていれば、理由を消す。
  const unresolved = failures.filter(
    ({ todo, completed, deleted }) =>
      deleted || reloadedCompletion(client, groupId, todo) !== completed,
  );
  if (unresolved.length < failures.length) setFailures(unresolved);
  const { pressed, withPress } = usePressedTodos(groupId);

  /** 表示はすぐに変わる。最後に押した分が保存できなければ、falseになる。 */
  const setCompleted = async (
    todo: Todo,
    completed: boolean,
    onFailure?: (failure: CompletionFailure) => void,
  ) => {
    const next = {
      ...todo,
      completedAt: completed ? new Date().toISOString() : null,
    };
    const withoutThis = (current: CompletionFailure[]) =>
      current.filter((failure) => failure.todo.id !== todo.id);
    setFailures(withoutThis);
    try {
      await save(client, groupId, next);
      return true;
    } catch (error) {
      // 後に押した分が待っていれば、その結果に任せる。
      if (lastPress(client, groupId, todo.id)) return true;
      const failure = { todo, completed, deleted: isNotFound(error) };
      setFailures((current) => [...withoutThis(current), failure]);
      onFailure?.(failure);
      return false;
    }
  };

  return {
    /** 保存を待っているTodo。押した後の状態になっている。 */
    pressed,
    withPress,
    setCompleted,
    /** 保存できなかったもの。同じTodoをもう一度押すと、その分だけが消える。 */
    failures: unresolved,
    /** 最後に保存できなかったもの。 */
    failure: unresolved.at(-1),
    /** すべての理由を消す。 */
    dismissFailure: () => setFailures([]),
    dismissFailureOf: (todoIds: string[]) =>
      setFailures((current) =>
        current.filter(({ todo }) => !todoIds.includes(todo.id)),
      ),
  };
}
