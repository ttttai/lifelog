import { describe, expect, test } from "vitest";
import { isCalendarRange, isLocalDate } from "./local-date";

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

describe("isCalendarRange", () => {
  test.each([
    ["2027-01-01", "2027-01-01"],
    ["2027-01-01", "2027-04-10"],
  ])("%sから%sまでは読める", (from, to) => {
    expect(isCalendarRange(from, to)).toBe(true);
  });

  test.each([
    ["2027-01-01", "2027-04-11"],
    ["2027-01-02", "2027-01-01"],
  ])("%sから%sまでは読めない", (from, to) => {
    expect(isCalendarRange(from, to)).toBe(false);
  });
});
