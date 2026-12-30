import type { Todo } from "@lifelog/contract";
import { QueryClient } from "@tanstack/react-query";
import { expect, test } from "vitest";
import { sampleTodo } from "../../test-api";
import { reloadedCompletion, replaceTodo } from "./todo-cache";
import { todoKey, todoKeys } from "./todo-queries";

const DONE = "2027-01-14T03:00:00.000Z";
const open = sampleTodo({ id: "a", title: "書類", dueDate: "2027-01-07" });
const done = { ...open, completedAt: DONE };
const other = sampleTodo({ id: "b", title: "家賃", eventId: "e1" });
const old = sampleTodo({ id: "c", title: "大掃除", completedAt: DONE });

const due = todoKeys.dueBetween("g1", "2027-01-01", "2027-01-31");
const ofEvent = todoKeys.event("g1", "e1");

function cached(todo: Todo) {
  const client = new QueryClient();
  const isOpen = todo.completedAt === null;
  client.setQueryData(todoKeys.open("g1"), {
    todos: isOpen ? [todo, other] : [other],
  });
  client.setQueryData(todoKeys.completed("g1"), {
    pages: [
      { todos: [old], nextCursor: "x" },
      { todos: isOpen ? [] : [todo], nextCursor: null },
    ],
    pageParams: [undefined, "x"],
  });
  client.setQueryData(due, { todos: [todo] });
  client.setQueryData(ofEvent, { todos: [other] });
  client.setQueryData(todoKeys.open("g2"), { todos: [todo] });
  return client;
}

const pages = (client: QueryClient) =>
  client
    .getQueryData<{ pages: { todos: Todo[] }[] }>(todoKeys.completed("g1"))
    ?.pages.map(({ todos }) => todos);
const todos = (client: QueryClient, key: string[]) =>
  client.getQueryData<{ todos: Todo[] }>(key)?.todos;

test("完了にすると、読み込み済みのすべての一覧に反映する", async () => {
  const client = cached(open);
  await replaceTodo(client, "g1", "a", done);

  expect(todos(client, todoKeys.open("g1"))).toEqual([other]);
  expect(pages(client)).toEqual([[done, old], []]);
  expect(todos(client, due)).toEqual([done]);
  expect(todos(client, ofEvent)).toEqual([other]);
  expect(todos(client, todoKeys.open("g2"))).toEqual([open]);
});

test("未完了に戻すと、読み込み済みのすべての一覧に反映する", async () => {
  const client = cached(done);
  await replaceTodo(client, "g1", "a", open);

  expect(todos(client, todoKeys.open("g1"))).toEqual([other, open]);
  expect(pages(client)).toEqual([[old], []]);
  expect(todos(client, due)).toEqual([open]);
});

test("削除されたものは、すべての一覧から外す", async () => {
  const client = cached(done);
  await replaceTodo(client, "g1", "a", null);

  expect(todos(client, todoKeys.open("g1"))).toEqual([other]);
  expect(pages(client)).toEqual([[old], []]);
  expect(todos(client, due)).toEqual([]);
});

test("紐づける予定が変わると、予定ごとの一覧を移る", async () => {
  const client = cached(open);
  const linked = { ...open, eventId: "e1", eventTitle: "温泉旅行" };

  await replaceTodo(client, "g1", "a", linked);
  expect(todos(client, ofEvent)).toEqual([other, linked]);

  await replaceTodo(client, "g1", "a", { ...linked, title: "書類2" });
  expect(todos(client, ofEvent)?.map(({ title }) => title)).toEqual([
    "家賃",
    "書類2",
  ]);

  await replaceTodo(client, "g1", "a", { ...open, eventId: "e2" });
  expect(todos(client, ofEvent)).toEqual([other]);
});

test("締切が変わると、期間ごとの一覧を移る", async () => {
  const client = cached(open);
  const february = todoKeys.dueBetween("g1", "2027-01-31", "2027-03-13");
  client.setQueryData(february, { todos: [] });

  const moved = { ...open, dueDate: "2027-01-31" };
  await replaceTodo(client, "g1", "a", moved);
  // 期間は両端を含む。
  expect(todos(client, due)).toEqual([moved]);
  expect(todos(client, february)).toEqual([moved]);

  const later = { ...open, dueDate: "2027-03-13" };
  await replaceTodo(client, "g1", "a", later);
  expect(todos(client, due)).toEqual([]);
  expect(todos(client, february)).toEqual([later]);

  await replaceTodo(client, "g1", "a", { ...open, dueDate: null });
  expect(todos(client, february)).toEqual([]);
});

test("新しく作ったものは、当てはまる一覧にだけ足す", async () => {
  const client = cached(open);
  const added = sampleTodo({ id: "new", eventId: "e1" });
  await replaceTodo(client, "g1", "new", added);

  expect(todos(client, todoKeys.open("g1"))).toEqual([open, other, added]);
  expect(todos(client, ofEvent)).toEqual([other, added]);
  expect(pages(client)).toEqual([[old], []]);
});

test("読み込み済みの1件も、同じ内容になる", async () => {
  const client = cached(open);
  client.setQueryData(todoKey("g1", "a"), open);

  await replaceTodo(client, "g1", "a", done);
  expect(client.getQueryData(todoKey("g1", "a"))).toEqual(done);
  await replaceTodo(client, "g1", "a", null);
  expect(client.getQueryData(todoKey("g1", "a"))).toBeNull();
});

test("読み込んでいない一覧は作らない", async () => {
  const client = new QueryClient();
  await replaceTodo(client, "g1", "a", done);

  expect(client.getQueryCache().getAll()).toEqual([]);
});

test("保存する前に始まった読み込みの、古い答えで上書きしない", async () => {
  const client = new QueryClient();
  let answer: (data: { todos: Todo[] }) => void = () => {};
  client.setQueryData(todoKeys.open("g1"), { todos: [open] });
  const reading = client.fetchQuery({
    queryKey: todoKeys.open("g1"),
    queryFn: () =>
      new Promise<{ todos: Todo[] }>((resolve) => {
        answer = resolve;
      }),
  });

  await replaceTodo(client, "g1", "a", done);
  answer({ todos: [open] });
  await reading;

  expect(todos(client, todoKeys.open("g1"))).toEqual([]);
});

const completedOnly = (todos: Todo[], nextCursor: string | null) => {
  const client = new QueryClient();
  client.setQueryData(todoKeys.completed("g1"), {
    pages: [{ todos, nextCursor }],
    pageParams: [undefined],
  });
  return client;
};
const EARLIER = "2027-01-01T03:00:00.000Z";
const LATER = "2027-01-20T03:00:00.000Z";

test("一覧にあれば、その状態がわかる", () => {
  expect(reloadedCompletion(cached(open), "g1", open)).toBe(false);
  expect(reloadedCompletion(cached(done), "g1", open)).toBe(true);
});

test("未完了の一覧になければ、完了している", () => {
  const client = new QueryClient();
  client.setQueryData(todoKeys.open("g1"), { todos: [other] });
  expect(reloadedCompletion(client, "g1", open)).toBe(true);
});

test.each([
  ["続きがなければ、未完了", [old], null, EARLIER, false],
  ["続きにあるかもしれなければ、わからない", [old], "x", EARLIER, undefined],
  ["読んだ範囲に出るはずなら、未完了", [old], "x", LATER, false],
  ["完了にしたばかりなら先頭に出るはずなので、未完了", [old], "x", null, false],
])(
  "完了済みの一覧にないとき: %s",
  (_, todos, nextCursor, completedAt, expected) => {
    expect(
      reloadedCompletion(completedOnly(todos, nextCursor), "g1", {
        ...open,
        completedAt,
      }),
    ).toBe(expected);
  },
);

test("読み直す前の一覧からは、判断しない", async () => {
  const client = cached(open);
  await client.invalidateQueries();
  expect(reloadedCompletion(client, "g1", open)).toBeUndefined();
});

test("保存する前に始まった1件の読み込みで、古い内容に戻さない", async () => {
  const client = cached(open);
  let answer = (_: Todo) => {};
  const reading = client
    .fetchQuery({
      queryKey: todoKey("g1", "a"),
      queryFn: () =>
        new Promise<Todo>((resolve) => {
          answer = resolve;
        }),
    })
    .catch(() => {});
  // 前に読んだものがあり、読み直している。
  client.setQueryData(todoKey("g1", "a"), open);
  await replaceTodo(client, "g1", "a", done);
  answer(open);
  await reading;

  expect(client.getQueryData(todoKey("g1", "a"))).toEqual(done);
});
