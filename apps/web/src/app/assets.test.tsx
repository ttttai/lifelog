import type { AssetsResponse, Group } from "@lifelog/contract";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  apiError,
  json,
  sampleAssets,
  sampleGroup,
  stubSession,
} from "../test-api";
import { App } from "./app";

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({
    now: new Date("2027-01-05T12:00:00+09:00"),
    toFake: ["Date", "setTimeout", "clearTimeout"],
    shouldAdvanceTime: true,
    advanceTimeDelta: 20,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function renderAt(
  path: string,
  assets: AssetsResponse = sampleAssets,
  group: Group = sampleGroup,
) {
  window.history.pushState(null, "", path);
  const api = stubSession("user1@example.com", group);
  api.routes["GET /api/groups/g1/assets"] = () => json(assets);
  render(<App />);
  return {
    ...api,
    user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }),
  };
}

const heading = (name: string) =>
  screen.findByRole("heading", { level: 1, name });
const month = (name: string) => screen.findByRole("radio", { name });
const summary = () =>
  screen
    .getAllByRole("status")
    .map(({ textContent }) => textContent)
    .find((text) => text?.includes("末"));
const search = () => new URLSearchParams(window.location.search);

test("最後に記録した月の合計と、種類ごとの金額を出す", async () => {
  renderAt("/assets");
  await heading("資産");
  await month("2026年12月末 ￥1,000");

  expect(summary()).toBe("2026年12月末の資産￥1,000前月より ＋￥100");
  const kinds = screen
    .getAllByRole("link")
    .map(({ textContent }) => textContent)
    .filter((text) => text?.includes("%"));
  // 棒グラフの上から順。口座のない年金は出さない。
  expect(kinds).toEqual([
    "現金 0% ￥0",
    "証券 40% ￥400",
    "銀行口座 60% ￥600",
  ]);
});

test("月を選ぶと、その月の金額に変わる", async () => {
  const { user } = renderAt("/assets");
  await user.click(await month("2026年11月末 ￥900"));
  await waitFor(() =>
    expect(summary()).toBe("2026年11月末の資産￥9009月末より ＋￥400"),
  );
  expect(search().get("asOf")).toBe("2026-11");

  // 矢印キーでも選べる。
  await user.keyboard("{ArrowLeft}");
  await waitFor(() =>
    expect(summary()).toBe("2026年10月末の資産記録がありません"),
  );
  expect(screen.queryByText("証券")).toBeNull();
});

test("メンバーを選ぶと、その人の口座だけになり、二人の口座は入らない", async () => {
  const { user } = renderAt("/assets");
  await month("2026年12月末 ￥1,000");
  await user.click(screen.getByRole("radio", { name: "たろう" }));
  await month("2026年12月末 ￥500");
  expect(screen.queryByText("証券")).toBeNull();
  await user.click(screen.getByRole("radio", { name: "はなこ" }));
  await month("2026年12月末 ￥400");
});

test("期間を変えると、グラフに並ぶ月が変わる", async () => {
  const { user } = renderAt("/assets");
  await month("2026年12月末 ￥1,000");
  const months = () => screen.getAllByRole("radio", { name: /月末/ }).length;
  expect(months()).toBe(12);
  await user.click(screen.getByRole("radio", { name: "3年" }));
  await waitFor(() => expect(months()).toBe(36));
  expect(search().get("range")).toBe("3y");
});

test("種類を押すと、口座ごとの金額と、月ごとの記録を出す", async () => {
  const { user } = renderAt("/assets?range=6m");
  await user.click(await screen.findByRole("link", { name: /銀行口座/ }));
  await heading("銀行口座");
  expect(summary()).toBe("2026年12月末￥600前月より ￥0");

  const lists = screen.getAllByRole("list").map((list) =>
    within(list)
      .getAllByRole("listitem")
      .map(({ textContent }) => textContent),
  );
  expect(lists).toContainEqual([
    "A銀行たろう ￥500＋￥50",
    "共同口座ふたり ￥100−￥50",
  ]);
  expect(lists).toContainEqual([
    "12月末 ￥0 ￥600",
    "11月末 ＋￥100 ￥600",
    "9月末  ￥500",
  ]);

  // 期間はそのままで戻る。
  await user.click(screen.getByRole("link", { name: "戻る" }));
  await heading("資産");
  expect(search().get("range")).toBe("6m");
});

test("一人のグループでは、誰の口座かを書かない", async () => {
  const [me] = sampleGroup.members;
  renderAt("/assets/kinds/bank", sampleAssets, {
    ...sampleGroup,
    members: me ? [me] : [],
  });
  await screen.findByText("A銀行");
  expect(screen.queryByText("たろう")).toBeNull();
});

test("知らない種類のURLでは、資産の画面を開く", async () => {
  renderAt("/assets/kinds/loan");
  await heading("資産");
});

test("まだ記録がなければ、できることを伝える", async () => {
  renderAt("/assets", { accounts: [], records: [] });
  await screen.findByText(
    "月末に口座の金額を記録すると、資産の推移が見られます",
  );
});

test("読み込めなければ、もう一度試せる", async () => {
  const { routes, user } = renderAt("/assets");
  const load = routes["GET /api/groups/g1/assets"];
  routes["GET /api/groups/g1/assets"] = () => apiError("internal_error", 500);
  await screen.findByText("資産を読み込めませんでした", {}, { timeout: 9000 });
  if (load) routes["GET /api/groups/g1/assets"] = load;
  await user.click(screen.getByRole("button", { name: "もう一度試す" }));
  await month("2026年12月末 ￥1,000");
}, 15_000);

const card = () => screen.findByRole("link", { name: /^資産(?!管理)/ });

test("家計簿のカードに、見ている月か、それより前で一番新しい記録の資産額を出す", async () => {
  const { user } = renderAt("/account-book?month=2026-12");
  const shows = (text: string) =>
    waitFor(async () => expect((await card()).textContent).toBe(text));
  const previous = () => screen.getByRole("button", { name: "前の月" });
  await shows("資産（12月末） ￥1,000");
  await user.click(previous());
  await shows("資産（11月末） ￥900");
  // 10月は記録していない。
  await user.click(previous());
  await shows("資産（9月末） ￥500");
  await user.click(previous());
  await user.click(previous());
  await shows("資産 記録なし");
  expect(screen.queryByRole("button", { name: "資産額を隠す" })).toBeNull();
});

test("1年以上前の記録を出すときは、カードに年も書く", async () => {
  renderAt("/account-book?month=2027-12");
  await screen.findByRole("link", { name: "資産 2026/12 ￥1,000" });
});

test("家計簿のカードから、資産と統計に進める", async () => {
  const { user } = renderAt("/account-book?month=2026-12&member=m1");
  await waitFor(async () =>
    expect((await card()).textContent).toBe("資産（12月末） ￥500"),
  );
  await user.click(await card());
  await heading("資産");
  // メンバーは引き継ぐ。
  await month("2026年12月末 ￥500");
  await user.click(screen.getByRole("link", { name: "戻る" }));
  await heading("2026年12月");
  await screen.findByRole("link", { name: "統計 月ごとの収支" });
});

test("カードの資産額を隠すと、開き直しても隠れたままになる", async () => {
  const { user } = renderAt("/account-book");
  const eye = () => screen.findByRole("button", { name: "資産額を隠す" });
  expect((await eye()).getAttribute("aria-pressed")).toBe("false");
  await user.click(await eye());
  expect((await card()).textContent).not.toContain("1,000");

  cleanup();
  renderAt("/account-book");
  expect((await eye()).getAttribute("aria-pressed")).toBe("true");
  expect((await card()).textContent).not.toContain("1,000");
  // 資産の画面では隠さない。
  await user.click(await card());
  await month("2026年12月末 ￥1,000");
  await user.click(screen.getByRole("link", { name: "戻る" }));
  await user.click(await eye());
  expect((await card()).textContent).toContain("￥1,000");
});

test("記録がなければ、カードに金額と目のマークを出さない", async () => {
  renderAt("/account-book", { accounts: [], records: [] });
  await screen.findByRole("link", { name: "資産 月末の金額を記録" });
  expect(screen.queryByRole("button", { name: "資産額を隠す" })).toBeNull();
});
