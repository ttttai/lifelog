import { expect, test } from "vitest";
import { dateLabel, monthEndLabel } from "./date-label";

test("今年の日付は月と日、ほかの年は年も出す", () => {
  expect(dateLabel("2027-01-07", "2027-01-14")).toBe("1月7日");
  expect(dateLabel("2026-12-30", "2027-01-14")).toBe("2026年12月30日");
  expect(dateLabel("2028-01-01", "2027-12-31")).toBe("2028年1月1日");
});

test("1年以内の月末は月だけ、それより前は年も出す", () => {
  expect(monthEndLabel("2027-01", "2027-01")).toBe("1月末");
  expect(monthEndLabel("2026-02", "2027-01")).toBe("2月末");
  expect(monthEndLabel("2026-01", "2027-01")).toBe("2026年1月末");
});
