import { expect, test } from "vitest";
import type { Recurrence } from "./event-rules";
import { nearestOccurrences } from "./nearest-occurrences";
import { occurrencesBetween } from "./occurrences";

const ALL = { from: "2000-01-01", to: "2099-12-31" };

const event = (
  recurrence: Recurrence,
  startDate: string,
  { endDate = startDate, until = null as string | null } = {},
) => ({ recurrence, startDate, endDate, recurrenceUntil: until });
const day = (date: string) => ({ startDate: date, endDate: date });

test("今日の回は、前回ではなく次回になる", () => {
  expect(
    nearestOccurrences(event("weekly", "2026-01-05"), {
      ...ALL,
      today: "2026-03-02",
    }),
  ).toEqual({ previous: day("2026-02-23"), next: day("2026-03-02") });
});

test("今日にかかっている回は、次回になる", () => {
  expect(
    nearestOccurrences(
      event("weekly", "2026-01-05", { endDate: "2026-01-07" }),
      { ...ALL, today: "2026-03-04" },
    ),
  ).toEqual({
    previous: { startDate: "2026-02-23", endDate: "2026-02-25" },
    next: { startDate: "2026-03-02", endDate: "2026-03-04" },
  });
});

test("まだ始まっていない予定に前回はなく、終わった予定に次回はない", () => {
  const today = "2026-06-10";
  expect(
    nearestOccurrences(event("monthly", "2030-01-15"), { ...ALL, today }),
  ).toEqual({ previous: undefined, next: day("2030-01-15") });
  expect(
    nearestOccurrences(event("daily", "2020-01-01", { until: "2021-03-04" }), {
      ...ALL,
      today,
    }),
  ).toEqual({ previous: day("2021-03-04"), next: undefined });
});

test("繰り返さない予定は、前回か次回のどちらかになる", () => {
  const today = "2026-06-10";
  expect(
    nearestOccurrences(event("none", "2020-05-01"), { ...ALL, today }),
  ).toEqual({ previous: day("2020-05-01"), next: undefined });
  expect(
    nearestOccurrences(event("none", "2028-05-01"), { ...ALL, today }),
  ).toEqual({ previous: undefined, next: day("2028-05-01") });
});

test("期間の中から、前回と次回を選ぶ", () => {
  const weekly = event("weekly", "2026-01-05");
  const today = "2026-06-10";
  expect(
    nearestOccurrences(weekly, {
      from: "2026-02-01",
      to: "2026-02-28",
      today,
    }),
  ).toEqual({ previous: day("2026-02-23"), next: undefined });
  expect(
    nearestOccurrences(weekly, {
      from: "2026-08-01",
      to: "2026-08-31",
      today,
    }),
  ).toEqual({ previous: undefined, next: day("2026-08-03") });
});

// 近くだけを計算しても、すべての回から選んだ結果と同じになる。
test.each([
  event("daily", "2024-01-30"),
  event("weekly", "2024-01-30", { endDate: "2024-02-02" }),
  event("monthly", "2024-01-31"),
  event("monthly", "2024-01-30", { until: "2027-01-30" }),
  event("yearly", "2024-02-29", { endDate: "2024-03-02" }),
  event("yearly", "2025-06-15"),
])("$recurrenceの$startDateからの予定で、すべての回と比べる", (repeating) => {
  for (const today of [
    "2024-02-01",
    "2025-02-28",
    "2025-03-01",
    "2026-06-15",
    "2027-12-31",
    "2028-03-02",
  ]) {
    for (const range of [ALL, { from: "2025-03-01", to: "2028-02-29" }]) {
      const all = occurrencesBetween(repeating, range.from, range.to);
      expect(nearestOccurrences(repeating, { ...range, today })).toEqual({
        previous: all.findLast(({ endDate }) => endDate < today),
        next: all.find(({ endDate }) => endDate >= today),
      });
    }
  }
});
