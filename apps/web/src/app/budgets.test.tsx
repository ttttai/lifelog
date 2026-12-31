import type { Budget, BudgetDraft, Category, Group } from "@lifelog/contract";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  apiError,
  json,
  offline,
  sampleCategory,
  sampleEntry,
  sampleGroup,
  stubSession,
} from "../test-api";
import { App } from "./app";

vi.mock("../features/calendar/observe-lanes", () => ({
  observeLanes: (onChange: (lanes: number) => void) => () => onChange(3),
}));

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["Date", "setTimeout", "clearTimeout"],
    shouldAdvanceTime: true,
    advanceTimeDelta: 20,
  });
  vi.setSystemTime(new Date("2027-01-14T03:00:00Z"));
});

afterEach(() => vi.useRealTimers());

const BUDGETS = "/api/groups/g1/budgets";
const TAB = "/account-book?tab=budget";

const category = (id: string, name: string, color: Category["color"]) =>
  sampleCategory({ id, name, color, kind: "expense" });
const food = category("food", "食費", "red");
const dining = category("dining", "外食", "orange");
const housing = category("housing", "住居", "blue");
const other = category("other", "その他", "slate");
const pick = ({ id, name, color }: Category) => ({ id, name, color });
const spend = (of: Category, amount: number, date = "2027-01-10") =>
  sampleEntry({
    source: { type: "transaction", id: `${of.id}-${date}` },
    date,
    amount,
    category: pick(of),
    memberId: "m1",
    shares: [
      { memberId: "m1", amount },
      { memberId: "m2", amount: 0 },
    ],
  });
const january: Budget = {
  month: "2026-11",
  buffer: 20_000,
  items: [
    { category: pick(food), amount: 40_000 },
    { category: pick(dining), amount: 15_000 },
  ],
};
const spent = [
  spend(food, 26_000),
  spend(dining, 18_000),
  // 日付が今日より先の固定費も入る。
  {
    ...spend(housing, 3000, "2027-01-27"),
    source: { type: "fixedCost", id: "rent", name: "家賃" } as const,
  },
  spend(other, 4000),
  // 前の月の分は入らない。
  spend(food, 9000, "2026-12-20"),
];

// 決まりどおりに保存して返す、小さなサーバー。
function renderAt(
  path: string,
  initial: Budget[] = [january],
  group: Group = sampleGroup,
) {
  window.history.pushState(null, "", path);
  const api = stubSession("user1@example.com", group);
  const server = {
    budgets: initial,
    categories: [food, dining, housing, other],
  };
  api.routes[`GET ${BUDGETS}`] = () => json({ budgets: server.budgets });
  api.routes["GET /api/groups/g1/categories"] = (_, url) =>
    json({
      categories:
        url.searchParams.get("kind") === "expense" ? server.categories : [],
    });
  api.routes["GET /api/groups/g1/account-book"] = (_, url) => {
    const from = url.searchParams.get("from") ?? "";
    const to = url.searchParams.get("to") ?? "";
    return json({
      entries: spent.filter(({ date }) => date >= from && date <= to),
    });
  };
  for (const month of ["2027-01", "2027-02"] as const) {
    api.routes[`PUT ${BUDGETS}/${month}`] = (body) => {
      const { buffer, items } = body as BudgetDraft;
      const saved: Budget = {
        month,
        buffer,
        items: server.categories.flatMap((each) => {
          const item = items.find(({ categoryId }) => categoryId === each.id);
          return item ? [{ category: pick(each), amount: item.amount }] : [];
        }),
      };
      server.budgets = [
        ...server.budgets.filter((each) => each.month < month),
        saved,
      ];
      return json(saved);
    };
  }
  render(<App />);
  return {
    ...api,
    server,
    user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }),
    sent: () =>
      api.fetch.mock.calls
        .filter(([, { method }]) => method === "PUT")
        .map(([path, { body }]) => [path, JSON.parse(body as string)]),
  };
}

const url = () => window.location.pathname + window.location.search;
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const field = (name: string) =>
  screen.getByRole<HTMLInputElement>("textbox", { name });
const heading = (name: string, level = 2) =>
  screen.findByRole("heading", { level, name });
const formReady = async () => {
  await heading("予算を決める", 1);
  await screen.findByRole("button", { name: "保存" });
};
const text = (element: HTMLElement) =>
  element.textContent?.replace(/\s+/g, " ").trim();
const rows = (name: string) =>
  within(screen.getByRole("region", { name }))
    .getAllByRole("listitem")
    .map(text);
const barWidths = () =>
  screen
    .getAllByTestId("budget-gauge")
    .map((bar) => (bar.firstElementChild as HTMLElement).style.width);
// ダブルタップの2回目として無視されない間を空ける。
const waitForNextTap = () => act(() => vi.advanceTimersByTimeAsync(450));
const skipRetries = () => act(() => vi.advanceTimersByTimeAsync(10_000));

const ROWS = [
  "食費 あと ￥14,000 使った額 ￥26,000 / 予算 ￥40,000",
  "外食 ￥3,000 超過 使った額 ￥18,000 / 予算 ￥15,000",
  "バッファ その他、住居 あと ￥13,000 使った額 ￥7,000 / 予算 ￥20,000",
];

test("カテゴリごとの残りと超過を出す。超過はバッファから引かず、合計の残りを減らす", async () => {
  const { user } = renderAt("/account-book");
  await user.click(await screen.findByRole("radio", { name: "予算" }));
  await heading("1月の予算");
  expect(url()).toBe(TAB);
  expect(rows("1月の予算")).toEqual(ROWS);
  const region = screen.getByRole("region", { name: "1月の予算" });
  expect(region).toHaveTextContent("あと ￥24,000");
  expect(region).toHaveTextContent("使った額 ￥51,000 / 予算 ￥75,000");
  // 合計、食費、外食、バッファの順。超えた分は満杯にする。
  expect(barWidths()).toEqual(["68%", "65%", "100%", "35%"]);
  expect(
    screen
      .getAllByRole("radio")
      .map((radio) => radio.closest("label")?.textContent)
      .slice(-4),
  ).toEqual(["カテゴリ別", "予算", "明細", "固定費"]);
});

test("メンバーを選んでも二人の合計を出し、カテゴリを押すと、同じ金額の明細に進む", async () => {
  const { user } = renderAt(`${TAB}&member=m2`);
  await heading("1月の予算（二人の合計）");
  expect(rows("1月の予算（二人の合計）")).toEqual(ROWS);

  await user.click(screen.getByRole("link", { name: /^食費/ }));
  expect(await screen.findByText("合計 ￥26,000")).toBeVisible();
  expect(url()).toBe("/account-book?tab=entries&category=food");
});

test("バッファを押すと、カテゴリごとの金額を開く", async () => {
  const { user } = renderAt(TAB);
  await heading("1月の予算");
  const buffer = button(/^バッファ/);
  expect(buffer).toHaveAttribute("aria-expanded", "false");
  await user.click(buffer);
  expect(buffer).toHaveAttribute("aria-expanded", "true");
  const list = screen.getByRole("list", { name: "バッファから使ったカテゴリ" });
  expect(within(list).getAllByRole("listitem").map(text)).toEqual([
    "その他 ￥4,000",
    "住居 ￥3,000",
  ]);
  await user.click(within(list).getByRole("link", { name: /住居/ }));
  expect(await screen.findByText("合計 ￥3,000")).toBeVisible();
});

test("予算がない月は案内を出し、カテゴリを足して決めると、その月の予算を出す", async () => {
  const { user, sent } = renderAt(TAB, []);
  await heading("まだ予算がありません");
  await user.click(screen.getByRole("link", { name: "予算を決める" }));
  await formReady();
  expect(
    screen.getByText(/毎月、同じ予算を使います。この予算は1月から使います。/),
  ).toBeVisible();
  expect(screen.getByText("今は 食費、外食、住居、その他")).toBeVisible();

  await user.click(button("＋ カテゴリを追加"));
  await user.click(
    within(await screen.findByRole("dialog")).getByRole("button", {
      name: "食費",
    }),
  );
  await waitFor(() => expect(field("食費の予算")).toHaveFocus());
  await user.keyboard("30000");
  await waitForNextTap();
  await user.type(field("バッファの予算"), "5000");
  expect(field("食費の予算")).toHaveValue("30,000");
  expect(screen.getByText("￥35,000")).toBeVisible();
  // 付けたカテゴリは、もう選べない。
  await user.click(button("＋ カテゴリを追加"));
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).queryByRole("button", { name: "食費" })).toBeNull();
  await user.keyboard("{Escape}");

  await user.click(button("保存"));
  await heading("1月の予算");
  expect(url()).toBe(TAB);
  expect(rows("1月の予算")[0]).toBe(
    "食費 あと ￥4,000 使った額 ￥26,000 / 予算 ￥30,000",
  );
  expect(sent()).toEqual([
    [
      `${BUDGETS}/2027-01`,
      { buffer: 5000, items: [{ categoryId: "food", amount: 30_000 }] },
    ],
  ]);
});

test("変更は表示中の月から使い、前の月は変わらない", async () => {
  const { user, server } = renderAt(`${TAB}&month=2027-02`);
  await heading("2月の予算");
  await user.click(screen.getByRole("link", { name: "予算を変更" }));
  await formReady();
  expect(
    screen.getByText(/2月から変わり、1月までの予算はそのまま残ります。/),
  ).toBeVisible();
  await user.click(button("外食の予算を外す"));
  expect(button("＋ カテゴリを追加")).toHaveFocus();
  await waitForNextTap();
  await user.clear(field("食費の予算"));
  await user.type(field("食費の予算"), "35000");
  await user.click(button("保存"));
  await heading("2月の予算");
  expect(server.budgets).toEqual([
    january,
    {
      month: "2027-02",
      buffer: 20_000,
      items: [{ category: pick(food), amount: 35_000 }],
    },
  ]);
  await user.click(button("前の月"));
  await heading("1月の予算");
  expect(rows("1月の予算")).toEqual(ROWS);
});

test("金額が空なら保存せず、理由を出してその欄に移る", async () => {
  const { user, sent } = renderAt("/budgets/2027-01");
  await formReady();
  await user.clear(field("外食の予算"));
  await user.click(button("保存"));
  expect(field("外食の予算")).toHaveFocus();
  expect(field("外食の予算")).toBeInvalid();
  expect(sent()).toEqual([]);
});

test("カテゴリが削除されていて断られたら、その行を外して知らせる", async () => {
  const { user, server, routes } = renderAt("/budgets/2027-01");
  await formReady();
  routes[`PUT ${BUDGETS}/2027-01`] = () => {
    server.categories = [food, housing, other];
    return apiError("version_conflict", 409);
  };
  await user.click(button("保存"));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "カテゴリが変わっています。内容を確かめて、もう一度保存してください",
  );
  await waitFor(() =>
    expect(screen.queryByRole("textbox", { name: "外食の予算" })).toBeNull(),
  );
  expect(field("食費の予算")).toHaveValue("40,000");
});

test("予算を読み込めなければ、知らせて読み込み直せる", async () => {
  const { user, routes, server } = renderAt("/account-book");
  routes[`GET ${BUDGETS}`] = offline;
  await user.click(await screen.findByRole("radio", { name: "予算" }));
  await skipRetries();
  await screen.findByRole("alert");
  expect(screen.queryByText("まだ予算がありません")).toBeNull();
  routes[`GET ${BUDGETS}`] = () => json({ budgets: server.budgets });
  await user.click(button("もう一度試す"));
  await heading("1月の予算");
});
