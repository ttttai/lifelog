import { expect, test } from "vitest";
import type { CalendarItem } from "./calendar-item";
import { layoutWeek } from "./week-lanes";

// 2027-01-10（日）から16（土）の週。
const WEEK = "2027-01-10";
const day = (date: number) => `2027-01-${String(date).padStart(2, "0")}`;
const item = (
  key: string,
  start: number,
  end = start,
  order = key,
): CalendarItem => ({
  key,
  startDate: day(start),
  endDate: day(end),
  label: key,
  barClass: "",
  order,
});
const NONE = [0, 0, 0, 0, 0, 0, 0];

// 「名前: 段、列、日数」の形にして比べる。
const place = (items: CalendarItem[], maxLanes = 4, week = WEEK) => {
  const { bars, hidden } = layoutWeek(items, week, maxLanes);
  return {
    bars: Object.fromEntries(
      bars.map(({ item, lane, startColumn, span }) => [
        item.key,
        [lane, startColumn, span],
      ]),
    ),
    hidden,
  };
};

test("週をまたぐ予定は、両方の週に続きの印が付く", () => {
  const trip = item("旅行", 15, 18);

  expect(layoutWeek([trip], WEEK, 4).bars).toEqual([
    {
      item: trip,
      lane: 0,
      startColumn: 5,
      span: 2,
      continuesBefore: false,
      continuesAfter: true,
    },
  ]);
  expect(layoutWeek([trip], day(17), 4).bars).toEqual([
    {
      item: trip,
      lane: 0,
      startColumn: 0,
      span: 2,
      continuesBefore: true,
      continuesAfter: false,
    },
  ]);
});

test("前の週から次の週まで続く予定は、週の全部の日に出る", () => {
  expect(layoutWeek([item("帰省", 1, 31)], WEEK, 4).bars).toMatchObject([
    { startColumn: 0, span: 7, continuesBefore: true, continuesAfter: true },
  ]);
});

test("週にかからない予定は出さない", () => {
  expect(place([item("前", 9), item("後", 17)])).toEqual({
    bars: {},
    hidden: NONE,
  });
});

test("複数日の予定の下に、1日の予定が重ならずに入る", () => {
  expect(
    place([item("歯医者", 12), item("旅行", 11, 13), item("飲み会", 14)]),
  ).toEqual({
    bars: { 旅行: [0, 1, 3], 歯医者: [1, 2, 1], 飲み会: [0, 4, 1] },
    hidden: NONE,
  });
});

test("開始日が早い順、長い順、orderの順に上から並ぶ", () => {
  expect(
    place([
      item("昼", 12, 12, "2"),
      item("朝", 12, 12, "1"),
      item("出張", 12, 13, "3"),
      item("前の週から", 8, 12, "4"),
    ]).bars,
  ).toEqual({
    前の週から: [0, 0, 3],
    出張: [1, 2, 2],
    朝: [2, 2, 1],
    昼: [3, 2, 1],
  });
});

test("ちょうど入る日は、最後の段まで使う", () => {
  expect(place([item("a", 12), item("b", 12), item("c", 12)], 3)).toEqual({
    bars: { a: [0, 2, 1], b: [1, 2, 1], c: [2, 2, 1] },
    hidden: NONE,
  });
});

test("段が足りない日は、最後の段を空けて省略した件数を返す", () => {
  expect(
    place([item("a", 12), item("b", 12), item("c", 12), item("d", 12)], 3),
  ).toEqual({
    bars: { a: [0, 2, 1], b: [1, 2, 1] },
    hidden: [0, 0, 2, 0, 0, 0, 0],
  });
});

test("省略する予定が複数日でも、どの日の件数も正しい", () => {
  // 12日は4件。13日と14日には、省略したdと、段を空けるために省略したcがかかる。
  expect(
    place(
      [
        item("a", 10, 12),
        item("b", 11, 12),
        item("c", 12, 14),
        item("d", 12, 13),
        item("e", 13),
      ],
      3,
    ),
  ).toEqual({
    bars: { a: [0, 0, 3], b: [1, 1, 2], e: [0, 3, 1] },
    hidden: [0, 0, 2, 2, 1, 0, 0],
  });
});

test("段を空けるために省略した予定が、ほかの日の最後の段も空ける", () => {
  // 13日は「c」と「e」の2件だけだが、12日に合わせて「c」を省略する。
  const { bars, hidden } = layoutWeek(
    [
      item("a", 12),
      item("b", 12),
      item("c", 11, 13),
      item("d", 10, 14),
      item("f", 14, 15),
      item("e", 13),
    ],
    WEEK,
    2,
  );

  // どの日も、出した件数と省略した件数の合計が、その日の件数になる。
  const shown = NONE.map(
    (_, column) =>
      bars.filter(
        (bar) =>
          bar.startColumn <= column && column < bar.startColumn + bar.span,
      ).length,
  );
  expect(shown.map((count, i) => count + (hidden[i] ?? 0))).toEqual([
    1, 2, 4, 3, 2, 1, 0,
  ]);
  // 省略がある日は、最後の段に何も置かない。
  for (const bar of bars.filter(({ lane }) => lane === 1)) {
    for (let i = bar.startColumn; i < bar.startColumn + bar.span; i++) {
      expect(hidden[i]).toBe(0);
    }
  }
});

const checkbox = (key: string, date: number): CalendarItem => ({
  ...item(key, date),
  barClass: undefined,
  checkbox: "open",
});

test("チェック欄は、その日のすべての帯の下に置き、帯の段を変えない", () => {
  const events = [item("a", 10, 12), item("b", 11, 13), item("c", 12)];
  // 13日は、帯の上の段が空いている。
  const items = [checkbox("x", 13), checkbox("y", 14), ...events];

  expect(place(items)).toEqual({
    bars: { ...place(events).bars, x: [2, 3, 1], y: [0, 4, 1] },
    hidden: NONE,
  });
});

test("入らない日は、帯とチェック欄を合わせて数え、帯を先に出す", () => {
  expect(
    place(
      [checkbox("a", 12), checkbox("b", 12), item("x", 12), item("y", 12)],
      3,
    ),
  ).toEqual({
    bars: { x: [0, 2, 1], y: [1, 2, 1] },
    hidden: [0, 0, 2, 0, 0, 0, 0],
  });
});

test("段が1つもなければ何も置かず、件数だけを返す", () => {
  expect(place([item("a", 12, 13), item("b", 12)], 0)).toEqual({
    bars: {},
    hidden: [0, 0, 2, 1, 0, 0, 0],
  });
});

test("段が1つなら、2件ある日は件数だけになる", () => {
  expect(place([item("a", 12), item("b", 12), item("c", 14)], 1)).toEqual({
    bars: { c: [0, 4, 1] },
    hidden: [0, 0, 2, 0, 0, 0, 0],
  });
});

// 366日間の予定を毎日繰り返すと、1日に366回が重なる。段を選ぶたびに
// すべての帯を調べると数秒かかる。上限は遅い端末でも超えない長さにする。
test("数千件が重なる週も、すぐに並べられる", () => {
  const items = Array.from({ length: 2000 }, (_, index) =>
    item(`${index}`, 1, 31),
  );
  const startedAt = Date.now();

  const { bars, hidden } = layoutWeek(items, WEEK, 4);

  expect(Date.now() - startedAt).toBeLessThan(1000);
  expect(bars).toHaveLength(3);
  expect(hidden).toEqual(Array(7).fill(1997));
});
