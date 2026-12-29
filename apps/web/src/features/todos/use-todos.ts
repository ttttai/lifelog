import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { completedTodosQuery, openTodosQuery } from "./todo-queries";

/** 未完了のすべて。 */
export const useOpenTodos = (groupId: string, enabled: boolean) =>
  useQuery({ ...openTodosQuery(groupId), enabled });

/** 完了済み。新しい順に、fetchNextPageで続きを読む。 */
export const useCompletedTodos = (groupId: string, enabled: boolean) =>
  useInfiniteQuery({ ...completedTodosQuery(groupId), enabled });
