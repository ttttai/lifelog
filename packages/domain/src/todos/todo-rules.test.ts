import { expect, test } from "vitest";
import type { Recurrence } from "../events/event-rules";
import {
  checkTodo,
  dueDateFromEvent,
  isOverdue,
  type TodoDraft,
} from "./todo-rules";

const draft: TodoDraft = {
  title: "宿を予約する",
  dueDate: null,
  memberId: null,
  eventId: null,
  note: null,
};

test.each<[string, Partial<TodoDraft>, keyof TodoDraft, string]>([
  ["空白だけのタイトル", { title: "　" }, "title", "empty"],
  ["101文字のタイトル", { title: "あ".repeat(101) }, "title", "too_long"],
  ["存在しない締切日", { dueDate: "2027-02-29" }, "dueDate", "invalid_date"],
  ["範囲より前の締切日", { dueDate: "1999-12-31" }, "dueDate", "invalid_date"],
  ["範囲より後の締切日", { dueDate: "2100-01-01" }, "dueDate", "invalid_date"],
  ["空文字の締切日", { dueDate: "" }, "dueDate", "invalid_date"],
  ["2001文字のメモ", { note: "あ".repeat(2001) }, "note", "too_long"],
])("%sは断る", (_, change, path, reason) => {
  expect(checkTodo({ ...draft, ...change })).toEqual({
    ok: false,
    errors: [{ path, reason }],
  });
});

test("誤りは項目ごとに1つずつ、まとめて返す", () => {
  expect(
    checkTodo({
      ...draft,
      title: "",
      dueDate: "x",
      note: "あ".repeat(2001),
    }),
  ).toEqual({
    ok: false,
    errors: [
      { path: "title", reason: "empty" },
      { path: "dueDate", reason: "invalid_date" },
      { path: "note", reason: "too_long" },
    ],
  });
});

test("タイトルだけで作れる", () => {
  expect(checkTodo(draft)).toEqual({ ok: true, value: draft });
});

test("前後の空白を除き、空のメモはnullにする", () => {
  expect(checkTodo({ ...draft, title: "　予約 ", note: " 　" })).toEqual({
    ok: true,
    value: { ...draft, title: "予約" },
  });
});

test.each(["2000-01-01", "2099-12-31"])(
  "範囲の端の%sと、上限ちょうどの文字数は通る",
  (dueDate) => {
    // 絵文字は1文字と数える。
    const value = {
      ...draft,
      dueDate,
      title: "🎉".repeat(100),
      note: "🎉".repeat(2000),
    };

    expect(checkTodo(value)).toEqual({ ok: true, value });
  },
);

const today = "2027-01-10";

test("締切が今日より前で、未完了のTodoは期限切れ", () => {
  expect(isOverdue({ dueDate: "2027-01-09", completedAt: null }, today)).toBe(
    true,
  );
});

test("今日が締切のTodoと、完了したTodoは期限切れではない", () => {
  for (const todo of [
    { dueDate: today, completedAt: null },
    { dueDate: "2027-01-09", completedAt: "2027-01-10T00:00:00.000Z" },
    { dueDate: null, completedAt: null },
  ]) {
    expect(isOverdue(todo, today)).toBe(false);
  }
});

const on = (
  startDate: string,
  recurrence: Recurrence = "none",
  recurrenceUntil: string | null = null,
) => ({ startDate, endDate: startDate, recurrence, recurrenceUntil });

test.each([
  ["1回だけなら、過ぎていても開始日", on("2027-01-02"), "2027-01-02"],
  ["今日が回なら今日", on("2026-01-14", "monthly"), "2027-01-14"],
  ["次の回の開始日", on("2026-06-02", "weekly"), "2027-01-19"],
  ["始まる前なら最初の回", on("2027-03-01", "daily"), "2027-03-01"],
  [
    "もう回がなければ最初の開始日",
    on("2026-06-02", "weekly", "2027-01-13"),
    "2026-06-02",
  ],
  ["次のうるう日", on("2024-02-29", "yearly"), "2028-02-29"],
  [
    "続いている回ではなく、これから始まる回",
    { ...on("2027-01-10", "monthly"), endDate: "2027-01-16" },
    "2027-02-10",
  ],
])("予定から追加するTodoの締切日は、%s", (_, event, expected) => {
  expect(dueDateFromEvent(event, "2027-01-14")).toBe(expected);
});

test("次の回が表示できる範囲の外なら、最初の開始日を締切日にする", () => {
  const event = on("2026-06-02", "yearly");
  expect(dueDateFromEvent(event, "2099-12-31")).toBe("2026-06-02");
});
