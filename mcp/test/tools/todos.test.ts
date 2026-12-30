import { expect, test } from "vitest";
import { connect, fakeLifelog, ME, type Sent } from "../fake-api";

const todo = {
  id: "todo-1",
  version: 2,
  title: "牛乳を買う",
  dueDate: "2027-01-10",
  memberId: ME,
  eventId: null,
  note: null,
  completedAt: null,
  eventTitle: null,
};
const done = { ...todo, completedAt: "2027-01-09T00:00:00.000Z" };

test("タイトルだけでも追加できる", async () => {
  const fake = fakeLifelog({
    "POST todos": ({ body }: Sent) => body as object,
  });
  const { call } = await connect(fake);
  await call("add_todos", { todos: [{ title: "牛乳を買う" }] });
  expect(fake.writes()[0]?.body).toEqual({
    id: expect.any(String),
    title: "牛乳を買う",
    dueDate: null,
    memberId: null,
    eventId: null,
    note: null,
  });
});

test("完了だけなら、内容は送らない", async () => {
  const fake = fakeLifelog({ "PUT todos/todo-1/completion": done });
  const { call } = await connect(fake);
  const { data } = await call("update_todo", { id: "todo-1", completed: true });
  expect(fake.sent.slice(1)).toEqual([
    {
      method: "PUT",
      path: "todos/todo-1/completion",
      body: { completed: true },
    },
  ]);
  expect(data).toEqual(done);
});

test("内容と完了を変えるときは、内容を先に送る", async () => {
  const fake = fakeLifelog({
    "GET todos/todo-1": todo,
    "PUT todos/todo-1": todo,
    "PUT todos/todo-1/completion": done,
  });
  const { call } = await connect(fake);
  await call("update_todo", { id: "todo-1", dueDate: null, completed: true });
  expect(fake.writes()).toMatchObject([
    {
      path: "todos/todo-1",
      body: { dueDate: null, title: "牛乳を買う", version: 2 },
    },
    { path: "todos/todo-1/completion", body: { completed: true } },
  ]);
});

test("削除は、内容を見せてから行う", async () => {
  const fake = fakeLifelog({
    "GET todos/todo-1": todo,
    "DELETE todos/todo-1": () => new Response(null, { status: 204 }),
  });
  const { call } = await connect(fake);
  const first = await call("delete_todos", { ids: ["todo-1"] });
  expect(first.text).toContain("牛乳を買う");
  expect(fake.writes()).toEqual([]);
  await call("delete_todos", { ids: ["todo-1"], confirmed: true });
  expect(fake.writes()).toHaveLength(1);
});
