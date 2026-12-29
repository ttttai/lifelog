import {
  type NewRecord,
  type Todo,
  type TodoDraft,
  todoSchema,
} from "@lifelog/contract";
import {
  type QueryClient,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { z } from "zod";
import { isNotFound, requestJson } from "../../lib/api-client";
import { checkGroup } from "../../lib/query-client";
import { reloadTodos, replaceTodo } from "./todo-cache";
import { todoPath } from "./todo-queries";

// 相手が先に削除していたら、削除されたTodoとして扱う。
async function markDeleted(
  client: QueryClient,
  groupId: string,
  todoId: string,
) {
  await replaceTodo(client, groupId, todoId, null);
  checkGroup(client);
}

export function useCreateTodo(groupId: string, onCreated?: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: NewRecord<TodoDraft>) =>
      requestJson(`/api/groups/${groupId}/todos`, {
        method: "POST",
        body,
        schema: todoSchema,
      }),
    onSuccess: (todo: Todo) => {
      onCreated?.();
      return replaceTodo(client, groupId, todo.id, todo);
    },
    onError: (error) => {
      if (isNotFound(error)) checkGroup(client);
    },
    onSettled: () => reloadTodos(client, groupId),
  });
}

export function useUpdateTodo(groupId: string, todoId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: TodoDraft & { version: number }) =>
      requestJson(todoPath(groupId, todoId), {
        method: "PUT",
        body,
        schema: todoSchema,
      }),
    onSuccess: (todo: Todo) => replaceTodo(client, groupId, todoId, todo),
    onError: async (error) => {
      if (isNotFound(error)) await markDeleted(client, groupId, todoId);
    },
    onSettled: () => reloadTodos(client, groupId),
  });
}

export function useDeleteTodo(groupId: string, todoId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      requestJson(todoPath(groupId, todoId), {
        method: "DELETE",
        schema: z.undefined(),
      }),
    onSuccess: () => replaceTodo(client, groupId, todoId, null),
    onError: async (error) => {
      if (isNotFound(error)) await markDeleted(client, groupId, todoId);
    },
    onSettled: () => reloadTodos(client, groupId),
  });
}
