import type {
  CompletedTodosResponse,
  Todo,
  TodosResponse,
} from "@lifelog/contract";
import {
  type InfiniteData,
  type QueryClient,
  useQueryClient,
} from "@tanstack/react-query";
import { todoKey, todoKeys } from "./todo-queries";

type CompletedPages = InfiniteData<CompletedTodosResponse, string | undefined>;

// すでにあれば、その場所で置き換える。nullなら外す。
const replaceIn = (todos: Todo[], todoId: string, todo: Todo | null) =>
  todos.flatMap((current) =>
    current.id !== todoId ? [current] : todo ? [todo] : [],
  );

const includes = (todos: Todo[], todoId: string) =>
  todos.some(({ id }) => id === todoId);

// todoは、この一覧に入るもの。入らなければnullを渡して外す。並べ替えは表示のときにする。
const replaceOrAdd = (
  { todos }: TodosResponse,
  todoId: string,
  todo: Todo | null,
): TodosResponse => ({
  todos:
    todo && !includes(todos, todoId)
      ? [...todos, todo]
      : replaceIn(todos, todoId, todo),
});

function replaceInCompleted(
  data: CompletedPages,
  todoId: string,
  todo: Todo | null,
): CompletedPages {
  const completed = todo?.completedAt ? todo : null;
  const isNew =
    completed && !data.pages.some(({ todos }) => includes(todos, todoId));
  return {
    ...data,
    pages: data.pages.map((page, index) => ({
      ...page,
      todos:
        // 完了が新しい順なので、先頭に足す。
        isNew && index === 0
          ? [completed, ...page.todos]
          : replaceIn(page.todos, todoId, completed),
    })),
  };
}

/** 1件と、読み込み済みのすべての一覧を、サーバーの今の内容にそろえる。削除されていればnull。 */
export async function replaceTodo(
  client: QueryClient,
  groupId: string,
  todoId: string,
  todo: Todo | null,
) {
  const all = { queryKey: todoKeys.all(groupId) };
  const [open, completed] = [
    todoKeys.open(groupId),
    todoKeys.completed(groupId),
  ];
  const single = { queryKey: todoKey(groupId, todoId) };
  // 保存する前に始まった読み込みに、古い内容で上書きされないようにする。
  await Promise.all([client.cancelQueries(all), client.cancelQueries(single)]);
  client.setQueriesData<Todo | null>(single, () => todo);
  client.setQueryData<TodosResponse>(
    open,
    (data) =>
      data &&
      replaceOrAdd(data, todoId, todo?.completedAt === null ? todo : null),
  );
  client.setQueryData<CompletedPages>(
    completed,
    (data) => data && replaceInCompleted(data, todoId, todo),
  );
  // 言葉に合うかどうかは、読み直すまでわからない。
  client.setQueriesData<TodosResponse>(
    { queryKey: todoKeys.searches(groupId) },
    (data) => data && { todos: replaceIn(data.todos, todoId, todo) },
  );
  // 紐づける予定や締切が変わると、入る一覧も変わる。
  const replaceInEach = (
    queryKey: string[],
    belongs: (todo: Todo, conditions: string[]) => boolean,
  ) => {
    for (const { queryKey: key } of client.getQueryCache().findAll({
      queryKey,
    })) {
      // 種類より後は、一覧に入る条件。
      const conditions = key.slice(queryKey.length) as string[];
      client.setQueryData<TodosResponse>(
        key,
        (data) =>
          data &&
          replaceOrAdd(
            data,
            todoId,
            todo && belongs(todo, conditions) ? todo : null,
          ),
      );
    }
  };
  replaceInEach(
    todoKeys.events(groupId),
    ({ eventId }, [id]) => eventId === id,
  );
  replaceInEach(
    todoKeys.due(groupId),
    ({ dueDate }, [from = "", to = ""]) =>
      dueDate !== null && dueDate >= from && dueDate <= to,
  );
}

/** 失敗と伝わっても、サーバーでは済んでいることがあるので、いつも読み直す。 */
export const reloadTodos = (client: QueryClient, groupId: string) =>
  void client.invalidateQueries({ queryKey: todoKeys.all(groupId) });

/**
 * 読み直した一覧からわかる、完了かどうか。読み直していないか、読んだ範囲に
 * 出ないだけかもしれなければ、undefined。
 */
export function reloadedCompletion(
  client: QueryClient,
  groupId: string,
  todo: Todo,
): boolean | undefined {
  const reloaded = client
    .getQueryCache()
    .findAll({ queryKey: todoKeys.all(groupId) })
    .filter(({ state }) => state.data !== undefined && !state.isInvalidated);
  const dataOf = (kind: string | undefined) =>
    reloaded.find(({ queryKey }) => queryKey[2] === kind)?.state.data;

  for (const { state } of reloaded) {
    const data = state.data as TodosResponse | CompletedPages;
    const todos =
      "pages" in data ? data.pages.flatMap(({ todos }) => todos) : data.todos;
    const found = todos.find(({ id }) => id === todo.id);
    if (found) return found.completedAt !== null;
  }
  // 未完了の一覧には、すべての未完了がある。
  if (dataOf(todoKeys.open(groupId)[2])) return true;

  const completed = dataOf(todoKeys.completed(groupId)[2]) as
    | CompletedPages
    | undefined;
  const last = completed?.pages.at(-1);
  const oldest = last?.todos.at(-1)?.completedAt;
  const reachesTodo =
    last &&
    (last.nextCursor === null ||
      // 完了にしたばかりなら、先頭に出る。
      todo.completedAt === null ||
      (oldest && oldest < todo.completedAt));
  return reachesTodo ? false : undefined;
}

/** 予定が変わったときに使う。Todoには、紐づく予定とその名前が付いている。 */
export function useReloadTodos(groupId: string) {
  const client = useQueryClient();
  return () => reloadTodos(client, groupId);
}
