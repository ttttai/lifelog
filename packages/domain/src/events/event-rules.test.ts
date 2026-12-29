import { describe, expect, test } from "vitest";
import {
  checkEvent,
  type EventDraft,
  isEventRange,
  isLocalDate,
} from "./event-rules";

const draft: EventDraft = {
  title: "温泉旅行",
  memberId: null,
  startDate: "2027-01-01",
  endDate: "2027-01-01",
  startTime: null,
  endTime: null,
  location: null,
  note: null,
  recurrence: "none",
  recurrenceUntil: null,
};

const problems = (change: Partial<EventDraft>) => {
  const result = checkEvent({ ...draft, ...change });
  return result.ok ? [] : result.errors;
};

test.each<[string, Partial<EventDraft>, keyof EventDraft, string]>([
  [
    "終了日が開始日より前",
    { startDate: "2027-01-02", endDate: "2027-01-01" },
    "endDate",
    "before_start",
  ],
  [
    "終了時刻がない",
    { startTime: "10:00", endTime: null },
    "endTime",
    "missing",
  ],
  [
    "開始時刻がない",
    { startTime: null, endTime: "10:00" },
    "startTime",
    "missing",
  ],
  [
    "同じ日で終了時刻が開始時刻と同じ",
    { startTime: "10:00", endTime: "10:00" },
    "endTime",
    "not_after_start",
  ],
  [
    "ない時刻",
    { startTime: "24:00", endTime: "25:00" },
    "startTime",
    "invalid_time",
  ],
  ["空白だけの予定名", { title: "　" }, "title", "empty"],
  ["101文字の予定名", { title: "あ".repeat(101) }, "title", "too_long"],
  ["201文字の場所", { location: "あ".repeat(201) }, "location", "too_long"],
  ["2001文字のメモ", { note: "あ".repeat(2001) }, "note", "too_long"],
  [
    "繰り返しの終了日が開始日より前",
    { recurrence: "weekly", recurrenceUntil: "2026-12-31" },
    "recurrenceUntil",
    "before_start",
  ],
  [
    "存在しない繰り返しの終了日",
    { recurrence: "weekly", recurrenceUntil: "2027-04-31" },
    "recurrenceUntil",
    "invalid_date",
  ],
  [
    "存在しない日付",
    { startDate: "2027-02-29", endDate: "2027-03-01" },
    "startDate",
    "invalid_date",
  ],
  [
    "表示できる範囲より前の開始日",
    { startDate: "1999-12-31" },
    "startDate",
    "invalid_date",
  ],
  [
    "表示できる範囲より後の終了日",
    { startDate: "2099-12-31", endDate: "2100-01-01" },
    "endDate",
    "invalid_date",
  ],
  [
    "表示できる範囲より後の繰り返しの終了日",
    { recurrence: "weekly", recurrenceUntil: "2100-01-01" },
    "recurrenceUntil",
    "invalid_date",
  ],
  [
    "367日の予定",
    { startDate: "2027-01-01", endDate: "2028-01-02" },
    "endDate",
    "period_too_long",
  ],
])("%sは断る", (_, change, path, reason) => {
  expect(problems(change)).toContainEqual({ path, reason });
});

test("誤りは項目ごとに1つずつ、まとめて返す", () => {
  const errors = problems({
    title: "",
    startDate: "x",
    startTime: "10:00",
    location: "あ".repeat(201),
  });

  expect(errors.map((e) => e.path).sort()).toEqual([
    "endTime",
    "location",
    "startDate",
    "title",
  ]);
});

test("日をまたぐ予定は、終了時刻が開始時刻より前でもよい", () => {
  expect(
    problems({ endDate: "2027-01-02", startTime: "23:00", endTime: "01:00" }),
  ).toEqual([]);
});

test("366日の予定と、上限ちょうどの文字数は通る", () => {
  expect(
    problems({
      endDate: "2028-01-01",
      // 絵文字は1文字と数える。
      title: "🎉".repeat(100),
      location: "🎉".repeat(200),
      note: "🎉".repeat(2000),
    }),
  ).toEqual([]);
});

test.each([
  ["2000-01-01", "2000-01-01"],
  ["2099-12-31", "2099-12-31"],
])("表示できる範囲の端の%sは通る", (startDate, endDate) => {
  expect(
    problems({
      startDate,
      endDate,
      recurrence: "daily",
      recurrenceUntil: "2099-12-31",
    }),
  ).toEqual([]);
});

test("前後の空白を除き、空の場所とメモはnullにする", () => {
  expect(
    checkEvent({ ...draft, title: "　旅行 ", location: " 　", note: "" }),
  ).toEqual({
    ok: true,
    value: { ...draft, title: "旅行", location: null, note: null },
  });
});

test("繰り返さない予定の繰り返しの終了日は捨てる", () => {
  expect(checkEvent({ ...draft, recurrenceUntil: "1999-12-31" })).toEqual({
    ok: true,
    value: draft,
  });
});

describe("isLocalDate", () => {
  test.each(["2027-01-31", "2028-02-29"])("%sは日付", (value) => {
    expect(isLocalDate(value)).toBe(true);
  });

  test.each([
    "2027-02-29",
    "2027-04-31",
    "2027-13-01",
    "2027-1-1",
    "2027-01-01T00:00:00Z",
    "",
  ])("「%s」は日付ではない", (value) => {
    expect(isLocalDate(value)).toBe(false);
  });
});

describe("isEventRange", () => {
  test.each([
    ["2027-01-01", "2027-01-01"],
    ["2027-01-01", "2027-04-10"],
  ])("%sから%sまでは読める", (from, to) => {
    expect(isEventRange(from, to)).toBe(true);
  });

  test.each([
    ["2027-01-01", "2027-04-11"],
    ["2027-01-02", "2027-01-01"],
  ])("%sから%sまでは読めない", (from, to) => {
    expect(isEventRange(from, to)).toBe(false);
  });
});
