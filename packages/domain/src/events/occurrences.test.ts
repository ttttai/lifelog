import { describe, expect, test } from "vitest";
import type { LocalDate } from "../calendar/month-grid";
import { RECURRENCES } from "./event-rules";
import { type Occurrence, occurrencesBetween } from "./occurrences";

type Recurring = Parameters<typeof occurrencesBetween>[0];

const event = (change: Partial<Recurring>): Recurring => ({
  startDate: "2027-01-01",
  endDate: "2027-01-01",
  recurrence: "none",
  recurrenceUntil: null,
  ...change,
});

const starts = (occurrences: Occurrence[]) =>
  occurrences.map((o) => o.startDate);

test.each<[LocalDate, LocalDate, number]>([
  ["2027-01-01", "2027-01-09", 0],
  ["2027-01-01", "2027-01-10", 1],
  ["2027-01-12", "2027-01-31", 1],
  ["2027-01-13", "2027-01-31", 0],
])(
  "繰り返さない予定は、重なるときだけ1回返す（%sから%s）",
  (from, to, count) => {
    const single = event({ startDate: "2027-01-10", endDate: "2027-01-12" });

    expect(occurrencesBetween(single, from, to)).toEqual(
      Array(count).fill({ startDate: "2027-01-10", endDate: "2027-01-12" }),
    );
  },
);

test("毎月31日は、30日までの月と2月には出ない", () => {
  const monthly = event({
    startDate: "2027-01-31",
    endDate: "2027-01-31",
    recurrence: "monthly",
  });

  expect(
    starts(occurrencesBetween(monthly, "2027-01-01", "2027-12-31")),
  ).toEqual([
    "2027-01-31",
    "2027-03-31",
    "2027-05-31",
    "2027-07-31",
    "2027-08-31",
    "2027-10-31",
    "2027-12-31",
  ]);
});

test("毎年2月29日は、うるう年だけに出る", () => {
  const yearly = event({
    startDate: "2028-02-29",
    endDate: "2028-02-29",
    recurrence: "yearly",
  });

  expect(
    starts(occurrencesBetween(yearly, "2028-01-01", "2032-12-31")),
  ).toEqual(["2028-02-29", "2032-02-29"]);
});

test("繰り返しの終了日は、その日を含む", () => {
  const weekly = event({
    endDate: "2027-01-03",
    recurrence: "weekly",
    recurrenceUntil: "2027-01-15",
  });

  // 終了日が区切るのは回の開始日で、最後の回は終了日を越えて続く。
  expect(occurrencesBetween(weekly, "2027-01-01", "2027-01-31")).toEqual([
    { startDate: "2027-01-01", endDate: "2027-01-03" },
    { startDate: "2027-01-08", endDate: "2027-01-10" },
    { startDate: "2027-01-15", endDate: "2027-01-17" },
  ]);
});

test("3日間の予定が毎週あるとき、前の月から続く回も返す", () => {
  const weekly = event({
    startDate: "2027-01-30",
    endDate: "2027-02-01",
    recurrence: "weekly",
  });

  expect(occurrencesBetween(weekly, "2027-02-01", "2027-02-07")).toEqual([
    { startDate: "2027-01-30", endDate: "2027-02-01" },
    { startDate: "2027-02-06", endDate: "2027-02-08" },
  ]);
});

test("長さが間隔より長い毎日の予定も、重なる回をすべて返す", () => {
  const daily = event({ endDate: "2027-01-03", recurrence: "daily" });

  expect(starts(occurrencesBetween(daily, "2027-01-10", "2027-01-11"))).toEqual(
    ["2027-01-08", "2027-01-09", "2027-01-10", "2027-01-11"],
  );
});

test.each(RECURRENCES)("開始日より前の回は返さない（%s）", (recurrence) => {
  const later = event({
    startDate: "2027-03-15",
    endDate: "2027-03-15",
    recurrence,
  });

  expect(occurrencesBetween(later, "2027-01-01", "2027-03-14")).toEqual([]);
  expect(starts(occurrencesBetween(later, "2027-01-01", "2027-03-15"))).toEqual(
    ["2027-03-15"],
  );
});

// 開始日から1日ずつ数えると数百万回になり、数秒かかる。上限は遅い端末でも超えない長さにする。
test("ずっと前に始まった毎日の予定でも、期間の近くから数え始める", () => {
  const daily = event({
    startDate: "0001-01-01",
    endDate: "0001-01-01",
    recurrence: "daily",
  });
  const startedAt = Date.now();

  expect(occurrencesBetween(daily, "9999-01-01", "9999-01-31")).toHaveLength(
    31,
  );
  expect(Date.now() - startedAt).toBeLessThan(1000);
});

// 月の長さの違いが積み重なっても、読み飛ばす回を間違えない。
test("ずっと前に始まった毎月と毎年の予定も、前から続く回を含めて返す", () => {
  const started = { startDate: "0001-01-31", endDate: "0001-02-02" };

  expect(
    starts(
      occurrencesBetween(
        event({ ...started, recurrence: "monthly" }),
        "9999-02-02",
        "9999-05-31",
      ),
    ),
  ).toEqual(["9999-01-31", "9999-03-31", "9999-05-31"]);
  expect(
    starts(
      occurrencesBetween(
        event({ ...started, recurrence: "yearly" }),
        "9999-02-02",
        "9999-05-31",
      ),
    ),
  ).toEqual(["9999-01-31"]);
});

test.each(RECURRENCES.filter((r) => r !== "none"))(
  "9999年12月31日で終わり、それより後の日付を作らない（%s）",
  (recurrence) => {
    const last = event({
      startDate: "9999-12-31",
      endDate: "9999-12-31",
      recurrence,
    });

    expect(occurrencesBetween(last, "9999-12-01", "9999-12-31")).toEqual([
      { startDate: "9999-12-31", endDate: "9999-12-31" },
    ]);
  },
);

test("9999年を越えて続く回の終了日は、9999年12月31日にする", () => {
  const daily = event({
    startDate: "9999-12-30",
    endDate: "9999-12-31",
    recurrence: "daily",
  });

  expect(occurrencesBetween(daily, "9999-12-31", "9999-12-31")).toEqual([
    { startDate: "9999-12-30", endDate: "9999-12-31" },
    { startDate: "9999-12-31", endDate: "9999-12-31" },
  ]);
});

describe("1日ずつ数える方法と同じ結果になる", () => {
  const DAY_MS = 24 * 60 * 60 * 1000;
  const toDate = (time: number) => new Date(time).toISOString().slice(0, 10);

  // 速さを考えずに、開始日から1日ずつ進めて回の開始日を拾う。
  function walk(e: Recurring, from: LocalDate, to: LocalDate): Occurrence[] {
    const start = Date.parse(e.startDate);
    const length = Date.parse(e.endDate) - start;
    const found: Occurrence[] = [];
    for (let time = start; time <= Date.parse(to); time += DAY_MS) {
      const day = toDate(time);
      const days = (time - start) / DAY_MS;
      const isStart = {
        none: days === 0,
        daily: true,
        weekly: days % 7 === 0,
        monthly: day.slice(8) === e.startDate.slice(8),
        yearly: day.slice(5) === e.startDate.slice(5),
      }[e.recurrence];
      const until = e.recurrence === "none" ? null : e.recurrenceUntil;
      if (!isStart || (until !== null && day > until)) continue;
      const endDate = toDate(time + length);
      if (endDate >= from) found.push({ startDate: day, endDate });
    }
    return found;
  }

  // 失敗を再現できるように、種を固定した乱数を使う（mulberry32）。
  let seed = 20261229;
  const random = (max: number) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * max);
  };
  const shift = (date: LocalDate, days: number) =>
    toDate(Date.parse(date) + days * DAY_MS);

  test("作った予定のすべてで一致する", () => {
    for (let i = 0; i < 1000; i++) {
      // 月末とうるう日で始まる予定も混ざるように、2月末と月末の近くを多めに作る。
      const startDate =
        random(3) === 0
          ? shift(random(2) === 0 ? "2028-02-29" : "2027-01-31", -random(3))
          : shift("2023-01-01", random(2500));
      const e: Recurring = {
        startDate,
        endDate: shift(startDate, random(4) === 0 ? random(366) : random(10)),
        recurrence: RECURRENCES[random(RECURRENCES.length)] ?? "none",
        recurrenceUntil:
          random(2) === 0 ? shift(startDate, random(2000)) : null,
      };
      const from = shift(startDate, random(2500) - 200);
      const to = shift(from, random(100));

      expect(
        occurrencesBetween(e, from, to),
        JSON.stringify({ e, from, to }),
      ).toEqual(walk(e, from, to));
    }
  });
});
