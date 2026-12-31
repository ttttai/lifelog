import {
  type CompletedTodosResponse,
  createTodoRequestSchema,
  dateRangeQuerySchema,
  textSearchQuerySchema,
  todoCompletionSchema,
  updateTodoRequestSchema,
} from "@lifelog/contract";
import { Hono } from "hono";
import type { GroupEnv } from "../../../shared/presentation/require-group-access";
import {
  validateJson,
  validateQuery,
} from "../../../shared/presentation/validate-json";
import {
  listCompletedTodos,
  listDueTodos,
  listEventTodos,
  listOpenTodos,
  searchTodos,
} from "../application/list-todos";
import type { TodoRepository } from "../application/todo-repository";
import {
  createTodo,
  deleteTodo,
  getTodo,
  setTodoCompleted,
  updateTodo,
} from "../application/todos";
import {
  completedTodosQuerySchema,
  formatCompletedCursor,
} from "./completed-cursor";

// 認証と所属の確認は、app.tsがパスにまとめてかける。
export function todoRoutes(deps: { todos: TodoRepository }) {
  return (
    new Hono<GroupEnv>()
      // 一覧のパスは、:todoIdより先に置く。
      .get("/:groupId/todos/open", async (c) =>
        c.json(await listOpenTodos(deps, c.var.access)),
      )
      .get(
        "/:groupId/todos/completed",
        validateQuery(completedTodosQuerySchema),
        async (c) => {
          const { cursor } = c.req.valid("query");
          const { todos, next } = await listCompletedTodos(
            deps,
            c.var.access,
            cursor,
          );
          return c.json<CompletedTodosResponse>({
            todos,
            nextCursor: next ? formatCompletedCursor(next) : null,
          });
        },
      )
      .get(
        "/:groupId/todos/due",
        validateQuery(dateRangeQuerySchema),
        async (c) =>
          c.json(await listDueTodos(deps, c.var.access, c.req.valid("query"))),
      )
      .get(
        "/:groupId/todos/search",
        validateQuery(textSearchQuerySchema),
        async (c) =>
          c.json(await searchTodos(deps, c.var.access, c.req.valid("query").q)),
      )
      .get("/:groupId/events/:eventId/todos", async (c) =>
        c.json(
          await listEventTodos(deps, c.var.access, c.req.param("eventId")),
        ),
      )
      .post(
        "/:groupId/todos",
        validateJson(createTodoRequestSchema),
        async (c) => {
          const input = c.req.valid("json");
          const { saved, isNew } = await createTodo(deps, c.var.access, input);
          return c.json(saved, isNew ? 201 : 200);
        },
      )
      .get("/:groupId/todos/:todoId", async (c) =>
        c.json(await getTodo(deps, c.var.access, c.req.param("todoId"))),
      )
      .put(
        "/:groupId/todos/:todoId",
        validateJson(updateTodoRequestSchema),
        async (c) => {
          const todoId = c.req.param("todoId");
          const input = c.req.valid("json");
          return c.json(await updateTodo(deps, c.var.access, todoId, input));
        },
      )
      .put(
        "/:groupId/todos/:todoId/completion",
        validateJson(todoCompletionSchema),
        async (c) => {
          const todoId = c.req.param("todoId");
          const { completed } = c.req.valid("json");
          return c.json(
            await setTodoCompleted(deps, c.var.access, todoId, completed),
          );
        },
      )
      .delete("/:groupId/todos/:todoId", async (c) => {
        await deleteTodo(deps, c.var.access, c.req.param("todoId"));
        return c.body(null, 204);
      })
  );
}
