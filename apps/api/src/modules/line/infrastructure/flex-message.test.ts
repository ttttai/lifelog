import type { DailyReport, WeeklyReport } from "@lifelog/domain";
import { expect, test } from "vitest";
import { dailyMessage, type FlexMessage, weeklyMessage } from "./flex-message";

const APP_URL = "https://lifelog.example.com";

const weekly: WeeklyReport = {
  expense: 32400,
  difference: -4100,
  categories: [
    { name: "食費", amount: 14200 },
    { name: "日用品", amount: 8600 },
    { name: "外食", amount: 5400 },
  ],
  otherAmount: 4200,
  members: [
    { displayName: "たろう", expense: 18000 },
    { displayName: "はなこ", expense: 14400 },
  ],
  events: {
    items: [
      {
        title: "歯医者",
        startDate: "2027-01-12",
        endDate: "2027-01-12",
        startTime: "18:30",
        color: "blue",
        memberName: "たろう",
      },
      {
        title: "旅行",
        startDate: "2027-01-16",
        endDate: "2027-01-17",
        startTime: null,
        color: null,
        memberName: null,
      },
    ],
    omitted: 3,
  },
  todos: {
    items: [{ title: "振込", dueDate: "2027-01-12", memberName: "はなこ" }],
    omitted: 0,
  },
};

const daily: DailyReport = {
  date: "2027-01-12",
  events: weekly.events,
  todos: {
    items: [
      { title: "振込", dueDate: "2027-01-12", memberName: "はなこ" },
      { title: "書類を出す", dueDate: "2027-01-15", memberName: null },
    ],
    omitted: 0,
  },
};

/** カードに出る文を、上から順に集める。 */
function textsOf(message: FlexMessage): string[] {
  const collect = (node: unknown): string[] => {
    if (Array.isArray(node)) return node.flatMap(collect);
    if (typeof node !== "object" || node === null) return [];
    if ("text" in node) return [String(node.text)];
    return Object.values(node).flatMap(collect);
  };
  return collect(message.contents.body);
}

test("毎週のカードは、支出、二人の負担額、来週の予定、締切の順に出す", () => {
  const message = weeklyMessage(weekly, APP_URL);
  expect(message.altText).toBe("今週の支出 ￥32,400（↓ ￥4,100）");
  expect(textsOf(message)).toEqual([
    "今週の支出",
    "￥32,400",
    "↓ ￥4,100",
    ...["食費", "￥14,200", "日用品", "￥8,600", "外食", "￥5,400"],
    ...["ほか", "￥4,200"],
    ...["たろう", "￥18,000", "はなこ", "￥14,400"],
    "来週の予定",
    ...["歯医者", "12日(火) 18:30・たろう"],
    ...["旅行", "16日(土)〜17日(日)"],
    "ほか3件",
    "来週が締切のTodo",
    ...["振込", "12日(火)まで・はなこ"],
  ]);
});

test("先週より増えたときと、同じときの差", () => {
  const alt = (difference: number) =>
    weeklyMessage({ ...weekly, difference }, APP_URL).altText;
  expect(alt(1500)).toBe("今週の支出 ￥32,400（↑ ￥1,500）");
  expect(alt(0)).toBe("今週の支出 ￥32,400（± ￥0）");
});

test("ほかの金額、予定、Todoがなければ、見出しも出さない", () => {
  const none = { items: [], omitted: 0 };
  const texts = textsOf(
    weeklyMessage(
      { ...weekly, otherAmount: 0, events: none, todos: none },
      APP_URL,
    ),
  );
  expect(texts).not.toContain("ほか");
  expect(texts).not.toContain("来週の予定");
  expect(texts).not.toContain("来週が締切のTodo");
});

test("毎朝のカードは、日付、今日の予定、締切の順に出す", () => {
  const message = dailyMessage(daily, APP_URL);
  expect(message.altText).toBe("1月12日(火) 予定5件・締切が近いTodo2件");
  expect(textsOf(message)).toEqual([
    "1月12日(火)",
    "今日の予定",
    ...["歯医者", "18:30・たろう"],
    ...["旅行", "16日(土)〜17日(日)"],
    "ほか3件",
    "締切が近いTodo",
    ...["振込", "今日まで・はなこ"],
    ...["書類を出す", "15日(金)まで"],
  ]);
});

test("日をまたぐ予定は、開始の時刻を開始の日に付け、月をまたげば月も出す", () => {
  const event = {
    title: "夜行バス",
    startDate: "2027-01-12",
    endDate: "2027-01-13",
    startTime: "22:00",
    color: null,
    memberName: null,
  } as const;
  const events = {
    items: [
      event,
      { ...event, title: "出張", startTime: null, endDate: "2027-02-14" },
    ],
    omitted: 0,
  };
  for (const message of [
    weeklyMessage({ ...weekly, events }, APP_URL),
    dailyMessage({ ...daily, events }, APP_URL),
  ]) {
    const texts = textsOf(message);
    expect(texts).toContain("12日(火) 22:00〜13日(水)");
    expect(texts).toContain("1月12日(火)〜2月14日(日)");
  }
});

test("「開く」は、LINEの外のブラウザで開く", () => {
  const [button] = dailyMessage(daily, APP_URL).contents.footer.contents;
  expect(button).toMatchObject({
    action: {
      label: "開く",
      uri: "https://lifelog.example.com/?openExternalBrowser=1",
    },
  });
});
