import { describe, expect, test } from "vitest";
import { todayInJapan } from "./today";

describe("todayInJapan", () => {
  test.each([
    ["2026-12-31T14:59:59Z", "2026-12-31"],
    ["2026-12-31T15:00:00Z", "2027-01-01"],
  ])("日本時間の0時に日付が変わる（%s は %s）", (now, expected) => {
    expect(todayInJapan(new Date(now))).toBe(expected);
  });
});
