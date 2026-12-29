import { describe, expect, test } from "vitest";
import { monthGrid } from "./month-grid";

describe("monthGrid", () => {
  test.each([
    ["2027-01", "2026-12-27", "2027-02-06"],
    ["2026-12", "2026-11-29", "2027-01-09"],
    ["2026-02", "2026-02-01", "2026-03-14"],
  ])("%s は日曜始まりの42日になる", (month, first, last) => {
    const days = monthGrid(month);
    expect(days).toHaveLength(42);
    expect(days[0]).toBe(first);
    expect(days[41]).toBe(last);
    expect(new Set(days).size).toBe(42);
  });

  test("日付は1日ずつ順に並ぶ（うるう日と年またぎを含む）", () => {
    expect(monthGrid("2028-02").slice(29, 32)).toEqual([
      "2028-02-28",
      "2028-02-29",
      "2028-03-01",
    ]);
    expect(monthGrid("2026-12").slice(31, 35)).toEqual([
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
  });

  test("西暦100年未満の月を1900年代と取り違えない", () => {
    expect(monthGrid("0050-01")).toContain("0050-01-01");
  });

  test.each([
    "2027-13",
    "2027-00",
    "2027-1",
    "27-01",
    "2027/01",
    "2027-01-01",
    "",
    " 2027-01",
    "2027-01\n",
  ])("月の形式が違えば（%j）RangeErrorを投げる", (month) => {
    expect(() => monthGrid(month)).toThrow(RangeError);
  });
});
