import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  completedTodosQuery,
  eventTodosQuery,
  openTodosQuery,
  todoQuery,
} from "./todo-queries";

/** 未完了のすべて。 */
export const useOpenTodos = (groupId: string, enabled: boolean) =>
  useQuery({ ...openTodosQuery(groupId), enabled });

/** 完了済み。新しい順に、fetchNextPageで続きを読む。 */
export const useCompletedTodos = (groupId: string, enabled: boolean) =>
  useInfiniteQuery({ ...completedTodosQuery(groupId), enabled });

/** その予定に紐づくすべて。完了済みも含む。 */
export const useEventTodos = (groupId: string, eventId: string) =>
  useQuery(eventTodosQuery(groupId, eventId));

/** 1件のTodo。dataは、削除されていればnull。 */
export const useTodo = (groupId: string, todoId: string) =>
  useQuery(todoQuery(groupId, todoId));
