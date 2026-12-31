import type { AccountBookEntry, Event, Todo } from "@lifelog/contract";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  json,
  offline,
  sampleEntry,
  sampleEvent,
  sampleGroup,
  sampleTodo,
  stubSession,
} from "../test-api";
import { App } from "./app";

beforeEach(() => {
  vi.useFakeTimers({
    now: new Date("2027-01-14T12:00:00+09:00"),
    toFake: ["Date", "setTimeout", "clearTimeout"],
    shouldAdvanceTime: true,
    advanceTimeDelta: 20,
  });
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const EVENTS = "GET /api/groups/g1/events/search";
const TODOS = "GET /api/groups/g1/todos/search";
const ENTRIES = "GET /api/groups/g1/account-book/search";
const hospital = { name: "病院", color: "teal" } as const;

type Records = {
  events?: Event[];
  todos?: Todo[];
  entries?: AccountBookEntry[];
};
const dentist: Records = {
  events: [
    sampleEvent({
      title: "歯医者",
      memberId: "m1",
      category: hospital,
      startDate: "2027-01-06",
    }),
    sampleEvent({
      title: "歯の検診",
      startDate: "2025-08-05",
      recurrence: "monthly",
    }),
  ],
  todos: [
    sampleTodo({ id: "t1", title: "歯医者に電話", dueDate: "2027-02-05" }),
    sampleTodo({ title: "歯ブラシを買う" }),
    sampleTodo({
      title: "歯医者を探す",
      completedAt: "2026-12-01T15:30:00.000Z",
    }),
  ],
  entries: [
    sampleEntry({
      note: "歯医者の会計",
      amount: 3900,
      date: "2027-01-06",
      category: { id: "c1", name: "医療", color: "pink" },
    }),
  ],
};

function renderAt(path: string, records: Records = dentist) {
  window.history.pushState(null, "", path);
  const api = stubSession("user1@example.com", sampleGroup);
  // 「歯」があれば見つかり、ほかの言葉では何も見つからない。
  const found = (url: URL) => url.searchParams.get("q")?.includes("歯");
  api.routes[EVENTS] = (_, url) =>
    json({ events: found(url) ? (records.events ?? []) : [] });
  api.routes[TODOS] = (_, url) =>
    json({ todos: found(url) ? (records.todos ?? []) : [] });
  api.routes[ENTRIES] = (_, url) =>
    json({ entries: found(url) ? (records.entries ?? []) : [] });
  render(<App />);
  return {
    ...api,
    user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }),
  };
}

const box = () => screen.findByRole("searchbox", { name: "探す言葉" });
/** 見出しごとの行の文字。 */
const results = () =>
  screen.queryAllByRole("region").map((section) => [
    within(section).getByRole("heading", { level: 2 }).textContent,
    ...within(section)
      .getAllByRole("link")
      .map(({ textContent }) => textContent),
  ]);
const search = () => new URLSearchParams(window.location.search);

test.each([
  ["/", "すべて", null],
  ["/todos", "Todo", "todo"],
  ["/account-book", "家計簿", "account-book"],
])(
  "%sの検索のマークから、「%s」を選んだ状態で開き、入力欄に移る",
  async (path, label, target) => {
    const { user } = renderAt(`${path}?member=m2`);
    const [link] = await screen.findAllByRole("link", { name: "検索" });
    await user.click(link as HTMLElement);

    await waitFor(async () => expect(document.activeElement).toBe(await box()));
    expect(window.location.pathname).toBe("/search");
    expect(search().get("target")).toBe(target);
    expect(search().get("member")).toBeNull();
    const chosen = screen.getByRole<HTMLInputElement>("radio", { name: label });
    expect(chosen.checked).toBe(true);

    await user.click(screen.getByRole("button", { name: "戻る" }));
    await waitFor(() => expect(window.location.pathname).toBe(path));
  },
);

test("言葉を入れると、3種類の記録を日付で分けて出し、件数も出す", async () => {
  const { user } = renderAt("/search");
  await user.type(await box(), "歯");

  await waitFor(() =>
    expect(results()).toEqual([
      [
        "これから",
        "2/5金歯の検診予定・毎月・全員22日後",
        "2/5金歯医者に電話Todo・全員22日後",
      ],
      ["締切なし", "歯ブラシを買うTodo・全員"],
      [
        "これまで",
        "1/6水歯医者予定・病院・たろう8日前",
        "1/6水歯医者の会計支出・医療・たろう￥3,900",
        "1/5火歯の検診予定・毎月・全員9日前",
      ],
      ["2026年", "12/2水歯医者を探す完了したTodo・全員1か月前"],
    ]),
  );
  for (const name of ["すべて 7", "予定 3", "Todo 3", "家計簿 1"]) {
    screen.getByRole("radio", { name });
  }
  expect(search().get("q")).toBe("歯");
});

test("種類を選ぶと、その種類だけを出す", async () => {
  const { user } = renderAt("/search?q=歯");
  await user.click(await screen.findByRole("radio", { name: "家計簿 1" }));
  await waitFor(() =>
    expect(results()).toEqual([
      ["これまで", "1/6水歯医者の会計支出・医療・たろう￥3,900"],
    ]),
  );
  expect(search().get("target")).toBe("account-book");
});

test("入力が止まるまで探さず、確定のキーならすぐに探す", async () => {
  const { user, fetch } = renderAt("/search");
  const words = () =>
    fetch.mock.calls
      .map(([path]) => new URL(path, "http://localhost"))
      .filter(({ pathname }) => pathname.endsWith("/todos/search"))
      .map((url) => url.searchParams.get("q"));
  await user.type(await box(), "歯医者");
  await waitFor(() => expect(words()).toEqual(["歯医者"]));

  await user.type(await box(), "に{Enter}");
  expect(search().get("q")).toBe("歯医者に");
  // 結果が見えるように、キーボードを閉じる。
  expect(document.activeElement).not.toBe(await box());
});

test("最近の検索を新しい順に出し、押すと探し、まとめて消せる", async () => {
  const { user } = renderAt("/search");
  for (const word of ["歯医者", "旅行", "歯医者"]) {
    await user.clear(await box());
    await user.type(await box(), `${word}{Enter}`);
  }
  await user.click(screen.getByRole("button", { name: "言葉を消す" }));
  expect(document.activeElement).toBe(await box());

  const recent = await screen.findByRole("region", { name: "最近の検索" });
  expect(
    within(recent)
      .getAllByRole("listitem")
      .map(({ textContent }) => textContent),
  ).toEqual(["歯医者", "旅行"]);

  await user.click(within(recent).getByRole("button", { name: "歯医者" }));
  await screen.findByRole("region", { name: "これまで" });
  expect((await box()).getAttribute("value")).toBe("歯医者");

  await user.click(screen.getByRole("button", { name: "言葉を消す" }));
  await user.click(await screen.findByRole("button", { name: "消す" }));
  expect(screen.queryByText("最近の検索")).toBeNull();
  expect(screen.queryByRole("listitem", { name: "旅行" })).toBeNull();
});

test("結果を開いて戻ると、言葉と種類が残り、最近の検索にも入る", async () => {
  const { user, routes } = renderAt("/search");
  const [todo] = dentist.todos ?? [];
  routes[`GET /api/groups/g1/todos/${todo?.id}`] = () => json(todo);
  await user.type(await box(), "歯");
  await user.click(await screen.findByRole("radio", { name: "Todo 3" }));
  await user.click(await screen.findByRole("link", { name: /歯医者に電話/ }));
  await screen.findByRole("heading", { level: 1, name: "Todoを編集" });

  await user.click(await screen.findByRole("button", { name: "キャンセル" }));
  await screen.findByRole("region", { name: "これから" });
  expect((await box()).getAttribute("value")).toBe("歯");
  screen.getByRole("radio", { name: "Todo 3", checked: true });
  // 戻ったときは、キーボードを出さない。
  expect(document.activeElement).not.toBe(await box());

  await user.click(screen.getByRole("button", { name: "言葉を消す" }));
  await screen.findByRole("button", { name: "歯" });
});

test("見つからないときは、言葉を入れて知らせる", async () => {
  renderAt("/search?q=ハワイ");
  await screen.findByText("「ハワイ」は見つかりませんでした");
  screen.getByRole("radio", { name: "すべて 0" });
  // 条件で絞っていないので、消すものがない。
  expect(screen.queryByRole("button", { name: "条件を消す" })).toBeNull();
});

test("多いときは100件ずつ出す", async () => {
  const todos = Array.from({ length: 230 }, (_, index) =>
    sampleTodo({ id: `t${index}`, title: `歯${index}` }),
  );
  const { user } = renderAt("/search?q=歯", { todos });
  await screen.findByRole("radio", { name: "すべて 230" });
  const rows = () => screen.getAllByRole("link", { name: /^歯/ });
  expect(rows()).toHaveLength(100);
  await user.click(screen.getByRole("button", { name: "さらに表示" }));
  await waitFor(() => expect(rows()).toHaveLength(200));
  // 続きの先頭に移る。
  expect(document.activeElement).toBe(rows()[100]);
  await user.click(screen.getByRole("button", { name: "さらに表示" }));
  await waitFor(() => expect(rows()).toHaveLength(230));
  expect(screen.queryByRole("button", { name: "さらに表示" })).toBeNull();
});

test("一部を読めなければ、読めたものを出したまま、もう一度試せる", async () => {
  const { user, routes } = renderAt("/");
  const load = routes[TODOS];
  routes[TODOS] = offline;
  await user.click(
    (await screen.findAllByRole("link", { name: "検索" }))[0] as HTMLElement,
  );
  await user.type(await box(), "歯");
  await screen.findByRole("radio", { name: "予定 3" });
  await screen.findByText("サーバーにつながりません", {}, { timeout: 9000 });
  // 数えられない種類の件数は出さない。
  screen.getByRole("radio", { name: "すべて" });

  if (load) routes[TODOS] = load;
  await user.click(screen.getByRole("button", { name: "もう一度試す" }));
  await screen.findByRole("radio", { name: "すべて 7" });
}, 15_000);

test("最近の検索を端末に残せなくても、結果を開ける", async () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("", "QuotaExceededError");
  });
  const { user, routes } = renderAt("/search?q=歯");
  routes["GET /api/groups/g1/todos/t1"] = () => json(dentist.todos?.[0]);
  await user.click(await screen.findByRole("link", { name: /歯医者に電話/ }));
  await screen.findByRole("heading", { level: 1, name: "Todoを編集" });
});
