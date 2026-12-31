import {
  completedTodosResponseSchema,
  type LocalDate,
  type Todo,
  todoSchema,
  todosResponseSchema,
  type YearMonth,
} from "@lifelog/contract";
import {
  infiniteQueryOptions,
  type QueryClient,
  queryOptions,
} from "@tanstack/react-query";
import type { z } from "zod";
import { isNotFound, requestJson } from "../../lib/api-client";
import { gridRange } from "../../lib/month-range";
import { checkGroup } from "../../lib/query-client";

/** allは、読み込み済みのすべての一覧。一覧を足すときも、この下に置く。 */
export const todoKeys = {
  all: (groupId: string) => ["todos", groupId],
  open: (groupId: string) => ["todos", groupId, "open"],
  completed: (groupId: string) => ["todos", groupId, "completed"],
  /** 締切の期間ごとの一覧のすべて。 */
  due: (groupId: string) => ["todos", groupId, "due"],
  dueBetween: (groupId: string, from: LocalDate, to: LocalDate) => [
    "todos",
    groupId,
    "due",
    from,
    to,
  ],
  /** 言葉で探した結果のすべて。 */
  searches: (groupId: string) => ["todos", groupId, "search"],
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

export async function read<T>(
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

/**
 * 締切が、カレンダーの1か月の表に出るもの。完了済みも含む。
 * 月ごとに分けて持つので、ほかの月のTodoが出ることはない。
 */
export function monthTodosQuery(groupId: string, month: YearMonth) {
  const { from, to } = gridRange(month);
  return queryOptions({
    ...alwaysRefetch,
    queryKey: todoKeys.dueBetween(groupId, from, to),
    queryFn: ({ client }) =>
      read(
        client,
        `/api/groups/${groupId}/todos/due?from=${from}&to=${to}`,
        todosResponseSchema,
      ),
  });
}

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
