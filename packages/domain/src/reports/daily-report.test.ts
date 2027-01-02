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
});

test("締切が今日のTodoだけでも返す", () => {
  expect(report([todo])).toEqual({
    date: "2027-01-12",
    events: { items: [], omitted: 0 },
    todos: {
      items: [{ title: "振込", dueDate: "2027-01-12", memberName: "はなこ" }],
      omitted: 0,
    },
  });
});

test("Todoは、締切の3日前から当日まで載せる", () => {
  const dueOn = (dueDate: string) => report([{ ...todo, dueDate }]);
  expect(dueOn("2027-01-11")).toBeUndefined();
  expect(dueOn("2027-01-15")?.todos.items).toHaveLength(1);
  expect(dueOn("2027-01-16")).toBeUndefined();
});

test("予定は、今日のものだけを載せる", () => {
  const event = {
    title: "歯医者",
    startDate: "2027-01-13",
    endDate: "2027-01-13",
    startTime: null,
    recurrence: "none" as const,
    recurrenceUntil: null,
    memberId: null,
    category: null,
  };
  expect(
    dailyReport({
      today: "2027-01-12",
      members: [],
      events: [event],
      todos: [],
    }),
  ).toBeUndefined();
});

test("10件を超えた分は、件数だけを返す", () => {
  const { todos } = report(Array(13).fill(todo)) ?? {};
  expect(todos?.items).toHaveLength(10);
  expect(todos?.omitted).toBe(3);
});
