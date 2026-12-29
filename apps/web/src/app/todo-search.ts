import type { LocationRewrite } from "@tanstack/react-router";
import type { TodoStatus } from "../features/todos/todo-list-screen";

/** Todoの一覧の表示を決める、検索パラメータ。 */
export type TodoSearch = {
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

function rename(params: URLSearchParams, names: Record<string, string>) {
  const renamed = [...params].map(
    ([name, value]) => [names[name] ?? name, value] as [string, string],
  );
  return new URLSearchParams(renamed).toString();
}

/**
 * Todoの画面のURLでは、memberをTodoの絞り込みに使う。カレンダーで選んだメンバーとは
 * 連動させず、戻ったときのために別の名前で残す。アプリの中では、memberはどの画面でも
 * カレンダーのもの、todoMemberはTodoのものになる。
 */
export const todoUrl: LocationRewrite = {
  input: ({ url }) => {
    if (url.pathname === "/todos") {
      url.search = rename(url.searchParams, {
        member: "todoMember",
        calendarMember: "member",
      });
    }
    return url;
  },
  output: ({ url }) => {
    if (url.pathname === "/todos") {
      url.search = rename(url.searchParams, {
        member: "calendarMember",
        todoMember: "member",
      });
    }
    return url;
  },
};
