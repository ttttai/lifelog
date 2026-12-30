import { expect, test } from "vitest";
import { fullPeriodLabel, periodLabel } from "./period-label";

const label = (
  startDate: string,
  endDate: string,
  startTime: string | null = null,
  endTime: string | null = null,
) => periodLabel({ startDate, endDate, startTime, endTime });

test("1日の予定は、終日か時刻にする", () => {
  expect(label("2027-01-22", "2027-01-22")).toBe("終日");
  expect(label("2027-01-22", "2027-01-22", "09:00", "10:30")).toBe(
    "09:00〜10:30",
  );
});

test.each([
  ["同じ月", "2027-01-22", "2027-01-23", "22日〜23日"],
  ["月をまたぐ", "2027-01-30", "2027-02-02", "1月30日〜2月2日"],
  ["年をまたぐ", "2026-12-31", "2027-01-02", "2026年12月31日〜2027年1月2日"],
  ["翌年の同じ月", "2027-01-22", "2028-01-22", "2027年1月22日〜2028年1月22日"],
])("複数日の予定は、%s期間がわかるようにする", (_, start, end, expected) => {
  expect(label(start, end)).toBe(expected);
});

test("時刻のある複数日の予定は、時刻も出す", () => {
  expect(label("2027-01-22", "2027-01-23", "18:00", "09:00")).toBe(
    "22日 18:00〜23日 09:00",
  );
  expect(label("2027-01-31", "2027-02-01", "18:00", "09:00")).toBe(
    "1月31日 18:00〜2月1日 09:00",
  );
});

test.each([
  ["2027-01-22", "2027-01-22", null, null, "1月22日(金)・終日"],
  ["2027-01-22", "2027-01-22", "12:00", "14:00", "1月22日(金) 12:00〜14:00"],
  ["2027-01-22", "2027-01-23", null, null, "1月22日(金)〜23日(土)・終日"],
  ["2027-01-30", "2027-02-01", null, null, "1月30日(土)〜2月1日(月)・終日"],
  [
    "2027-01-22",
    "2027-01-23",
    "23:00",
    "06:30",
    "1月22日(金) 23:00〜23日(土) 06:30",
  ],
  ["2026-06-02", "2026-06-02", null, null, "2026年6月2日(火)・終日"],
  [
    "2026-12-31",
    "2027-01-01",
    null,
    null,
    "2026年12月31日(木)〜2027年1月1日(金)・終日",
  ],
])(
  "予定の画面の期間: %s〜%s %s",
  (startDate, endDate, startTime, endTime, expected) => {
    expect(
      fullPeriodLabel({ startDate, endDate, startTime, endTime }, "2027-01-14"),
    ).toBe(expected);
  },
);
