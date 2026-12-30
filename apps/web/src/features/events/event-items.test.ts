import { expect, test } from "vitest";
import { sampleEvent, sampleGroup } from "../../test-api";
import { countInMonth, eventItems } from "./event-items";

const { members } = sampleGroup;
const items = (
  events: Parameters<typeof eventItems>[0],
  member?: string,
  month = "2027-01",
) => eventItems(events, { month, members, member });
const count = (event: Parameters<typeof sampleEvent>[0], month = "2027-01") =>
  countInMonth(items([sampleEvent(event)], undefined, month), month);

test("予定を、担当の色と名前の付いた項目にする", () => {
  expect(
    items([
      sampleEvent({ title: "打合せ", memberId: "m1" }),
      sampleEvent({ title: "ヨガ", memberId: "m2" }),
      sampleEvent({ title: "旅行", endDate: "2027-01-14" }),
    ]).map(({ label, tone, startDate, endDate }) => [
      label,
      tone,
      startDate,
      endDate,
    ]),
  ).toEqual([
    ["打合せ", "first", "2027-01-12", "2027-01-12"],
    ["ヨガ", "second", "2027-01-12", "2027-01-12"],
    ["旅行", "everyone", "2027-01-12", "2027-01-14"],
  ]);
});

test("メンバーを選ぶと、その人と全員の予定だけにする", () => {
  const events = [
    sampleEvent({ title: "打合せ", memberId: "m1" }),
    sampleEvent({ title: "ヨガ", memberId: "m2" }),
    sampleEvent({ title: "旅行" }),
  ];

  expect(items(events, "m2").map(({ label }) => label)).toEqual([
    "ヨガ",
    "旅行",
  ]);
});

test("終日が先、次に開始時刻、最後に予定名の順にする", () => {
  const sorted = items([
    sampleEvent({ title: "夜", startTime: "19:00", endTime: "20:00" }),
    sampleEvent({ title: "朝b", startTime: "09:00", endTime: "10:00" }),
    sampleEvent({ title: "朝a", startTime: "09:00", endTime: "11:00" }),
    sampleEvent({ title: "終日" }),
  ]).sort((a, b) => (a.order < b.order ? -1 : 1));

  expect(sorted.map(({ label }) => label)).toEqual([
    "終日",
    "朝a",
    "朝b",
    "夜",
  ]);
});

test("繰り返しは、表に出る42日の中の回を1件ずつにする", () => {
  // 2027年1月の表は、2026-12-27から2027-02-06まで。
  const weekly = items([
    sampleEvent({ startDate: "2020-01-07", recurrence: "weekly" }),
  ]);

  expect(weekly.map(({ startDate }) => startDate)).toEqual([
    "2026-12-29",
    "2027-01-05",
    "2027-01-12",
    "2027-01-19",
    "2027-01-26",
    "2027-02-02",
  ]);
  expect(new Set(weekly.map(({ key }) => key)).size).toBe(6);
});

test("前の月に始まり、表示中の月に入り込む予定と繰り返しは、途切れずに出る", () => {
  expect(
    items([
      sampleEvent({ startDate: "2026-11-20", endDate: "2027-01-02" }),
      // 毎月30日から4日間。12月の回が1月にかかる。
      sampleEvent({
        startDate: "2026-10-30",
        endDate: "2026-11-02",
        recurrence: "monthly",
      }),
    ]).map(({ startDate, endDate }) => [startDate, endDate]),
  ).toEqual([
    ["2026-11-20", "2027-01-02"],
    ["2026-12-30", "2027-01-02"],
    ["2027-01-30", "2027-02-02"],
  ]);
});

test("件数は、表示中の月に1日でも重なる回を数える", () => {
  expect(count({ endDate: "2027-01-14" })).toBe(1);
  expect(count({ startDate: "2026-12-30", endDate: "2027-01-01" })).toBe(1);
  expect(count({ startDate: "2027-01-31", endDate: "2027-02-03" })).toBe(1);
  expect(count({ startDate: "2026-12-01", endDate: "2027-03-01" })).toBe(1);
  // 火曜は、1月の中に4回ある。
  expect(count({ startDate: "2020-01-07", recurrence: "weekly" })).toBe(4);
});

test("前後の月の日付だけに出る予定は、数えない", () => {
  expect(count({ startDate: "2026-12-31" })).toBe(0);
  expect(count({ startDate: "2027-02-01" })).toBe(0);
});

test("表が2000年より前や2099年より後にかかる月でも、予定を出す", () => {
  expect(
    items([sampleEvent({ startDate: "1999-12-31" })], undefined, "2000-01"),
  ).toHaveLength(1);
  expect(
    items([sampleEvent({ startDate: "2100-01-01" })], undefined, "2099-12"),
  ).toHaveLength(1);
});
