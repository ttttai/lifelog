import { expect, test } from "vitest";
import { sampleTodo } from "../../test-api";
import { dayTodos, todoItems } from "./todo-items";

const date = "2027-01-22";
const todo = (id: string, title: string, completedAt: string | null = null) =>
  sampleTodo({ id, title, completedAt, dueDate: date });

test("カレンダーのマスと1日の詳細で、同じ名前があっても同じ順に並べる", () => {
  const todos = [
    todo("d", "あいさつ", "2027-01-02T00:00:00.000Z"),
    todo("c", "買い物"),
    todo("b", "買い物"),
    todo("a", "ごみ出し"),
  ];
  const sheet = dayTodos(todos, date).map(({ id }) => `todo:${id}`);
  const cell = todoItems(todos)
    .sort((a, b) => (a.order < b.order ? -1 : a.order > b.order ? 1 : 0))
    .map(({ key }) => key);

  expect(sheet).toEqual(["todo:a", "todo:b", "todo:c", "todo:d"]);
  expect(cell).toEqual(sheet);
});
