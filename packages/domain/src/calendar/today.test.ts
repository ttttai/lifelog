import { describe, expect, test } from "vitest";
import { hourInJapan, msUntilNextDayInJapan, todayInJapan } from "./today";

describe("todayInJapan", () => {
  test.each([
    ["2026-12-31T14:59:59Z", "2026-12-31"],
    ["2026-12-31T15:00:00Z", "2027-01-01"],
  ])("日本時間の0時に日付が変わる（%s は %s）", (now, expected) => {
    expect(todayInJapan(new Date(now))).toBe(expected);
  });
});

describe("hourInJapan", () => {
  test.each([
    ["2026-12-31T14:59:59Z", 23],
    ["2026-12-31T15:00:00Z", 0],
    ["2027-01-14T03:00:00Z", 12],
  ])("日本時間の「時」を返す（%s は %i時）", (now, expected) => {
    expect(hourInJapan(new Date(now))).toBe(expected);
  });
});

describe("msUntilNextDayInJapan", () => {
  test.each([
    ["2026-12-31T14:59:59Z", 1000],
    ["2026-12-31T15:00:00Z", 24 * 60 * 60 * 1000],
  ])("日本時間の次の0時までの時間を返す（%s）", (now, expected) => {
    expect(msUntilNextDayInJapan(new Date(now))).toBe(expected);
  });
});
