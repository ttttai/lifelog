import { describe, expect, test } from "vitest";
import { holidayName } from "./holidays";
import { CABINET_OFFICE_HOLIDAYS } from "./holidays.fixture";

function datesBetween(first: string, last: string): string[] {
  const dates: string[] = [];
  const end = Date.parse(last);
  for (let time = Date.parse(first); time <= end; time += 24 * 60 * 60 * 1000) {
    dates.push(new Date(time).toISOString().slice(0, 10));
  }
  return dates;
}

describe("holidayName", () => {
  test("2022年以降の祝日が内閣府の一覧とすべて一致する", () => {
    const lastYear = CABINET_OFFICE_HOLIDAYS.at(-1)?.[0].slice(0, 4);
    const calculated = datesBetween("2022-01-01", `${lastYear}-12-31`).flatMap(
      (date) => {
        const name = holidayName(date);
        return name === undefined ? [] : [[date, name]];
      },
    );

    expect(calculated).toEqual(CABINET_OFFICE_HOLIDAYS);
  });

  test.each(["2024-02-12", "2026-05-06"])(
    "祝日が日曜なら振替休日になる（%s）",
    (date) => {
      expect(holidayName(date)).toBe("休日");
    },
  );

  test.each(["2026-09-22", "2032-09-21"])(
    "祝日に挟まれた日は国民の休日になる（%s）",
    (date) => {
      expect(holidayName(date)).toBe("休日");
    },
  );

  test("祝日でない日には名前がない", () => {
    expect(holidayName("2026-12-29")).toBeUndefined();
  });
});
