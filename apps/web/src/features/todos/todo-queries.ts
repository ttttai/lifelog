import {
  completedTodosResponseSchema,
  type Todo,
  todoSchema,
  todosResponseSchema,
} from "@lifelog/contract";
import {
  infiniteQueryOptions,
  type QueryClient,
  queryOptions,
} from "@tanstack/react-query";
import type { z } from "zod";
import { isNotFound, requestJson } from "../../lib/api-client";
import { checkGroup } from "../../lib/query-client";

/** allは、読み込み済みのすべての一覧。一覧を足すときも、この下に置く。 */
export const todoKeys = {
  all: (groupId: string) => ["todos", groupId],
  open: (groupId: string) => ["todos", groupId, "open"],
  completed: (groupId: string) => ["todos", groupId, "completed"],
  /** 予定ごとの一覧のすべて。 */
  events: (groupId: string) => ["todos", groupId, "event"],
  event: (groupId: string, eventId: string) => [
    "todos",
    groupId,
    "event",
    eventId,
  ],
};

export const todoKey = (groupId: string, todoId: string) => [
  "todo",
  groupId,
  todoId,
];

export const todoPath = (groupId: string, todoId: string) =>
  `/api/groups/${groupId}/todos/${encodeURIComponent(todoId)}`;

async function read<T>(
  client: QueryClient,
  path: string,
  schema: z.ZodType<T>,
) {
  try {
    return await requestJson(path, { schema });
  } catch (error) {
    if (isNotFound(error)) checkGroup(client);
    throw error;
  }
}

// 既定では、失敗してデータがないと読み直さない。画面は失敗しても残るので、いつも読み直す。
// networkModeがalwaysだと、既定では通信が戻っても読み直さない。
const alwaysRefetch = { refetchOnWindowFocus: true, refetchOnReconnect: true };

export const openTodosQuery = (groupId: string) =>
  queryOptions({
    ...alwaysRefetch,
    queryKey: todoKeys.open(groupId),
    queryFn: ({ client }) =>
      read(client, `/api/groups/${groupId}/todos/open`, todosResponseSchema),
  });

export const completedTodosQuery = (groupId: string) =>
  infiniteQueryOptions({
    ...alwaysRefetch,
    queryKey: todoKeys.completed(groupId),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ client, pageParam }) =>
      read(
        client,
        `/api/groups/${groupId}/todos/completed${
          pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ""
        }`,
        completedTodosResponseSchema,
      ),
    getNextPageParam: ({ nextCursor }) => nextCursor ?? undefined,
  });

/** その予定に紐づくもの。完了済みも含む。 */
export const eventTodosQuery = (groupId: string, eventId: string) =>
  queryOptions({
    ...alwaysRefetch,
    queryKey: todoKeys.event(groupId, eventId),
    queryFn: async ({ client }) => {
      try {
        return await requestJson(
          `/api/groups/${groupId}/events/${encodeURIComponent(eventId)}/todos`,
          { schema: todosResponseSchema },
        );
      } catch (error) {
        if (!isNotFound(error)) throw error;
        checkGroup(client);
        // 予定が削除されると、紐づけも外れている。
        return { todos: [] };
      }
    },
  });

/** 1件のTodo。削除されていればnull。 */
export const todoQuery = (groupId: string, todoId: string) =>
  queryOptions<Todo | null>({
    queryKey: todoKey(groupId, todoId),
    queryFn: async ({ client }) => {
      try {
        return await requestJson(todoPath(groupId, todoId), {
          schema: todoSchema,
        });
      } catch (error) {
        if (!isNotFound(error)) throw error;
        checkGroup(client);
        return null;
      }
    },
  });
