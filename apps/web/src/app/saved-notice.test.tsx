import type {
  EventDraft,
  NewRecord,
  TodoDraft,
  TransactionDraft,
} from "@lifelog/contract";
import { focusManager } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  json,
  offline,
  sampleCategory,
  sampleEvent,
  sampleExpense,
  sampleFixedCost,
  sampleGroup,
  sampleIncome,
  sampleRevision,
  sampleTodo,
  stubSession,
} from "../test-api";
import { App } from "./app";

vi.mock("../features/calendar/observe-lanes", () => ({
  observeLanes: (onChange: (lanes: number) => void) => () => onChange(3),
}));

const GROUP = "/api/groups/g1";

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["Date", "setTimeout", "clearTimeout"],
    shouldAdvanceTime: true,
    advanceTimeDelta: 20,
  });
  vi.setSystemTime(new Date("2026-10-14T02:00:00Z"));
});

afterEach(() => {
  focusManager.setFocused(undefined);
  vi.useRealTimers();
});

const trip = sampleEvent({
  id: "trip",
  title: "温泉旅行",
  startDate: "2026-10-20",
});
const papers = sampleTodo({ id: "papers", title: "書類" });
const lunch = sampleExpense({ id: "lunch", date: "2026-10-12" });
const rent = sampleFixedCost({ id: "rent", name: "家賃" });

function renderAt(path: string) {
  window.history.pushState(null, "", path);
  const api = stubSession("user1@example.com", sampleGroup);
  const { routes } = api;
  routes[`GET ${GROUP}/categories`] = (_, url) =>
    json({
      categories: [
        sampleCategory({
          kind: url.searchParams.get("kind") as "expense",
          name: "分類",
        }),
      ],
    });
  routes[`POST ${GROUP}/events`] = (body) =>
    json(sampleEvent(body as NewRecord<EventDraft>), 201);
  routes[`POST ${GROUP}/todos`] = (body) =>
    json(sampleTodo(body as NewRecord<TodoDraft>), 201);
  routes[`POST ${GROUP}/transactions`] = (body) => {
    const draft = body as NewRecord<TransactionDraft>;
    return json(
      draft.kind === "expense" ? sampleExpense(draft) : sampleIncome(draft),
      201,
    );
  };
  routes[`GET ${GROUP}/events/trip`] = () => json(trip);
  routes[`GET ${GROUP}/events/trip/todos`] = () => json({ todos: [] });
  routes[`PUT ${GROUP}/events/trip`] = (body) =>
    json({ ...trip, ...(body as EventDraft), version: 2 });
  routes[`GET ${GROUP}/todos/papers`] = () => json(papers);
  routes[`PUT ${GROUP}/todos/papers`] = (body) =>
    json({ ...papers, ...(body as TodoDraft), version: 2 });
  routes[`GET ${GROUP}/transactions/lunch`] = () => json(lunch);
  routes[`PUT ${GROUP}/transactions/lunch`] = (body) =>
    json({ ...lunch, ...(body as TransactionDraft), version: 2 });
  routes[`DELETE ${GROUP}/transactions/lunch`] = () =>
    new Response(null, { status: 204 });
  routes[`GET ${GROUP}/fixed-costs`] = () => json({ fixedCosts: [rent] });
  routes[`PUT ${GROUP}/fixed-costs/rent`] = () =>
    json({
      ...rent,
      version: 2,
      revisions: [
        sampleRevision({ shares: [{ memberId: "m2", amount: 1000 }] }),
      ],
    });
  render(<App />);
  return {
    ...api,
    user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }),
  };
}
type User = ReturnType<typeof renderAt>["user"];

const field = (name: string) => screen.getByLabelText(name);
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const change = (name: string, value: string) =>
  fireEvent.change(field(name), { target: { value } });
const forgetTap = () => act(() => vi.advanceTimersByTimeAsync(450));

const openAdd = async (user: User, kind?: string) => {
  await user.click(
    (await screen.findAllByRole("link", { name: "追加" }))[0] as HTMLElement,
  );
  await screen.findByRole("heading", { level: 1, name: "追加" });
  if (kind) await user.click(screen.getByRole("radio", { name: kind }));
};
const closed = async () => {
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await forgetTap();
};
const chooseCategory = async (user: User) => {
  await user.click(button(/^カテゴリ: /));
  await user.click(await screen.findByRole("button", { name: "分類" }));
  await closed();
};
const left = () =>
  waitFor(() =>
    expect(screen.queryByRole("button", { name: "保存" })).toBeNull(),
  );
const save = async (user: User) => {
  await user.click(button("保存"));
  await left();
};
const travel = (delta: number) =>
  act(async () => {
    const moved = new Promise((resolve) =>
      window.addEventListener("popstate", resolve, { once: true }),
    );
    window.history.go(delta);
    await moved;
  });

// 読み上げる枠は、画面の外側に1つだけある。
const region = () =>
  document.querySelector("[role=status][aria-live]") as HTMLElement;
/** 見える知らせ。 */
const card = () => document.querySelector<HTMLElement>(".animate-notice");
const expectNotice = async (message: string) => {
  await waitFor(() => expect(region()).toHaveTextContent(message));
  expect(region().textContent).toBe(message);
  expect(card()).toHaveTextContent(message);
  // 2回読み上げない。
  expect(card()).toHaveAttribute("aria-hidden", "true");
};
const expectNoNotice = async () => {
  await act(() => vi.advanceTimersByTimeAsync(300));
  expect(region()).toBeEmptyDOMElement();
  expect(card()).toBeNull();
};

test("家計簿から、ほかの月の支出を追加すると、日付を知らせる", async () => {
  const { user } = renderAt("/account-book");
  await openAdd(user);
  const before = region();
  await user.type(field("金額"), "1200");
  await chooseCategory(user);
  change("日付", "2026-12-05");
  // ほかの知らせと重ならないように、最初から、戻った先の画面の中に出す。
  const shownIn: (Element | null | undefined)[] = [];
  const observer = new MutationObserver(() => {
    if (card()) shownIn.push(card()?.closest("main")?.querySelector("h1"));
  });
  observer.observe(document.body, { childList: true, subtree: true });
  await save(user);

  await expectNotice("2026年12月5日に保存しました");
  observer.disconnect();
  expect(shownIn.map((heading) => heading?.textContent)).not.toContain(
    undefined,
  );
  expect(shownIn[0]).toHaveTextContent("2026年10月");
  expect(region()).toBe(before);

  // jsdomにはAnimationEventがないので、Reactは接頭辞の付いた名前で待つ。
  fireEvent(
    card() as HTMLElement,
    new Event("webkitAnimationEnd", { bubbles: true }),
  );
  await expectNoNotice();
});

test("カレンダーから、日付のないTodoを追加すると、一覧に入ったことを知らせる", async () => {
  const { user } = renderAt("/");
  await openAdd(user, "Todo");
  await user.type(await screen.findByLabelText("タイトル"), "電池を買う");
  await save(user);
  await expectNotice("Todoの一覧に追加しました");
});

test("選んでいるメンバーに出ない予定を追加すると、誰の予定かを知らせる", async () => {
  const { user } = renderAt("/?member=m1");
  await openAdd(user);
  await user.type(field("予定名"), "美容院");
  await user.click(screen.getByRole("radio", { name: "はなこ" }));
  await save(user);
  await expectNotice("はなこの予定として保存しました");
});

test("戻った先に出ていれば、知らせない", async () => {
  const { user } = renderAt("/");
  await openAdd(user);
  await user.type(field("予定名"), "美容院");
  await save(user);
  await expectNoNotice();
});

test("URLを直接開いて保存しても、移った先に出ていなければ知らせる", async () => {
  const { user } = renderAt("/events/new?member=m1");
  await user.type(await screen.findByLabelText("予定名"), "美容院");
  await user.click(screen.getByRole("radio", { name: "はなこ" }));
  await save(user);
  await expectNotice("はなこの予定として保存しました");
});

test("1日の詳細に戻ったら、その中に出し、読み上げの対象から外さない", async () => {
  const { user } = renderAt("/?day=2026-10-14");
  await user.click(
    await screen.findByRole("link", { name: "＋ この日に追加" }),
  );
  await user.type(await screen.findByLabelText("予定名"), "美容院");
  change("開始日", "2026-10-20");
  await save(user);

  await expectNotice("2026年10月20日に保存しました");
  expect(screen.getByRole("dialog")).toContainElement(card());
  expect(region().closest("[aria-hidden=true]")).toBeNull();
});

test("知らせが出ている間に1日の詳細を閉じても、カレンダーの中に出し続ける", async () => {
  const { user } = renderAt("/?day=2026-10-14");
  await user.click(
    await screen.findByRole("link", { name: "＋ この日に追加" }),
  );
  await user.type(await screen.findByLabelText("予定名"), "美容院");
  change("開始日", "2026-10-20");
  await save(user);
  await expectNotice("2026年10月20日に保存しました");

  await user.click(button("閉じる"));
  await closed();
  await expectNotice("2026年10月20日に保存しました");
  expect(screen.getByRole("main")).toContainElement(card());
});

test.each([
  {
    name: "Todo",
    from: "/todos?todoMember=m1",
    open: async (user: User) =>
      user.click(await screen.findByRole("link", { name: /書類/ })),
    edit: (user: User) =>
      user.click(screen.getByRole("radio", { name: "はなこ" })),
    expected: "はなこのTodoとして保存しました",
  },
  {
    name: "支出",
    from: "/account-book?tab=entries",
    open: async (user: User) =>
      user.click(await screen.findByRole("link", { name: /カテゴリ/ })),
    edit: async () => change("日付", "2026-12-05"),
    expected: "2026年12月5日に保存しました",
  },
  {
    name: "固定費",
    from: "/account-book?tab=fixed-costs&member=m1",
    open: async (user: User) =>
      user.click(await screen.findByRole("link", { name: /家賃/ })),
    edit: async () => {},
    expected: "はなこの固定費として保存しました",
  },
])("編集で出なくなっても知らせる: $name", async (each) => {
  const { user, routes } = renderAt(each.from);
  routes[`GET ${GROUP}/todos/open`] = () => json({ todos: [papers] });
  routes[`GET ${GROUP}/account-book`] = () =>
    json({
      entries: [
        {
          ...lunch,
          source: { type: "transaction", id: "lunch" },
          memberId: null,
          splitMethod: "single",
          category: { ...lunch.category, id: "c1" },
        },
      ],
    });
  await each.open(user);
  await screen.findByRole("button", { name: "保存" });
  await each.edit(user);
  await save(user);
  await expectNotice(each.expected);
});

test("予定を編集して予定の画面に戻ったら、知らせない", async () => {
  const { user } = renderAt("/events/trip");
  await user.click(await screen.findByRole("link", { name: "編集" }));
  await screen.findByLabelText("予定名");
  change("開始日", "2026-12-05");
  await save(user);
  await expectNoNotice();
});

test("キャンセルと削除では知らせない", async () => {
  const { user } = renderAt("/transactions/lunch/edit?month=2026-12&member=m2");
  await user.click(await screen.findByRole("button", { name: "支出を削除" }));
  await user.click(await screen.findByRole("button", { name: "削除する" }));
  await left();
  await expectNoNotice();
  await openAdd(user);
  await user.click(button("キャンセル"));
  await left();
  await expectNoNotice();
});

/** 応答を、返した関数を呼ぶまで待たせる。 */
const hold = (routes: ReturnType<typeof renderAt>["routes"], key: string) => {
  const respond = routes[key] ?? offline;
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  routes[key] = async (body, url) => {
    await released;
    return respond(body, url);
  };
  return release;
};

test("保存を待つ間に「進む」で選ぶ画面を開き直しても、戻った先で知らせる", async () => {
  const { user, routes } = renderAt("/account-book");
  await openAdd(user);
  await user.type(field("金額"), "1200");
  await chooseCategory(user);
  change("日付", "2026-12-05");
  const release = hold(routes, `POST ${GROUP}/transactions`);
  await user.click(button("保存"));
  await travel(1);
  await screen.findByRole("dialog");
  release();

  await left();
  await waitFor(() => expect(window.location.pathname).toBe("/account-book"));
  await expectNotice("2026年12月5日に保存しました");
});

test("保存が終わる前に画面を離れていれば、知らせない", async () => {
  const { user, routes } = renderAt("/account-book");
  await openAdd(user, "Todo");
  await user.type(await screen.findByLabelText("タイトル"), "電池を買う");
  const release = hold(routes, `POST ${GROUP}/todos`);
  await user.click(button("保存"));
  await user.click(button("キャンセル"));
  await left();
  release();
  await expectNoNotice();
});

test("ほかの画面に移ると消え、戻っても出ない", async () => {
  const { user } = renderAt("/");
  await openAdd(user, "Todo");
  await user.type(await screen.findByLabelText("タイトル"), "電池を買う");
  await save(user);
  await expectNotice("Todoの一覧に追加しました");

  await user.click(screen.getByRole("link", { name: "設定" }));
  await screen.findByRole("heading", { level: 1, name: "設定" });
  await expectNoNotice();
  await travel(-1);
  await expectNoNotice();
});

test("別の人がログインしたら、前の人の知らせは残らない", async () => {
  const { user, session } = renderAt("/?member=m1");
  await openAdd(user);
  await user.type(field("予定名"), "美容院");
  await user.click(screen.getByRole("radio", { name: "はなこ" }));
  await save(user);
  await expectNotice("はなこの予定として保存しました");

  session.email = undefined;
  await act(async () => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
  await screen.findByText(/期限が切れました/);
  await user.click(
    await screen.findByRole("button", { name: /user2@example.com/ }),
  );
  await waitFor(() =>
    expect(screen.queryByText(/期限が切れました/)).toBeNull(),
  );
  await screen.findByRole("heading", { level: 1, name: "2026年10月" });
  await expectNoNotice();
});
