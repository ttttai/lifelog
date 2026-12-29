import type { TodoStatus } from "../features/todos/todo-list-screen";

/** Todoの一覧の表示を決める、検索パラメータ。 */
export type TodoSearch = {
  /** Todoの絞り込み。memberはカレンダーのもので、連動させない。 */
  todoMember?: string;
  status?: TodoStatus;
};

// 正しくない値はないものとして扱う。知らないメンバーは画面で全体にする。
export const validateTodoSearch = ({
  todoMember,
  status,
}: Record<string, unknown>): TodoSearch => ({
  todoMember: typeof todoMember === "string" ? todoMember : undefined,
  status: status === "completed" ? status : undefined,
});
