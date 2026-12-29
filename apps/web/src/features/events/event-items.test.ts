import { expect, test } from "vitest";
import { categoryColors, noCategoryColors } from "../../lib/category-colors";
import { sampleEvent, sampleGroup } from "../../test-api";
import {
  countInMonth,
  dayEvents,
  eventItems,
  eventsInMonth,
} from "./event-items";

const { members } = sampleGroup;
const items = (
  events: Parameters<typeof eventItems>[0],
  member?: string,
  month = "2027-01",
) => eventItems(events, { month, member });
const count = (event: Parameters<typeof sampleEvent>[0], month = "2027-01") =>
  countInMonth(items([sampleEvent(event)], undefined, month), month);

test("予定を、カテゴリの色と名前の付いた項目にする。誰の予定でも色は変わらない", () => {
  expect(
    items([
      sampleEvent({ title: "打合せ", memberId: "m1" }),
      sampleEvent({
        title: "ヨガ",
        memberId: "m2",
        category: { name: "習い事", color: "violet" },
      }),
      sampleEvent({
        title: "旅行",
        endDate: "2027-01-14",
        category: { name: "遠出", color: "sky" },
      }),
    ]).map(({ label, barClass, startDate, endDate }) => [
      label,
      barClass,
      startDate,
      endDate,
    ]),
  ).toEqual([
    ["打合せ", noCategoryColors.bar, "2027-01-12", "2027-01-12"],
    ["ヨガ", categoryColors.violet.bar, "2027-01-12", "2027-01-12"],
    ["旅行", categoryColors.sky.bar, "2027-01-12", "2027-01-14"],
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

const onDay = (
  date: string,
  events: Parameters<typeof dayEvents>[0],
  member?: string,
) => dayEvents(events, { date, members, member });

test("1日の予定は、終日が先、次に開始時刻、最後に予定名の順に並べる", () => {
  const events = [
    sampleEvent({ title: "夜", startTime: "19:00", endTime: "20:00" }),
    sampleEvent({ title: "朝b", startTime: "09:00", endTime: "10:00" }),
    sampleEvent({ title: "朝a", startTime: "09:00", endTime: "11:00" }),
    sampleEvent({ title: "終日" }),
    // 表では先に並ぶが、詳細では終日どうしを予定名で並べる。
    sampleEvent({ title: "連休", startDate: "2027-01-10" }),
    sampleEvent({ title: "別の日", startDate: "2027-01-13" }),
  ].map((event) =>
    event.title === "連休" ? { ...event, endDate: "2027-01-14" } : event,
  );

  expect(onDay("2027-01-12", events).map(({ title }) => title)).toEqual([
    "終日",
    "連休",
    "朝a",
    "朝b",
    "夜",
  ]);
});

test("1日の予定に、カテゴリの色と、期間、担当者、カテゴリの文字を付ける", () => {
  expect(
    onDay("2027-01-12", [
      sampleEvent({ title: "1", memberId: "m1" }),
      sampleEvent({
        title: "2",
        memberId: "m2",
        category: { name: "通院", color: "green" },
      }),
      sampleEvent({
        title: "3",
        endDate: "2027-01-14",
        category: { name: "旅行", color: "sky" },
      }),
      // 参加したばかりで、まだ読み直していない相手。
      sampleEvent({ title: "4", memberId: "m3" }),
    ]).map(({ colorClass, details }) => [colorClass, details]),
  ).toEqual([
    [noCategoryColors.dot, "終日・たろう"],
    [categoryColors.green.dot, "終日・はなこ・通院"],
    [categoryColors.sky.dot, "12日〜14日・全員・旅行"],
    [noCategoryColors.dot, "終日"],
  ]);
});

test("1日の予定も、選んだメンバーと全員だけにする", () => {
  const events = [
    sampleEvent({ title: "1", memberId: "m1" }),
    sampleEvent({ title: "2", memberId: "m2" }),
    sampleEvent({ title: "3" }),
  ];

  expect(onDay("2027-01-12", events, "m1").map(({ title }) => title)).toEqual([
    "1",
    "3",
  ]);
});

test("複数日の繰り返しは、途中の日にも、その回の期間で出す", () => {
  const events = [
    sampleEvent({
      startDate: "2026-10-30",
      endDate: "2026-11-02",
      recurrence: "monthly",
    }),
  ];

  expect(onDay("2027-01-01", events).map(({ details }) => details)).toEqual([
    "2026年12月30日〜2027年1月2日・全員",
  ]);
  expect(onDay("2027-01-03", events)).toEqual([]);
});

const inMonth = (
  events: Parameters<typeof eventsInMonth>[0],
  month = "2027-01",
) =>
  eventsInMonth(events, { month, members, today: "2027-01-14" }).map(
    ({ title, details }) => `${title} ${details}`,
  );

test("その月の予定を日付の順に並べ、繰り返しはその月の最初の回だけにする", () => {
  const events = [
    sampleEvent({
      title: "ヨガ",
      memberId: "m2",
      startDate: "2026-06-02",
      startTime: "19:30",
      endTime: "20:30",
      recurrence: "weekly",
      category: { name: "習い事", color: "violet" },
    }),
    sampleEvent({
      title: "年越し",
      startDate: "2026-12-31",
      endDate: "2027-01-01",
    }),
    sampleEvent({ title: "旅行", startDate: "2027-01-05" }),
    sampleEvent({ title: "来月", startDate: "2027-02-01" }),
  ];

  expect(inMonth(events)).toEqual([
    "年越し 2026年12月31日(木)〜2027年1月1日(金)・終日・全員",
    "旅行 1月5日(火)・終日・全員",
    "ヨガ 1月5日(火) 19:30〜20:30・はなこ・習い事・毎週",
  ]);
});

test("表示できる最後の月も、月末の予定まで並べる", () => {
  expect(
    inMonth(
      [sampleEvent({ title: "大みそか", startDate: "2099-12-31" })],
      "2099-12",
    ),
  ).toEqual(["大みそか 2099年12月31日(木)・終日・全員"]);
});
