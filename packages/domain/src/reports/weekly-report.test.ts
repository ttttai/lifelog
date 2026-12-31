import { expect, test } from "vitest";
import type { AccountBookEntry } from "../account-book/fixed-costs";
import { reportWeeks, weeklyReport } from "./weekly-report";

const members = [
  { id: "m1", displayName: "たろう" },
  { id: "m2", displayName: "はなこ" },
];

const expense = (
  category: string,
  amount: number,
  date: string,
  [first, second] = [amount, 0],
): AccountBookEntry => ({
  source: { type: "transaction", id: `${category}-${date}` },
  kind: "expense",
  date,
  amount,
  memberId: null,
  category: { id: category, name: category, color: "red" },
  splitMethod: "custom",
  shares: [
    { memberId: "m1", amount: first },
    { memberId: "m2", amount: second },
  ],
  note: null,
});

// 2027-01-10は日曜。
const report = (input: Partial<Parameters<typeof weeklyReport>[0]> = {}) =>
  weeklyReport({
    today: "2027-01-10",
    entries: [],
    members,
    events: [],
    todos: [],
    ...input,
  });

test("週は月曜から日曜で、年や月をまたぐ", () => {
  expect(reportWeeks("2027-01-03")).toEqual({
    last: { from: "2026-12-21", to: "2026-12-27" },
    current: { from: "2026-12-28", to: "2027-01-03" },
    next: { from: "2027-01-04", to: "2027-01-10" },
  });
  expect(reportWeeks("2027-01-04").current.from).toBe("2027-01-04");
});

test("今週の支出だけを合計し、先週との差を出す", () => {
  const { expense: total, difference } = report({
    entries: [
      expense("食費", 9999, "2026-12-27"),
      expense("食費", 5000, "2026-12-28"),
      expense("食費", 1000, "2027-01-03"),
      expense("食費", 2000, "2027-01-04"),
      expense("食費", 300, "2027-01-10"),
      expense("食費", 9999, "2027-01-11"),
      { ...expense("給料", 200000, "2027-01-08"), kind: "income", shares: [] },
    ],
  });
  expect(total).toBe(2300);
  expect(difference).toBe(-3700);
});

test("多いカテゴリ3つとほかを足すと、合計になる", () => {
  const result = report({
    entries: [
      expense("日用品", 100, "2027-01-05"),
      expense("食費", 300, "2027-01-05"),
      expense("外食", 500, "2027-01-06"),
      expense("食費", 400, "2027-01-07"),
      expense("交通", 200, "2027-01-08"),
      expense("趣味", 50, "2027-01-08"),
    ],
  });
  expect(result.categories).toEqual([
    { name: "食費", amount: 700 },
    { name: "外食", amount: 500 },
    { name: "交通", amount: 200 },
  ]);
  expect(result.otherAmount).toBe(150);
  expect(result.expense).toBe(1550);
});

test("二人の負担額を、メンバーの順に出す", () => {
  const { members: shares } = report({
    entries: [
      expense("食費", 1000, "2027-01-05", [600, 400]),
      expense("外食", 500, "2027-01-06", [0, 500]),
    ],
  });
  expect(shares).toEqual([
    { displayName: "たろう", expense: 600 },
    { displayName: "はなこ", expense: 900 },
  ]);
});

test("来週の予定と、来週が締切の終わっていないTodoを出す", () => {
  const event = {
    title: "ジム",
    startDate: "2027-01-05",
    endDate: "2027-01-05",
    startTime: "18:30",
    memberId: "m1",
    category: { color: "blue" as const },
    recurrence: "weekly" as const,
    recurrenceUntil: null,
  };
  const todo = {
    title: "振込",
    dueDate: "2027-01-12",
    completedAt: null,
    memberId: null,
  };
  const { events, todos } = report({
    events: [
      event,
      {
        ...event,
        title: "旅行",
        startDate: "2027-01-12",
        endDate: "2027-01-14",
        startTime: null,
        memberId: null,
        category: null,
        recurrence: "none",
      },
    ],
    todos: [
      todo,
      { ...todo, title: "済み", completedAt: "2027-01-09T00:00:00.000Z" },
      { ...todo, title: "今週", dueDate: "2027-01-10" },
      { ...todo, title: "締切なし", dueDate: null },
    ],
  });
  expect(events).toEqual({
    items: [
      {
        title: "旅行",
        startDate: "2027-01-12",
        endDate: "2027-01-14",
        startTime: null,
        color: null,
        memberName: null,
      },
      {
        title: "ジム",
        startDate: "2027-01-12",
        endDate: "2027-01-12",
        startTime: "18:30",
        color: "blue",
        memberName: "たろう",
      },
    ],
    omitted: 0,
  });
  expect(todos.items).toEqual([
    { title: "振込", dueDate: "2027-01-12", memberName: null },
  ]);
});
