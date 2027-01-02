// @vitest-environment node
import { describe, expect, test } from "vitest";
import {
  sampleEvent,
  sampleExpense,
  sampleFixedCost,
  sampleGroup,
  sampleIncome,
  sampleRevision,
  sampleTodo,
} from "../test-api";
import { type SavedRecord, savedElsewhere } from "./saved-elsewhere";

const TODAY = "2026-10-14";

/** 戻った先で出す知らせ。出さなければundefined。 */
const notice = (record: SavedRecord, href: string) => {
  const { pathname, searchParams } = new URL(href, "http://localhost");
  return savedElsewhere(
    record,
    { pathname, search: Object.fromEntries(searchParams) },
    { group: sampleGroup, today: TODAY },
  );
};

const event = (fields: Parameters<typeof sampleEvent>[0]): SavedRecord => ({
  kind: "event",
  event: sampleEvent(fields),
});
const todo = (
  fields: Parameters<typeof sampleTodo>[0],
  isNew = true,
): SavedRecord => ({ kind: "todo", todo: sampleTodo(fields), isNew });
const expense = (fields: Parameters<typeof sampleExpense>[0]): SavedRecord => ({
  kind: "transaction",
  transaction: sampleExpense(fields),
});
const income = (fields: Parameters<typeof sampleIncome>[0]): SavedRecord => ({
  kind: "transaction",
  transaction: sampleIncome(fields),
});
const fixedCost = (
  revision: Parameters<typeof sampleRevision>[0],
  endMonth: string | null = null,
): SavedRecord => ({
  kind: "fixedCost",
  fixedCost: sampleFixedCost({
    endMonth,
    revisions: [sampleRevision(revision)],
  }),
});
const borneBy = (memberId: string) => ({
  shares: [{ memberId, amount: 1000 }],
});

type Case = [name: string, SavedRecord, href: string, string | undefined];
const check = (cases: Case[]) =>
  test.each(cases)("%s", (_, record, href, expected) => {
    expect(notice(record, href)).toBe(expected);
  });

const DEC5 = "2026年12月5日に保存しました";

describe("カレンダー", () => {
  const BOOK = "/?view=account-book";
  check([
    ["ほかの月の予定", event({ startDate: "2026-12-05" }), "/", DEC5],
    ["同じ月の予定", event({ startDate: "2026-10-20" }), "/", undefined],
    ["前の月の日付のマス", event({ startDate: "2026-09-27" }), "/", undefined],
    ["次の月の日付のマス", event({ startDate: "2026-11-07" }), "/", undefined],
    [
      "表の1日前",
      event({ startDate: "2026-09-26" }),
      "/",
      "2026年9月26日に保存しました",
    ],
    [
      "期間の終わりだけが出る予定",
      event({ startDate: "2026-09-01", endDate: "2026-10-01" }),
      "/",
      undefined,
    ],
    [
      "前から繰り返していて、この月にも出る予定",
      event({ startDate: "2025-12-05", recurrence: "monthly" }),
      "/",
      undefined,
    ],
    [
      "この月より前に終わる繰り返し",
      event({
        startDate: "2026-07-05",
        recurrence: "monthly",
        recurrenceUntil: "2026-09-05",
      }),
      "/",
      "2026年7月5日に保存しました",
    ],
    [
      "この月より後に始まる繰り返し",
      event({ startDate: "2026-12-05", recurrence: "weekly" }),
      "/",
      DEC5,
    ],
    [
      "選んでいる月の予定",
      event({ startDate: "2026-12-05" }),
      "/?month=2026-12",
      undefined,
    ],
    ["ほかの月のTodo", todo({ dueDate: "2026-12-05" }), "/", DEC5],
    ["同じ月のTodo", todo({ dueDate: "2026-10-20" }), "/", undefined],
    ["日付のないTodo", todo({}), "/", "Todoの一覧に追加しました"],
    [
      "編集で日付を外したTodo",
      todo({}, false),
      "/",
      "Todoの一覧に保存しました",
    ],
    [
      "選んでいない人の予定",
      event({ startDate: "2026-10-20", memberId: "m2" }),
      "/?member=m1",
      "はなこの予定として保存しました",
    ],
    [
      "選んでいない人のTodo",
      todo({ dueDate: "2026-10-20", memberId: "m2" }),
      "/?member=m1",
      "はなこのTodoとして保存しました",
    ],
    [
      "全員の予定",
      event({ startDate: "2026-10-20" }),
      "/?member=m1",
      undefined,
    ],
    [
      "知らないメンバーを選んでいれば、全体として扱う",
      event({ startDate: "2026-10-20", memberId: "m2" }),
      "/?member=unknown",
      undefined,
    ],
    [
      "まだ名前のわからない人の予定",
      event({ startDate: "2026-10-20", memberId: "m3" }),
      "/?member=m1",
      "ほかのメンバーの予定として保存しました",
    ],
    [
      "ほかの月の、選んでいない人の予定",
      event({ startDate: "2026-12-05", memberId: "m2" }),
      "/?member=m1",
      "2026年12月5日に、はなこの予定として保存しました",
    ],
    [
      "予定を見ているときの支出",
      expense({ date: "2026-10-20" }),
      "/",
      "家計簿に保存しました",
    ],
    [
      "予定を見ているときの、ほかの月の支出",
      expense({ date: "2026-12-05" }),
      "/",
      "家計簿の2026年12月5日に保存しました",
    ],
    [
      "家計簿を見ているときの支出",
      expense({ date: "2026-10-20" }),
      BOOK,
      undefined,
    ],
    [
      "家計簿を見ているときの、ほかの月の支出",
      expense({ date: "2026-12-05" }),
      BOOK,
      DEC5,
    ],
    [
      "家計簿を見ているときの予定",
      event({ startDate: "2026-10-20" }),
      BOOK,
      "カレンダーに保存しました",
    ],
    [
      "家計簿を見ているときの、選んでいない人の予定",
      event({ startDate: "2026-10-20", memberId: "m2" }),
      `${BOOK}&member=m1`,
      "はなこの予定として保存しました",
    ],
    [
      "家計簿を見ているときの、ほかの月の、選んでいない人の予定",
      event({ startDate: "2026-12-05", memberId: "m2" }),
      `${BOOK}&member=m1`,
      "2026年12月5日に、はなこの予定として保存しました",
    ],
    [
      "予定を見ているときの、選んだ人の負担がない支出",
      expense({ date: "2026-10-20", ...borneBy("m2") }),
      "/?member=m1",
      "家計簿に、はなこの支出として保存しました",
    ],
    [
      "編集で日付を外した、完了済みのTodo",
      todo({ completedAt: "2026-10-01T00:00:00Z" }, false),
      "/",
      "完了済みのTodoとして保存しました",
    ],
    [
      "家計簿を見ているときのTodo",
      todo({ dueDate: "2026-10-20" }),
      BOOK,
      "Todoの一覧に追加しました",
    ],
    [
      "選んだ人の負担がない支出",
      expense({ date: "2026-10-20", ...borneBy("m2") }),
      `${BOOK}&member=m1`,
      "はなこの支出として保存しました",
    ],
    [
      "選んだ人の負担がある支出",
      expense({ date: "2026-10-20" }),
      `${BOOK}&member=m1`,
      undefined,
    ],
    [
      "選んでいない人の収入",
      income({ date: "2026-10-20", memberId: "m2" }),
      `${BOOK}&member=m1`,
      "はなこの収入として保存しました",
    ],
  ]);
});

describe("1日の詳細を開いたカレンダー", () => {
  const OPEN = "/?day=2026-10-14";
  check([
    ["その日の予定", event({ startDate: "2026-10-14" }), OPEN, undefined],
    [
      "その日にかかる予定",
      event({ startDate: "2026-10-13", endDate: "2026-10-15" }),
      OPEN,
      undefined,
    ],
    [
      "後ろの表にだけ出る予定",
      event({ startDate: "2026-10-20" }),
      OPEN,
      "2026年10月20日に保存しました",
    ],
    [
      "予定を見ているときの、その日の支出",
      expense({ date: "2026-10-14" }),
      OPEN,
      undefined,
    ],
    [
      "家計簿を見ているときの、その日の予定",
      event({ startDate: "2026-10-14" }),
      `${OPEN}&view=account-book`,
      undefined,
    ],
    [
      "選んでいない人のTodo",
      todo({ dueDate: "2026-10-14", memberId: "m2" }),
      `${OPEN}&member=m1`,
      "はなこのTodoとして保存しました",
    ],
    ["その日の固定費", fixedCost({ dayOfMonth: 14 }), OPEN, undefined],
    [
      "ほかの日に変えた固定費",
      fixedCost({ dayOfMonth: 20 }),
      OPEN,
      "資産管理の固定費に保存しました",
    ],
    [
      "ほかの日に変えた、選んだ人の負担がない固定費",
      fixedCost({ dayOfMonth: 20, ...borneBy("m2") }),
      `${OPEN}&member=m1`,
      "はなこの固定費として保存しました",
    ],
  ]);
});

describe("Todoの一覧", () => {
  const completedAt = "2026-10-01T00:00:00Z";
  check([
    ["日付のあるTodo", todo({ dueDate: "2027-12-05" }), "/todos", undefined],
    ["日付のないTodo", todo({}), "/todos", undefined],
    [
      "選んでいない人のTodo",
      todo({ memberId: "m2" }),
      "/todos?member=m1",
      "はなこのTodoとして保存しました",
    ],
    [
      "完了済みを見ているときの、未完了のTodo",
      todo({}),
      "/todos?status=completed",
      "未完了のTodoとして保存しました",
    ],
    [
      "完了済みを見ているときの、完了済みのTodo",
      todo({ completedAt }, false),
      "/todos?status=completed",
      undefined,
    ],
    [
      "未完了を見ているときの、完了済みのTodo",
      todo({ completedAt }, false),
      "/todos",
      "完了済みのTodoとして保存しました",
    ],
    [
      "完了済みを見ているときの、選んでいない人の未完了のTodo",
      todo({ memberId: "m2" }),
      "/todos?status=completed&member=m1",
      "はなこの未完了のTodoとして保存しました",
    ],
    [
      "予定",
      event({ startDate: "2026-10-20" }),
      "/todos",
      "カレンダーの2026年10月20日に保存しました",
    ],
    [
      "支出",
      expense({ date: "2026-10-20" }),
      "/todos",
      "資産管理の2026年10月20日に保存しました",
    ],
  ]);
});

// カレンダーと家計簿で選んでいるメンバーは、ほかの画面でもURLに残る。
describe("メンバーを選んだまま開いた、ほかの画面", () => {
  check([
    [
      "Todoの一覧からの、選んでいない人の予定",
      event({ startDate: "2026-10-20", memberId: "m2" }),
      "/todos?member=m1",
      "カレンダーの2026年10月20日に、はなこの予定として保存しました",
    ],
    [
      "選んだ人の予定",
      event({ startDate: "2026-10-20", memberId: "m1" }),
      "/todos?member=m1",
      "カレンダーの2026年10月20日に保存しました",
    ],
    [
      "選んだ人の負担がない支出",
      expense({ date: "2026-10-20", ...borneBy("m2") }),
      "/settings?member=m1",
      "資産管理の2026年10月20日に、はなこの支出として保存しました",
    ],
    [
      "家計簿からの、選んでいない人の予定",
      event({ startDate: "2026-10-20", memberId: "m2" }),
      "/account-book?member=m1",
      "カレンダーの2026年10月20日に、はなこの予定として保存しました",
    ],
    [
      "選んだ人の負担がない固定費",
      fixedCost(borneBy("m2")),
      "/settings?member=m1",
      "はなこの固定費として保存しました",
    ],
    [
      "一覧では外れるので、Todoのメンバーは伝えない",
      todo({ memberId: "m2" }),
      "/settings?member=m1",
      "Todoの一覧に追加しました",
    ],
  ]);
});

describe("家計簿", () => {
  const BOOK = "/account-book";
  const FIXED = `${BOOK}?tab=fixed-costs`;
  check([
    ["同じ月の支出", expense({ date: "2026-10-31" }), BOOK, undefined],
    [
      "カレンダーの表には出る、次の月の支出",
      expense({ date: "2026-11-01" }),
      BOOK,
      "2026年11月1日に保存しました",
    ],
    [
      "明細を見ているときの、ほかの月の支出",
      expense({ date: "2026-12-05" }),
      `${BOOK}?tab=entries`,
      DEC5,
    ],
    [
      "選んだ人の負担がない支出",
      expense({ date: "2026-10-20", ...borneBy("m2") }),
      `${BOOK}?member=m1`,
      "はなこの支出として保存しました",
    ],
    [
      "絞り込んでいるカテゴリの支出",
      expense({ date: "2026-10-20", categoryId: "food" }),
      `${BOOK}?tab=entries&category=food`,
      undefined,
    ],
    [
      "絞り込んでいるカテゴリと違う支出",
      expense({
        date: "2026-10-20",
        categoryId: "dining",
        category: { name: "外食", color: "red" },
      }),
      `${BOOK}?tab=entries&category=food`,
      "「外食」に保存しました",
    ],
    [
      "固定費を見ているときの支出",
      expense({ date: "2026-10-20" }),
      FIXED,
      "明細に保存しました",
    ],
    [
      "予定",
      event({ startDate: "2026-10-20" }),
      BOOK,
      "カレンダーの2026年10月20日に保存しました",
    ],
    ["Todo", todo({ dueDate: "2026-10-20" }), BOOK, "Todoの一覧に追加しました"],
    ["この月の固定費", fixedCost({}), FIXED, undefined],
    [
      "これから始まる固定費",
      fixedCost({ effectiveMonth: "2026-12" }),
      FIXED,
      undefined,
    ],
    [
      "終了した固定費",
      fixedCost({ effectiveMonth: "2026-01" }, "2026-03"),
      FIXED,
      undefined,
    ],
    [
      "選んだ人の負担がない固定費",
      fixedCost(borneBy("m2")),
      `${FIXED}&member=m1`,
      "はなこの固定費として保存しました",
    ],
    ["明細に出る固定費", fixedCost({}), `${BOOK}?tab=entries`, undefined],
    [
      "絞り込んでいるカテゴリから変えた固定費",
      fixedCost({}),
      `${BOOK}?tab=entries&category=food`,
      "「カテゴリ」に保存しました",
    ],
    [
      "選んだ人の負担をなくした、明細の固定費",
      fixedCost(borneBy("m2")),
      `${BOOK}?tab=entries&member=m1`,
      "はなこの固定費として保存しました",
    ],
  ]);
});

describe("ほかの画面", () => {
  check([
    ["開いていた予定", event({ id: "trip" }), "/events/trip", undefined],
    [
      "開いていた予定に紐づくTodo",
      todo({ eventId: "trip" }),
      "/events/trip",
      undefined,
    ],
    [
      "開いていた予定との紐づけを外したTodo",
      todo({}, false),
      "/events/trip",
      "Todoの一覧に保存しました",
    ],
    [
      "予定の画面から追加した、別の予定",
      event({ id: "new", startDate: "2026-10-20" }),
      "/events/trip",
      "カレンダーの2026年10月20日に保存しました",
    ],
    [
      "設定から追加した支出",
      expense({ date: "2026-10-20" }),
      "/settings",
      "資産管理の2026年10月20日に保存しました",
    ],
    ["設定から追加したTodo", todo({}), "/settings", "Todoの一覧に追加しました"],
  ]);
});

test("検索に戻ったら、開いていた記録を保存したことだけを伝える", () => {
  expect(notice(event({}), "/search?q=予定")).toBeUndefined();
  expect(notice(todo({}, false), "/search")).toBeUndefined();
  expect(notice(expense({}), "/search?target=account-book")).toBeUndefined();
});
