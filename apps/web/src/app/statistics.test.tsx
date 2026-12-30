import type { MonthlyTotalsResponse } from "@lifelog/contract";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { json, offline, sampleGroup, stubSession } from "../test-api";
import { App } from "./app";

beforeEach(() => {
  vi.useFakeTimers({
    now: new Date("2027-02-05T12:00:00+09:00"),
    toFake: ["Date", "setTimeout", "clearTimeout"],
    shouldAdvanceTime: true,
    advanceTimeDelta: 20,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** 毎月、全体は収入1,000円と支出400円。2025年は記録がない。 */
const yearOf = (year: number): MonthlyTotalsResponse => ({
  months: Array.from({ length: 12 }, (_, index) => {
    const unit = year === 2025 ? 0 : 100;
    return {
      month: `${year}-${String(index + 1).padStart(2, "0")}`,
      all: { income: unit * 10, expense: unit * 4 },
      members: [
        { memberId: "m1", income: unit * 10, expense: unit },
        { memberId: "m2", income: 0, expense: unit * 3 },
      ],
    };
  }),
});

const TOTALS = "GET /api/groups/g1/monthly-totals";

function renderAt(path: string) {
  window.history.pushState(null, "", path);
  const api = stubSession("user1@example.com", sampleGroup);
  api.routes[TOTALS] = (_, url) =>
    json(yearOf(Number(url.searchParams.get("year"))));
  render(<App />);
  return {
    ...api,
    user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }),
  };
}

const year = (name: string) => screen.findByRole("heading", { level: 2, name });
const rows = () =>
  screen
    .getAllByRole("link")
    .map(({ textContent }) => textContent)
    .filter((text) => text?.includes("収支"));
const sum = () =>
  screen.getAllByRole("definition").map(({ textContent }) => textContent);

test("家計簿で見ている月の年の、月ごとの収支を新しい順に出す", async () => {
  renderAt("/statistics?month=2026-06");
  await year("2026年");
  await waitFor(() => expect(rows()).toHaveLength(12));
  expect(rows()[0]).toBe("12月収入 ￥1,000支出 ￥400収支 ＋￥600");
  expect(sum()).toEqual(["￥12,000", "￥4,800", "＋￥7,200"]);
});

test("これからの月は、一覧にも合計にも入れない", async () => {
  const { user } = renderAt("/statistics");
  await year("2027年");
  await waitFor(() => expect(rows()).toHaveLength(2));
  expect(sum()).toEqual(["￥2,000", "￥800", "＋￥1,200"]);
  // 来年には進めない。
  const next = screen.getByRole("button", { name: "次の年" });
  expect(next.getAttribute("aria-disabled")).toBe("true");

  await user.click(screen.getByRole("button", { name: "前の年" }));
  await year("2026年");
  await waitFor(() => expect(rows()).toHaveLength(12));
  await user.click(screen.getByRole("button", { name: "前の年" }));
  await screen.findByText("この年の記録はありません");
});

test("メンバーを選ぶと、負担額と受け取った額になる", async () => {
  const { user } = renderAt("/statistics?year=2026");
  await waitFor(() => expect(rows()).toHaveLength(12));
  await user.click(screen.getByRole("radio", { name: "はなこ" }));
  await waitFor(() =>
    expect(rows()[0]).toBe("12月収入 ￥0支出 ￥300収支 −￥300"),
  );
});

test("月を押すと、その月の家計簿を開く", async () => {
  const { user } = renderAt(
    "/statistics?month=2026-12&tab=entries&category=c1",
  );
  await waitFor(() => expect(rows()).toHaveLength(12));
  await user.click(screen.getByRole("link", { name: /^3月/ }));
  await screen.findByRole("heading", { level: 1, name: "2026年3月" });
  expect(window.location.pathname).toBe("/account-book");
  // 家計簿の絞り込みは引き継がない。
  expect(window.location.search).toBe("?month=2026-03");
});

test("これからの年と正しくない年のURLでは、今年を出す", async () => {
  renderAt("/statistics?year=2050");
  await year("2027年");
});

test("読み込めなければ、もう一度試せる", async () => {
  const { user, routes } = renderAt("/account-book");
  const load = routes[TOTALS];
  routes[TOTALS] = offline;
  window.history.pushState(null, "", "/statistics");
  window.dispatchEvent(new PopStateEvent("popstate"));
  await screen.findByText("統計を読み込めませんでした", {}, { timeout: 9000 });
  if (load) routes[TOTALS] = load;
  await user.click(screen.getByRole("button", { name: "もう一度試す" }));
  await waitFor(() => expect(rows()).toHaveLength(2));
}, 15_000);

test("ほかの月よりずっと少ない金額も、棒を出す", async () => {
  const { routes } = renderAt("/statistics?year=2026");
  routes[TOTALS] = () => {
    const { months } = yearOf(2026);
    return json({
      months: months.map((each, index) => ({
        ...each,
        all:
          index === 0
            ? { income: 500_000, expense: 0 }
            : { income: index === 1 ? 1 : 0, expense: index === 1 ? 1 : 0 },
      })),
    });
  };
  await waitFor(() => expect(rows()).toHaveLength(12));
  const chart = screen.getByTestId("balance-chart");
  // 0円の月には出さない。
  expect(chart.querySelectorAll(".bg-income")).toHaveLength(2);
  expect(chart.querySelectorAll(".bg-expense")).toHaveLength(1);
});
