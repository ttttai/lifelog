import type { TodoStatus } from "../features/todos/todo-list-screen";

/** Todoの一覧の表示を決める、検索パラメータ。メンバーは、カレンダーと同じものを使う。 */
export type TodoSearch = {
  status?: TodoStatus;
};

// 正しくない値はないものとして扱う。
export const validateTodoSearch = ({
  status,
}: Record<string, unknown>): TodoSearch => ({
  status: status === "completed" ? status : undefined,
});
