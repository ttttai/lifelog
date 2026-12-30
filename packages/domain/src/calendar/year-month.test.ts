import { describe, expect, test } from "vitest";
import {
  addMonths,
  dateInMonth,
  dayOfWeek,
  parseYearMonth,
  toYearMonth,
} from "./year-month";

describe("addMonths", () => {
  test.each([
    ["2026-12", 1, "2027-01"],
    ["2027-01", -1, "2026-12"],
    ["2026-05", 12, "2027-05"],
    ["2026-05", -12, "2025-05"],
    ["2026-05", 0, "2026-05"],
  ])("%s の %i か月後は %s になる", (month, count, expected) => {
    expect(addMonths(month, count)).toBe(expected);
  });
});

describe("toYearMonth", () => {
  test("日付の月を返す", () => {
    expect(toYearMonth("2026-12-29")).toBe("2026-12");
  });
});

describe("parseYearMonth", () => {
  test.each(["2000-01", "2026-12", "2099-12"])("%s は月として扱う", (value) => {
    expect(parseYearMonth(value)).toBe(value);
  });

  test.each([
    "2026-13",
    "2026-00",
    "26-01",
    "1999-12",
    "2100-01",
    "2026-1",
    "2026-01-01",
    " 2026-01",
    "2026-01\n",
    "",
  ])("%j は月として扱わない", (value) => {
    expect(parseYearMonth(value)).toBeUndefined();
  });
});

describe("dayOfWeek", () => {
  test.each([
    ["2026-12-27", 0],
    ["2026-12-29", 2],
    ["2027-01-02", 6],
    ["2028-02-29", 2],
  ])("%s の曜日は %i", (date, expected) => {
    expect(dayOfWeek(date)).toBe(expected);
  });
});

describe("dateInMonth", () => {
  test.each([
    ["2027-01", 31, "2027-01-31"],
    ["2027-02", 5, "2027-02-05"],
    ["2027-02", 31, "2027-02-28"],
    ["2028-02", 30, "2028-02-29"],
    ["2027-04", 31, "2027-04-30"],
  ])("%s の %i 日は %s になる", (month, day, expected) => {
    expect(dateInMonth(month, day)).toBe(expected);
  });
});
