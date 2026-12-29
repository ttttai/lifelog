import {
  completedTodosResponseSchema,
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
};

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
