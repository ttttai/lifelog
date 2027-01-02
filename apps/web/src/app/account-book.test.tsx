import type { AccountBookEntry } from "@lifelog/contract";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  json,
  offline,
  sampleCategory,
  sampleEntry,
  sampleExpense,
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

const housing = { id: "housing", name: "住居", color: "blue" } as const;
const dining = { id: "dining", name: "外食", color: "orange" } as const;
const salary = { id: "salary", name: "給与", color: "teal" } as const;
const half = (amount: number) => [
  { memberId: "m1", amount: Math.ceil(amount / 2) },
  { memberId: "m2", amount: Math.floor(amount / 2) },
];
const rent = sampleEntry({
  source: { type: "fixedCost", id: "rent", name: "家賃" },
  date: "2027-01-15",
  amount: 98_000,
  category: housing,
  splitMethod: "half",
  shares: half(98_000),
});
const dinner = sampleEntry({
  date: "2027-01-27",
  amount: 5001,
  category: dining,
  splitMethod: "half",
  shares: half(5001),
  note: "夕食",
});
const coffee = sampleEntry({
  date: "2027-01-15",
  amount: 600,
  category: dining,
  note: "コーヒー",
});
const pay = sampleEntry({
  source: { type: "transaction", id: "pay" },
  kind: "income",
  date: "2027-01-25",
  amount: 260_000,
  memberId: "m2",
  category: salary,
  splitMethod: null,
  shares: [],
});
const december = sampleEntry({
  date: "2026-12-31",
  amount: 4300,
  category: housing,
  note: "年末",
});
const all = [december, rent, coffee, pay, dinner];

const ACCOUNT_BOOK = "GET /api/groups/g1/account-book";
const CATEGORIES = "GET /api/groups/g1/categories";

function renderAt(
  path: string,
  entries: AccountBookEntry[] = all,
  before?: (routes: ReturnType<typeof stubSession>["routes"]) => void,
) {
  window.history.pushState(null, "", path);
  const api = stubSession("user1@example.com", sampleGroup);
  api.routes[ACCOUNT_BOOK] = (_, url) => {
    const from = url.searchParams.get("from") ?? "";
    const to = url.searchParams.get("to") ?? "";
    return json({
      entries: entries.filter(({ date }) => date >= from && date <= to),
    });
  };
  api.routes[CATEGORIES] = (_, url) => {
    const kind =
      url.searchParams.get("kind") === "income" ? "income" : "expense";
    const own = kind === "income" ? [salary] : [housing, dining];
    return json({
      // 非表示のカテゴリの記録も出る。
      categories: own.map((each) =>
        sampleCategory({ ...each, kind, hidden: each === dining }),
      ),
    });
  };
  before?.(api.routes);
  render(<App />);
  return {
    ...api,
    user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }),
  };
}

const radio = (name: string) => screen.getByRole("radio", { name });
const button = (name: string) => screen.getByRole("button", { name });
const month = (name: string) =>
  screen.findByRole("heading", { level: 1, name });
const summary = () => screen.getByTestId("month-summary").textContent;
const status = () =>
  within(screen.getByRole("main")).getByRole("status").textContent;
// 見出しごとの行の文。
const sections = () =>
  within(screen.getByRole("main"))
    .queryAllByRole("region")
    .map((region) => [
      within(region).getByRole("heading", { level: 2 }).textContent,
      ...within(region)
        .getAllByRole("listitem")
        .map(({ textContent }) => textContent?.replace(/\s+/g, " ").trim()),
    ]);
const url = () => window.location.pathname + window.location.search;
const skipRetries = () => act(() => vi.advanceTimersByTimeAsync(10_000));
// ダブルタップの2回目として無視されない間を空ける。
const waitForNextTap = () => act(() => vi.advanceTimersByTimeAsync(450));

const BREAKDOWN = [["支出", "住居 95% ￥98,000", "外食 5% ￥5,601"]];

test("メニューから開くと、その月のカテゴリ別の金額と合計を出す", async () => {
  const { user } = renderAt("/");
  await month("2027年1月");
  await user.click(screen.getByRole("link", { name: "資産管理" }));

  await waitFor(() => expect(sections()).toEqual(BREAKDOWN));
  expect(url()).toBe("/account-book");
  expect(await month("2027年1月")).toHaveFocus();
  expect(summary()).toBe("支出￥103,601収入￥260,000収支＋￥156,399");
  expect(radio("全体")).toBeChecked();
  expect(radio("カテゴリ別")).toBeChecked();
  expect(screen.getByRole("link", { name: "資産管理" })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("円グラフは、支出を一覧と同じ順に並べ、選んだメンバーの額に合わせる", async () => {
  const slices = () =>
    [...screen.getByTestId("category-chart").querySelectorAll("title")].map(
      ({ textContent }) => textContent,
    );
  const { user } = renderAt("/account-book");
  await waitFor(() => expect(sections()).toEqual(BREAKDOWN));
  expect(slices()).toEqual(["住居 ￥98,000（95%）", "外食 ￥5,601（5%）"]);

  // 一覧と同じ色で、前のものが終わる位置から始める。
  const [first, second] = screen
    .getByTestId("category-chart")
    .querySelectorAll("circle");
  const share = (98_000 / 103_601) * 100;
  expect(first).toHaveClass("stroke-category-blue");
  expect(second).toHaveClass("stroke-category-orange");
  expect(Number(first?.getAttribute("stroke-dashoffset"))).toBeCloseTo(0);
  expect(Number(second?.getAttribute("stroke-dashoffset"))).toBeCloseTo(-share);
  // 隣との間を少し空ける。
  const length = Number.parseFloat(
    first?.getAttribute("stroke-dasharray") ?? "",
  );
  expect(length).toBeLessThan(share);
  expect(length).toBeGreaterThan(share - 1);

  await user.click(radio("たろう"));
  await waitFor(() =>
    expect(slices()).toEqual(["住居 ￥49,000（94%）", "外食 ￥3,101（6%）"]),
  );
});

test.each([
  [9_999_999, null],
  [10_000_000, "118"],
])(
  "円グラフの中の合計は、輪に重なる桁数なら縮める: %i",
  async (amount, width) => {
    renderAt("/account-book", [sampleEntry({ date: "2027-01-10", amount })]);
    const total = await waitFor(() =>
      within(screen.getByTestId("category-chart")).getByText(/^￥[\d,]+$/, {
        selector: "text",
      }),
    );
    expect(total.getAttribute("textLength")).toBe(width);
  },
);

test("収入だけの月は、カテゴリ別には支出がないことを、明細には収入を出す", async () => {
  const { user } = renderAt("/account-book", [pay]);
  await waitFor(() => expect(status()).toBe("この月の支出はありません"));
  expect(screen.queryByTestId("category-chart")).toBeNull();
  expect(screen.getByRole("link", { name: "＋ 支出を追加" })).toBeVisible();

  await user.click(radio("はなこ"));
  await waitFor(() =>
    expect(status()).toBe("この月に、はなこの支出はありません"),
  );
  await user.click(radio("たろう"));
  await waitFor(() =>
    expect(status()).toBe("この月に、たろうの記録はありません"),
  );

  await user.click(radio("全体"));
  await user.click(radio("明細"));
  expect(await screen.findByRole("link", { name: /給与/ })).toBeVisible();
  expect(status()).toBe("");
});

test("メンバーを選ぶと、その人の負担額と受け取った額になる", async () => {
  const { user } = renderAt("/account-book");
  await waitFor(() => expect(sections()).toEqual(BREAKDOWN));
  await user.click(radio("たろう"));

  await waitFor(() =>
    expect(sections()).toEqual([
      ["支出", "住居 94% ￥49,000", "外食 6% ￥3,101"],
    ]),
  );
  expect(summary()).toBe("支出￥52,101収入￥0収支−￥52,101");
  expect(url()).toBe("/account-book?member=m1");
});

test("明細は、収入と支出に分けて新しい日から並べ、同じ日の中はAPIの順のままにする", async () => {
  const { user } = renderAt("/account-book");
  await waitFor(() => expect(sections()).toEqual(BREAKDOWN));
  await user.click(radio("明細"));

  await waitFor(() =>
    expect(sections()).toEqual([
      ["収入", "給与1月25日・はなこが受け取り＋￥260,000"],
      [
        "支出",
        "夕食1月27日・外食・割り勘￥5,001",
        "家賃1月15日・固定費・住居・割り勘￥98,000",
        "コーヒー1月15日・外食・たろう￥600",
      ],
    ]),
  );
  const total = (name: string) =>
    within(screen.getByRole("region", { name })).getByText(/^￥[\d,]+$/, {
      selector: "section > div > p",
    }).textContent;
  expect([total("収入"), total("支出")]).toEqual(["￥260,000", "￥103,601"]);
  expect(url()).toBe("/account-book?tab=entries");
  expect(screen.getByRole("link", { name: /夕食/ })).toHaveAttribute(
    "href",
    `/transactions/${encodeURIComponent("夕食")}/edit`,
  );
  expect(screen.getByRole("link", { name: /家賃/ })).toHaveAttribute(
    "href",
    "/fixed-costs/rent/edit",
  );
});

test("カテゴリを押すとその明細だけになり、「戻る」でカテゴリ別に戻る", async () => {
  const { user } = renderAt("/account-book");
  await waitFor(() => expect(sections()).toEqual(BREAKDOWN));
  await user.click(screen.getByRole("link", { name: /外食/ }));

  await waitFor(() => expect(sections()).toHaveLength(2));
  // 絞り込んだカテゴリの名前は、行に繰り返さない。
  expect(sections()).toEqual([
    ["1月27日(水)", "夕食割り勘￥5,001"],
    ["1月15日(金)", "コーヒーたろう￥600"],
  ]);
  expect(radio("明細")).toBeChecked();
  expect(screen.getByText("合計 ￥5,601")).toBeInTheDocument();
  // 集計欄は、月の全体のまま。
  expect(summary()).toContain("支出￥103,601");
  expect(url()).toBe("/account-book?tab=entries&category=dining");
  // 押した行は消えるので、見出しに移る。
  expect(await month("2027年1月")).toHaveFocus();

  act(() => window.history.back());
  await waitFor(() => expect(sections()).toEqual(BREAKDOWN));
  expect(radio("カテゴリ別")).toBeChecked();
});

test("絞り込みを外すと、すべての明細になる", async () => {
  const { user } = renderAt("/account-book?tab=entries&category=salary");
  await user.click(
    await screen.findByRole("button", { name: "給与の絞り込みを外す" }),
  );

  await waitFor(() => expect(sections()).toHaveLength(2));
  expect(screen.queryByText(/^合計/)).toBeNull();
  expect(url()).toBe("/account-book?tab=entries");
  expect(await month("2027年1月")).toHaveFocus();
});

test("表示を切り替えると、絞り込みを外す", async () => {
  const { user } = renderAt("/account-book?tab=entries&category=salary");
  await screen.findByText("合計 ＋￥260,000");
  await user.click(radio("カテゴリ別"));
  await waitFor(() => expect(sections()).toEqual(BREAKDOWN));
  expect(url()).toBe("/account-book");
  expect(radio("カテゴリ別")).toHaveFocus();

  await user.click(radio("明細"));
  await waitFor(() => expect(sections()).toHaveLength(2));
});

test("月を移っても、メンバー、表示、絞り込みは変わらず、その月にないカテゴリは記録がないことを出す", async () => {
  const { user } = renderAt(
    "/account-book?member=m1&tab=entries&category=dining",
  );
  await screen.findByText("合計 ￥3,101");
  const before = window.history.length;
  await user.click(button("前の月"));

  await month("2026年12月");
  await waitFor(() =>
    expect(status()).toBe("この月に、たろうの「外食」の記録はありません"),
  );
  expect(sections()).toEqual([]);
  expect(radio("たろう")).toBeChecked();
  expect(screen.getByText("合計 ￥0")).toBeInTheDocument();
  expect(summary()).toBe("支出￥4,300収入￥0収支−￥4,300");
  expect(window.history.length).toBe(before);

  await waitForNextTap();
  await user.click(button("外食の絞り込みを外す"));
  await waitFor(() => expect(sections()).toHaveLength(1));
});

test("知らないメンバー、表示、カテゴリは、指定がないものとして扱う", async () => {
  renderAt("/account-book?member=x&tab=entries&category=x");
  await waitFor(() => expect(sections()).toHaveLength(2));
  expect(radio("全体")).toBeChecked();
  expect(screen.queryByRole("button", { name: /絞り込み/ })).toBeNull();
});

test("カテゴリ別では、URLに残ったカテゴリを使わない", async () => {
  renderAt("/account-book?tab=x&category=dining");
  await waitFor(() => expect(sections()).toEqual(BREAKDOWN));
});

test.each([
  ["", "この月の記録はありません"],
  ["&tab=entries", "この月の記録はありません"],
  ["&member=m2", "この月に、はなこの記録はありません"],
])(
  "記録がない月は、そのことと追加のボタンを出す: %s",
  async (search, message) => {
    const { user } = renderAt(`/account-book?month=2027-03${search}`);
    await waitFor(() => expect(status()).toBe(message));
    expect(summary()).toBe("支出￥0収入￥0収支￥0");

    await user.click(screen.getByRole("link", { name: "＋ 支出を追加" }));
    await screen.findByRole("heading", { level: 1, name: "追加" });
    expect(radio("支出")).toBeChecked();
    expect(screen.getByLabelText("日付")).toHaveValue("2027-03-01");
  },
);

test.each([
  ["/account-book?tab=entries", "2027-01-14"],
  ["/account-book?month=2027-01", "2027-01-14"],
  ["/account-book?month=2027-02", "2027-01-14"],
])(
  "メニューの追加は支出になり、取り消すとこの画面に戻る: %s",
  async (path, date) => {
    const { user } = renderAt(path);
    await waitFor(() => expect(status()).not.toBe("読み込み中…"));
    const [add] = screen.getAllByRole("link", { name: "追加" });
    await user.click(add as HTMLElement);

    await screen.findByRole("heading", { level: 1, name: "追加" });
    expect(radio("支出")).toBeChecked();
    expect(screen.getByLabelText("日付")).toHaveValue(date);
    await user.click(button("キャンセル"));
    await screen.findByTestId("month-summary");
    expect(url()).toBe(path);
  },
);

test("明細から編集を開いて閉じると、同じ月、メンバー、絞り込みに戻る", async () => {
  const path =
    "/account-book?month=2027-01&member=m1&tab=entries&category=dining";
  const { user } = renderAt(path, all, (routes) => {
    routes[`GET /api/groups/g1/transactions/${encodeURIComponent("夕食")}`] =
      () => json(sampleExpense({ id: "夕食", note: "夕食" }));
  });
  await user.click(await screen.findByRole("link", { name: /夕食/ }));
  await screen.findByRole("heading", { level: 1, name: "支出を編集" });
  await user.click(button("キャンセル"));

  await screen.findByRole("link", { name: /夕食/ });
  expect(url()).toBe(path);
});

test("読み込めなければ知らせ、もう一度試せる", async () => {
  const { user, routes } = renderAt("/account-book", all, (routes) => {
    routes[ACCOUNT_BOOK] = offline;
  });
  await screen.findByTestId("month-summary");
  expect(status()).toBe("読み込み中…");
  expect(summary()).toBe("支出–収入–収支–");
  await skipRetries();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "サーバーにつながりません",
  );
  expect(status()).toBe("");

  routes[ACCOUNT_BOOK] = () => json({ entries: all });
  await user.click(button("もう一度試す"));
  await waitFor(() => expect(sections()).toEqual(BREAKDOWN));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(await month("2027年1月")).toHaveFocus();
});

test("絞り込むカテゴリの名前を読み込めなければ知らせ、もう一度試せる", async () => {
  let categories: Parameters<typeof renderAt>[2];
  const { user, routes } = renderAt(
    "/account-book?month=2026-12&tab=entries&category=dining",
    all,
    (routes) => {
      const online = routes[CATEGORIES];
      categories = (all) => {
        if (online) all[CATEGORIES] = online;
      };
      routes[CATEGORIES] = offline;
    },
  );
  await skipRetries();
  await screen.findByRole("alert");
  // 絞り込まずに出すと、ほかのカテゴリの記録と見分けられない。
  expect(sections()).toEqual([]);

  categories?.(routes);
  await user.click(button("もう一度試す"));
  await waitFor(() =>
    expect(status()).toBe("この月に「外食」の記録はありません"),
  );
});

test("カテゴリをダブルタップしても、次に出る明細は開かない", async () => {
  renderAt("/account-book");
  await waitFor(() => expect(sections()).toEqual(BREAKDOWN));
  const at = { detail: 1, clientX: 100, clientY: 300 };
  fireEvent.click(screen.getByRole("link", { name: /外食/ }), at);
  const row = await screen.findByRole("link", { name: /夕食/ });
  fireEvent.click(row, at);

  await waitForNextTap();
  expect(url()).toBe("/account-book?tab=entries&category=dining");
});

const back = () => act(() => window.history.back());
const forward = () => act(() => window.history.forward());
const pressDining = async (user: ReturnType<typeof renderAt>["user"]) => {
  await waitForNextTap();
  await user.click(await screen.findByRole("link", { name: /外食/ }));
  await screen.findByText(/^合計/);
  await waitForNextTap();
};

test("カテゴリを押してカテゴリ別を選び直すのを繰り返しても、「戻る」で前の画面に戻る", async () => {
  const { user } = renderAt("/todos");
  await user.click(await screen.findByRole("link", { name: "資産管理" }));
  for (let round = 0; round < 3; round++) {
    await pressDining(user);
    // 続けて選んでも、2つ戻らない。
    await user.dblClick(radio("カテゴリ別"));
    await waitFor(() => expect(sections()).toEqual(BREAKDOWN));
    expect(url()).toBe("/account-book");
  }
  back();
  await screen.findByRole("heading", { level: 1, name: "Todo" });

  // 「進む」で絞り込みに戻っても、同じ内容の履歴は並ばない。
  forward();
  await waitFor(() => expect(sections()).toEqual(BREAKDOWN));
  forward();
  await screen.findByText(/^合計/);
  await user.click(radio("カテゴリ別"));
  await waitFor(() => expect(url()).toBe("/account-book"));
  back();
  await screen.findByRole("heading", { level: 1, name: "Todo" });
});

test("絞り込んだまま月とメンバーを変えてカテゴリ別を選ぶと、変えた月とメンバーで出る", async () => {
  const { user } = renderAt("/todos");
  await user.click(await screen.findByRole("link", { name: "資産管理" }));
  await pressDining(user);
  await user.click(button("前の月"));
  await month("2026年12月");
  await user.click(radio("たろう"));
  await waitFor(() => expect(url()).toContain("member=m1"));
  await user.click(radio("カテゴリ別"));

  await waitFor(() =>
    expect(url()).toBe("/account-book?month=2026-12&member=m1"),
  );
  expect(await month("2026年12月")).toBeInTheDocument();
  expect(sections()).toEqual([["支出", "住居 100% ￥4,300"]]);
  back();
  await screen.findByRole("heading", { level: 1, name: "Todo" });
});

test("押したカテゴリの絞り込みを外しても、同じ内容の履歴は並ばない", async () => {
  const { user } = renderAt("/todos");
  await user.click(await screen.findByRole("link", { name: "資産管理" }));
  await pressDining(user);
  await user.dblClick(button("外食の絞り込みを外す"));
  await waitFor(() => expect(url()).toBe("/account-book?tab=entries"));
  await waitFor(() => expect(sections()).toHaveLength(2));
  expect(await month("2027年1月")).toHaveFocus();

  // 「進む」で絞り込みに戻り、もう一度外しても変わらない。
  forward();
  await screen.findByText(/^合計/);
  await waitForNextTap();
  await user.click(button("外食の絞り込みを外す"));
  await waitFor(() => expect(url()).toBe("/account-book?tab=entries"));
  back();
  await screen.findByRole("heading", { level: 1, name: "Todo" });
});

test("「資産管理」をもう一度押すと、月とメンバーのまま「カテゴリ別」に戻る", async () => {
  const { user } = renderAt(
    "/account-book?month=2026-12&member=m1&tab=entries&category=dining",
  );
  await screen.findByText(/^合計/);
  await user.click(screen.getByRole("link", { name: "資産管理" }));

  await waitFor(() =>
    expect(url()).toBe("/account-book?month=2026-12&member=m1"),
  );
  expect(radio("カテゴリ別")).toBeChecked();
});

test("記録のない収入のカテゴリの合計は、収入の色で出す", async () => {
  renderAt("/account-book?month=2026-12&tab=entries&category=salary");
  expect(await screen.findByText("合計 ￥0")).toHaveClass("text-income");
});

test("ほかの月からの追加で予定とTodoに切り替えると、日付を指定しなかったときと同じになる", async () => {
  const { user } = renderAt("/account-book?month=2027-03");
  await screen.findByRole("link", { name: "＋ 支出を追加" });
  await user.click(screen.getByRole("link", { name: "＋ 支出を追加" }));
  await screen.findByRole("heading", { level: 1, name: "追加" });
  expect(screen.getByLabelText("日付")).toHaveValue("2027-03-01");

  await user.click(radio("予定"));
  expect(await screen.findByLabelText("開始日")).toHaveValue("2027-01-14");
  await user.click(radio("Todo"));
  expect(await screen.findByLabelText("締切日")).toHaveValue("");
  await user.click(radio("収入"));
  expect(await screen.findByLabelText("日付")).toHaveValue("2027-03-01");
});

test("編集に10分かかっても、読み直しを待たずに明細を出す", async () => {
  const { user, routes } = renderAt(
    "/account-book?tab=entries",
    all,
    (routes) => {
      routes[`GET /api/groups/g1/transactions/${encodeURIComponent("夕食")}`] =
        () => json(sampleExpense({ id: "夕食", note: "夕食" }));
    },
  );
  await user.click(await screen.findByRole("link", { name: /夕食/ }));
  await screen.findByRole("heading", { level: 1, name: "支出を編集" });
  routes[ACCOUNT_BOOK] = () => new Promise(() => {});
  await act(() => vi.advanceTimersByTimeAsync(10 * 60_000));
  await user.click(button("キャンセル"));

  await screen.findByTestId("month-summary");
  expect(sections()).toHaveLength(2);
});

test("月の矢印を続けて押すと、押した数だけ移る", async () => {
  renderAt("/account-book");
  await month("2027年1月");
  const previous = button("前の月");
  fireEvent.click(previous);
  fireEvent.click(previous);
  expect(await month("2026年11月")).toBeInTheDocument();
});
