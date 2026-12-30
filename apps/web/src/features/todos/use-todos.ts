import type { YearMonth } from "@lifelog/contract";
import {
  useInfiniteQuery,
  usePrefetchQuery,
  useQuery,
} from "@tanstack/react-query";
import { neighborMonths } from "../../lib/month-range";
import {
  completedTodosQuery,
  eventTodosQuery,
  monthTodosQuery,
  openTodosQuery,
  todoQuery,
} from "./todo-queries";

/** 未完了のすべて。 */
export const useOpenTodos = (groupId: string, enabled: boolean) =>
  useQuery({ ...openTodosQuery(groupId), enabled });

/** 完了済み。新しい順に、fetchNextPageで続きを読む。 */
export const useCompletedTodos = (groupId: string, enabled: boolean) =>
  useInfiniteQuery({ ...completedTodosQuery(groupId), enabled });

/** 締切が1か月の表に出るもの。完了済みも含む。前後の月も先に読んでおく。 */
export function useMonthTodos(groupId: string, month: YearMonth) {
  const [previous, next] = neighborMonths(month);
  usePrefetchQuery(monthTodosQuery(groupId, previous));
  usePrefetchQuery(monthTodosQuery(groupId, next));
  return useQuery(monthTodosQuery(groupId, month));
}

/** 先に読んでおいた、前後の月のもの。消えているときだけ読む。 */
export const useNeighborMonthTodos = (groupId: string, month: YearMonth) =>
  useQuery({
    ...monthTodosQuery(groupId, month),
    staleTime: Number.POSITIVE_INFINITY,
  });

/** その予定に紐づくすべて。完了済みも含む。 */
export const useEventTodos = (groupId: string, eventId: string) =>
  useQuery(eventTodosQuery(groupId, eventId));

/** 1件のTodo。dataは、削除されていればnull。 */
export const useTodo = (groupId: string, todoId: string) =>
  useQuery(todoQuery(groupId, todoId));
