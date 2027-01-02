import type {
  AccountBookEntry,
  Category,
  TransactionDraft,
} from "@lifelog/contract";
import { focusManager, onlineManager } from "@tanstack/react-query";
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
  sampleEvent,
  sampleExpense,
  sampleGroup,
  sampleTodo,
  stubSession,
} from "../test-api";
import { findHome } from "../test-home";
import { App } from "./app";

vi.mock("../features/calendar/observe-lanes", () => ({
  observeLanes: (onChange: (lanes: number) => void) => () => onChange(3),
}));

const ACCOUNT_BOOK = "GET /api/groups/g1/account-book";

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["Date", "setTimeout", "clearTimeout"],
    shouldAdvanceTime: true,
    advanceTimeDelta: 20,
  });
  vi.setSystemTime(new Date("2027-01-14T03:00:00Z"));
});

afterEach(() => {
  focusManager.setFocused(undefined);
  onlineManager.setOnline(true);
  vi.useRealTimers();
});

const lodging = { id: "lodging", name: "宿泊費", color: "blue" } as const;
const food: Category = sampleCategory({
  id: "food",
  kind: "expense",
  name: "食費",
  color: "orange",
});
const half = (amount: number) => [
  { memberId: "m1", amount: Math.ceil(amount / 2) },
  { memberId: "m2", amount: Math.floor(amount / 2) },
];
const inn = sampleEntry({
  source: { type: "transaction", id: "inn" },
  date: "2027-01-22",
  amount: 36_000,
  category: lodging,
  splitMethod: "half",
  shares: half(36_000),
});
const lunch = sampleEntry({
  source: { type: "transaction", id: "lunch" },
  date: "2027-01-22",
  amount: 6600,
  category: food,
  splitMethod: "custom",
  shares: [
    { memberId: "m1", amount: 6600 },
    { memberId: "m2", amount: 0 },
  ],
  note: "昼食\n駅前の店",
});
const gift = sampleEntry({
  source: { type: "transaction", id: "gift" },
  date: "2027-01-22",
  amount: 3000,
  category: food,
  shares: [
    { memberId: "m1", amount: 0 },
    { memberId: "m2", amount: 3000 },
  ],
  note: "おみやげ",
});
// 相手が参加する前の記録には、相手の負担額がない。
const before = sampleEntry({
  source: { type: "transaction", id: "before" },
  date: "2027-01-22",
  amount: 500,
  category: food,
  shares: [{ memberId: "m1", amount: 500 }],
  note: "切符",
});
const rent = sampleEntry({
  source: { type: "fixedCost", id: "rent", name: "駐車場" },
  date: "2027-01-22",
  amount: 9001,
  category: lodging,
  splitMethod: "half",
  shares: half(9001),
});
const salary = sampleEntry({
  source: { type: "transaction", id: "salary" },
  kind: "income",
  date: "2027-01-22",
  amount: 260_000,
  memberId: "m2",
  category: { id: "salary", name: "給与", color: "teal" },
  splitMethod: null,
  shares: [],
});
const december = sampleEntry({
  source: { type: "transaction", id: "december" },
  date: "2026-12-31",
  amount: 4300,
  category: food,
});
const all = [december, rent, inn, lunch, gift, before, salary];

// 期間で絞り込む、小さなサーバー。
function renderAt(
  path: string,
  initial: AccountBookEntry[] = all,
  before?: (routes: ReturnType<typeof stubSession>["routes"]) => void,
) {
  window.history.pushState(null, "", path);
  const api = stubSession("user1@example.com", sampleGroup);
  const server = { entries: initial };
  api.routes[ACCOUNT_BOOK] = (_, url) => {
    const [from = "", to = ""] = ["from", "to"].map((key) =>
      url.searchParams.get(key),
    ) as string[];
    return json({
      entries: server.entries.filter(({ date }) => date >= from && date <= to),
    });
  };
  before?.(api.routes);
  render(<App />);
  return {
    ...api,
    server,
    user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }),
    requests: () =>
      api.fetch.mock.calls
        .map(([path]) => path)
        .filter((path) => path.includes("/account-book?")),
  };
}

const dayButton = (date: string) => {
  const button = document
    .querySelector(`time[datetime="${date}"]`)
    ?.closest("button");
  if (!button) throw new Error(`マスがありません: ${date}`);
  return button;
};
const shown = (date: string) =>
  within(dayButton(date))
    .queryAllByTestId("calendar-amount")
    .map(({ textContent }) => textContent);
const summary = () => screen.getByTestId("month-summary").textContent;
const radio = (name: string) => screen.getByRole("radio", { name });
const button = (name: string) => screen.getByRole("button", { name });
const findSheet = () => screen.findByRole("dialog");
const rows = () =>
  within(screen.getByRole("dialog"))
    .queryAllByRole("listitem")
    .map((item) => [...item.querySelectorAll("p")].map((p) => p.textContent));
const sections = () =>
  within(screen.getByRole("dialog"))
    .queryAllByRole("heading", { level: 3 })
    .map(({ textContent }) => textContent);
const status = () =>
  within(screen.getByRole("dialog")).getByRole("status").textContent;
const skipRetries = () => act(() => vi.advanceTimersByTimeAsync(10_000));

test("家計簿では、日ごとの支出と収入と月の合計を出す", async () => {
  renderAt("/?view=account-book");

  await waitFor(() =>
    expect(shown("2027-01-22")).toEqual(["55,101", "+260,000"]),
  );
  // 前の月の日付にも出すが、月の合計には入れない。
  expect(shown("2026-12-31")).toEqual(["4,300"]);
  expect(shown("2027-01-23")).toEqual([]);
  expect(summary()).toBe("支出￥55,101収入￥260,000収支＋￥204,899");
  expect(dayButton("2027-01-22")).toHaveAccessibleName(
    "1月22日 金曜日、支出￥55,101、収入￥260,000",
  );
  expect(dayButton("2027-01-23")).toHaveAccessibleName("1月23日 土曜日");
});

test("前後の月の日付の金額だけを薄くする", async () => {
  renderAt("/?view=account-book");
  await waitFor(() => expect(shown("2027-01-22")).toHaveLength(2));

  const faint = (date: string) =>
    dayButton(date)
      .querySelector("[data-testid=calendar-amount]")
      ?.closest(".opacity-80");
  expect(faint("2026-12-31")).toBeInTheDocument();
  expect(faint("2027-01-22")).toBeNull();
});

test.each([
  ["画面に戻る", (on: boolean) => focusManager.setFocused(on)],
  ["通信が戻る", (on: boolean) => onlineManager.setOnline(on)],
])("最初の読み込みに失敗した月も、%sと読み直す", async (_, set) => {
  const { routes } = renderAt("/?view=account-book", all, (routes) => {
    routes[ACCOUNT_BOOK] = offline;
  });
  await findHome();
  await skipRetries();
  expect(await screen.findByRole("alert")).toBeInTheDocument();

  routes[ACCOUNT_BOOK] = () => json({ entries: [inn] });
  await act(async () => {
    set(false);
    set(true);
  });

  await waitFor(() => expect(shown("2027-01-22")).toEqual(["36,000"]));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("メンバーを選ぶと、負担額と本人の収入になる", async () => {
  const { user, requests } = renderAt("/?view=account-book");
  await waitFor(() => expect(shown("2027-01-22")).toHaveLength(2));
  const count = requests().length;

  await user.click(radio("たろう"));
  expect(shown("2027-01-22")).toEqual(["29,601"]);
  expect(summary()).toBe("支出￥29,601収入￥0収支−￥29,601");
  await user.click(radio("はなこ"));
  expect(shown("2027-01-22")).toEqual(["25,500", "+260,000"]);
  // 相手だけが負担していない日は、何も出さない。
  expect(shown("2026-12-31")).toEqual([]);

  expect(requests()).toHaveLength(count);
});

test("大きな金額を省略しても、読み上げでは正確に伝える", async () => {
  renderAt("/?view=account-book", [{ ...inn, amount: 99_999_999 }]);

  await waitFor(() =>
    expect(dayButton("2027-01-22")).toHaveAccessibleName(
      "1月22日 金曜日、支出￥99,999,999",
    ),
  );
  expect(shown("2027-01-22")[0]).toContain("9,999万");
});

test("予定の表示では、日付を開くまで家計簿を読まず、マスにも出さない", async () => {
  const { user, requests } = renderAt("/");
  await waitFor(() => expect(summary()).toContain("予定0件"));
  expect(requests()).toEqual([]);

  await user.click(dayButton("2027-01-22"));
  await waitFor(() => expect(sections()).toEqual(["支出", "収入"]));
  // 開いた日のために、その月だけを読む。
  expect(requests()).toEqual([
    "/api/groups/g1/account-book?from=2026-12-27&to=2027-02-06",
  ]);
  expect(shown("2027-01-22")).toEqual([]);
  expect(dayButton("2027-01-22")).toHaveAccessibleName("1月22日 金曜日");
});

test("家計簿では、前後の月も先に読む", async () => {
  const { requests } = renderAt("/?view=account-book");

  await waitFor(() => expect(requests()).toHaveLength(3));
  expect(new Set(requests()).size).toBe(3);
});

test.each(["/?day=2027-01-22", "/?view=account-book&day=2027-01-22"])(
  "1日の詳細に、予定、Todo、支出、収入の順でまとめて出す: %s",
  async (path) => {
    renderAt(path, all, (routes) => {
      routes["GET /api/groups/g1/events"] = () =>
        json({
          events: [sampleEvent({ title: "旅行", startDate: "2027-01-22" })],
        });
      routes["GET /api/groups/g1/todos/due"] = () =>
        json({
          todos: [sampleTodo({ title: "宿に連絡", dueDate: "2027-01-22" })],
        });
    });

    await findSheet();
    await waitFor(() =>
      expect(sections()).toEqual(["予定", "Todo", "支出", "収入"]),
    );
    expect(rows().slice(2)).toEqual([
      ["駐車場", "固定費・宿泊費・割り勘", "￥9,001"],
      ["宿泊費", "割り勘", "￥36,000"],
      ["昼食", "食費・カスタム", "￥6,600"],
      ["おみやげ", "食費・はなこ", "￥3,000"],
      ["切符", "食費・たろう", "￥500"],
      ["給与", "はなこが受け取り", "＋￥260,000"],
    ]);
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText("支出 ￥55,101")).toBeInTheDocument();
    expect(dialog.getByText("収入 ￥260,000")).toBeInTheDocument();
    expect(
      dialog.getByRole("link", { name: /駐車場/ }).getAttribute("href"),
    ).toMatch(/^\/fixed-costs\/rent\/edit(\?view=account-book)?$/);
    // 行の印は、カテゴリの色にする。
    expect(
      dialog
        .getByRole("link", { name: /昼食/ })
        .querySelector(".bg-category-orange"),
    ).not.toBeNull();
  },
);

test("メンバーを選ぶと行も負担額になり、負担が0円の支出と相手の収入は出さない", async () => {
  const { user } = renderAt("/?member=m2&day=2027-01-22");
  await waitFor(() => expect(rows()).toHaveLength(4));

  expect(rows()).toEqual([
    ["駐車場", "固定費・宿泊費・割り勘", "￥4,500"],
    ["宿泊費", "割り勘", "￥18,000"],
    ["おみやげ", "食費・はなこ", "￥3,000"],
    ["給与", "はなこが受け取り", "＋￥260,000"],
  ]);
  expect(screen.getByText("支出 ￥25,500")).toBeInTheDocument();

  await user.keyboard("{Escape}");
  await user.click(radio("たろう"));
  await user.click(dayButton("2027-01-22"));
  await waitFor(() => expect(sections()).toEqual(["支出"]));
  expect(rows().map(([title]) => title)).toEqual([
    "駐車場",
    "宿泊費",
    "昼食",
    "切符",
  ]);
  expect(
    within(screen.getByRole("dialog")).queryByText(/^収入 /),
  ).not.toBeInTheDocument();
});

test("行を押すと編集に進み、キャンセルすると詳細に戻る", async () => {
  const { user } = renderAt("/?month=2027-01", all, (routes) => {
    routes["GET /api/groups/g1/transactions/lunch"] = () =>
      json(sampleExpense({ id: "lunch", amount: 6600, date: "2027-01-22" }));
  });
  await findHome();
  await user.click(dayButton("2027-01-22"));
  await user.click(await screen.findByRole("link", { name: /昼食/ }));

  await screen.findByRole("heading", { level: 1, name: "支出を編集" });
  await user.click(button("キャンセル"));

  await findSheet();
  expect(window.location.search).toBe("?month=2027-01&day=2027-01-22");
});

test("記録がない日は、そう伝える", async () => {
  renderAt("/?day=2027-01-12");

  await findSheet();
  await waitFor(() =>
    expect(status()).toBe("予定もTodoも家計簿の記録もありません"),
  );
});

test("家計簿を読めなければ、マスの上とシートの中で、もう一度試せる", async () => {
  const { user, routes, requests } = renderAt(
    "/?view=account-book",
    all,
    (routes) => {
      routes[ACCOUNT_BOOK] = offline;
    },
  );
  await findHome();
  expect(summary()).toBe("支出–収入–収支–");
  await skipRetries();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "サーバーにつながりません",
  );
  expect(summary()).toBe("支出–収入–収支–");

  await user.click(dayButton("2027-01-22"));
  await findSheet();
  await skipRetries();
  await waitFor(() => expect(status()).toBe("家計簿を読み込めませんでした"));
  const count = requests().length;
  routes[ACCOUNT_BOOK] = () => json({ entries: all });
  await user.click(button("もう一度試す"));

  await waitFor(() => expect(sections()).toEqual(["支出", "収入"]));
  expect(requests()).toHaveLength(count + 1);
  await user.keyboard("{Escape}");
  await waitFor(() =>
    expect(shown("2027-01-22")).toEqual(["55,101", "+260,000"]),
  );
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("予定が読めなくても、家計簿の表示では知らせない", async () => {
  renderAt("/?view=account-book", all, (routes) => {
    routes["GET /api/groups/g1/events"] = offline;
  });
  await waitFor(() => expect(shown("2027-01-22")).toHaveLength(2));
  await skipRetries();

  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test.each([
  ["「この日に追加」", "/?view=account-book&day=2027-01-22", "2027-01-22"],
  ["メニューの「追加」", "/?view=account-book", "2027-01-14"],
])("家計簿では、%sで支出の追加を開く", async (_, path, day) => {
  const { user } = renderAt(path);
  await user.click(
    path.includes("day")
      ? await screen.findByRole("link", { name: "＋ この日に追加" })
      : ((
          await screen.findAllByRole("link", { name: "追加" })
        )[0] as HTMLElement),
  );

  await screen.findByRole("heading", { level: 1, name: "追加" });
  expect(radio("支出")).toBeChecked();
  expect(screen.getByLabelText("日付")).toHaveValue(day);
});

test("予定の表示では、「この日に追加」で予定の追加を開く", async () => {
  const { user } = renderAt("/?day=2027-01-22");
  await user.click(
    await screen.findByRole("link", { name: "＋ この日に追加" }),
  );

  await screen.findByRole("heading", { level: 1, name: "追加" });
  expect(radio("予定")).toBeChecked();
});

test("家計簿の表示がほかの画面のURLに残っていても、「追加」で予定の追加を開く", async () => {
  const { user } = renderAt("/settings?view=account-book");
  await screen.findByRole("heading", { level: 1, name: "設定" });
  await user.click(
    screen.getAllByRole("link", { name: "追加" })[0] as HTMLElement,
  );

  await screen.findByRole("heading", { level: 1, name: "追加" });
  expect(radio("予定")).toBeChecked();
});

test("支出を保存すると、詳細とマスと月の合計にすぐ反映する", async () => {
  const { user, server } = renderAt(
    "/?view=account-book&month=2027-01",
    [december],
    (routes) => {
      routes["GET /api/groups/g1/categories/frequent"] = () =>
        json({ categories: [food] });
      routes["POST /api/groups/g1/transactions"] = (body) => {
        const { amount, date } = body as TransactionDraft;
        const saved = sampleExpense({ id: "new", amount, date });
        server.entries = [
          ...server.entries,
          sampleEntry({
            source: { type: "transaction", id: "new" },
            amount,
            date,
            category: food,
          }),
        ];
        return json(saved, 201);
      };
    },
  );
  await waitFor(() => expect(summary()).toContain("支出￥0"));
  await user.click(dayButton("2027-01-20"));
  await user.click(
    await screen.findByRole("link", { name: "＋ この日に追加" }),
  );
  await user.type(await screen.findByLabelText("金額"), "5000");
  await user.click(await screen.findByRole("radio", { name: "食費" }));
  await user.click(button("保存"));

  await findSheet();
  await waitFor(() => expect(rows()).toEqual([["食費", "たろう", "￥5,000"]]));
  fireEvent.keyDown(document, { key: "Escape" });
  await waitFor(() => expect(shown("2027-01-20")).toEqual(["5,000"]));
  expect(summary()).toBe("支出￥5,000収入￥0収支−￥5,000");
});

const iconsOf = (link: HTMLElement) =>
  [...link.querySelectorAll("svg")].map((icon) =>
    [...icon.classList]
      .find((name) => name.startsWith("lucide-"))
      ?.replace("lucide-", ""),
  );

test("カレンダーを開いている間は、メニューの左端を押すたびに、予定と家計簿が切り替わる", async () => {
  const { user } = renderAt("/?month=2027-01&member=user1");
  await findHome();
  const historyLength = window.history.length;
  // 今の表示ではなく、押すと切り替わる先を出す。
  const link = screen.getByRole("link", { name: "家計簿" });
  expect(link).toHaveAttribute("aria-current", "page");
  expect(link).toHaveAccessibleDescription(
    "押すと家計簿の表示に切り替わります",
  );
  expect(iconsOf(link)).toEqual(["piggy-bank", "arrow-left-right"]);

  await user.click(link);

  await waitFor(() => expect(radio("家計簿")).toBeChecked());
  expect(window.location.search).toBe(
    "?view=account-book&month=2027-01&member=user1",
  );
  expect(link).toHaveFocus();
  expect(link).toHaveAccessibleName("カレンダー");
  expect(link).toHaveAccessibleDescription(
    "押すとカレンダーの表示に切り替わります",
  );
  expect(iconsOf(link)).toEqual(["calendar", "arrow-left-right"]);

  await user.click(link);

  await waitFor(() => expect(radio("カレンダー")).toBeChecked());
  expect(window.location.search).toBe("?month=2027-01&member=user1");
  expect(link).toHaveAccessibleName("家計簿");
  // 戻るボタンで、切り替えをたどらない。
  expect(window.history.length).toBe(historyLength);
});

test("ほかの画面では、メニューの左端は「カレンダー」で、押すと予定の表示を開く", async () => {
  const { user } = renderAt("/settings");
  await screen.findByRole("heading", { name: "設定" });
  const link = screen.getByRole("link", { name: "カレンダー" });
  expect(link).not.toHaveAccessibleDescription();
  expect(iconsOf(link)).toEqual(["calendar"]);

  await user.click(link);

  await findHome();
  expect(radio("カレンダー")).toBeChecked();
});
