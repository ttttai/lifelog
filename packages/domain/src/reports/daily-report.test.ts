import { expect, test } from "vitest";
import { dailyReport } from "./daily-report";

const todo = {
  title: "振込",
  dueDate: "2027-01-12",
  completedAt: null,
  memberId: "m2",
};
const report = (todos: (typeof todo)[]) =>
  dailyReport({
    today: "2027-01-12",
    members: [{ id: "m2", displayName: "はなこ" }],
    events: [],
    todos,
  });

test("予定も締切のTodoもない日は、何も返さない", () => {
  expect(report([])).toBeUndefined();
  expect(report([{ ...todo, dueDate: "2027-01-13" }])).toBeUndefined();
});

test("今日が締切のTodoだけでも返す", () => {
  expect(report([todo])).toEqual({
    date: "2027-01-12",
    events: { items: [], omitted: 0 },
    todos: {
      items: [{ title: "振込", dueDate: "2027-01-12", memberName: "はなこ" }],
      omitted: 0,
    },
  });
});

test("10件を超えた分は、件数だけを返す", () => {
  const { todos } = report(Array(13).fill(todo)) ?? {};
  expect(todos?.items).toHaveLength(10);
  expect(todos?.omitted).toBe(3);
});
