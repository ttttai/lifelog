import type { Todo } from "@lifelog/contract";
import { focusManager } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  apiError,
  json,
  offline,
  sampleGroup,
  sampleTodo,
  stubSession,
} from "../test-api";
import { findHome } from "../test-home";
import { App } from "./app";

const OPEN = "GET /api/groups/g1/todos/open";
const COMPLETED = "GET /api/groups/g1/todos/completed";
const completion = (id: string) => `PUT /api/groups/g1/todos/${id}/completion`;
const DONE = "2027-01-13T03:00:00.000Z";

const papers = sampleTodo({
  id: "papers",
  title: "書類を提出する",
  dueDate: "2027-01-07",
  memberId: "m1",
});
const rent = sampleTodo({
  id: "rent",
  title: "家賃を振り込む",
  dueDate: "2027-01-14",
  memberId: "m2",
});
const photos = sampleTodo({ id: "photos", title: "写真を整理する" });
const cards = sampleTodo({
  id: "cards",
  title: "年賀状を出す",
  dueDate: "2026-12-30",
  completedAt: DONE,
});

beforeEach(() => {
  // 失敗したときの再試行を待たずに進める。
  vi.useFakeTimers({
    toFake: ["Date", "setTimeout", "clearTimeout"],
    shouldAdvanceTime: true,
    advanceTimeDelta: 20,
  });
  vi.setSystemTime(new Date("2027-01-14T03:00:00Z"));
});

afterEach(() => {
  focusManager.setFocused(undefined);
  vi.useRealTimers();
});

// 完了と取り消しを覚える、小さなサーバー。
function renderAt(path: string, initial: Todo[] = [papers, rent, photos]) {
  window.history.replaceState(null, "", path);
  const api = stubSession("user1@example.com", sampleGroup);
  const server = new Map(initial.map((todo) => [todo.id, todo]));
  const list = (completed: boolean) =>
    [...server.values()].filter(
      ({ completedAt }) => (completedAt !== null) === completed,
    );
  api.routes[OPEN] = () => json({ todos: list(false) });
  api.routes[COMPLETED] = () => json({ todos: list(true), nextCursor: null });
  const complete = (id: string) => (body: unknown) => {
    const { completed } = body as { completed: boolean };
    const todo = {
      ...(server.get(id) as Todo),
      completedAt: completed ? new Date().toISOString() : null,
    };
    server.set(id, todo);
    return json(todo);
  };
  for (const { id } of initial) api.routes[completion(id)] = complete(id);
  render(<App />);
  return {
    ...api,
    server,
    complete,
    user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }),
  };
}

const checkbox = (title: string) =>
  screen.getByRole("checkbox", { name: `${title}を完了にする` });
const findCheckbox = (title: string) =>
  screen.findByRole("checkbox", { name: `${title}を完了にする` });
const queryCheckbox = (title: string) =>
  screen.queryByRole("checkbox", { name: `${title}を完了にする` });
const rows = () =>
  screen.queryAllByRole("listitem").flatMap((item) => {
    return within(item).queryByRole("checkbox") ? [item.textContent] : [];
  });
const headings = () =>
  screen.queryAllByRole("heading", { level: 2 }).map((h) => h.textContent);
const button = (name: string) => screen.getByRole("button", { name });
// 読み上げる知らせ。
const statuses = () =>
  screen.getAllByRole("status").map(({ textContent }) => textContent);
const radio = (name: string) => screen.getByRole("radio", { name });
const menuLink = (name: string) =>
  within(screen.getByRole("navigation", { name: "メニュー" })).getByRole(
    "link",
    { name },
  );
const skipRetries = () => act(() => vi.advanceTimersByTimeAsync(10_000));
const comeBack = () =>
  act(async () => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
const sent = (fetch: ReturnType<typeof renderAt>["fetch"]) =>
  fetch.mock.calls
    .filter(([, init]) => init.method === "PUT")
    .map(([, init]) => JSON.parse(init.body as string).completed);

// 答える時を選べるようにする。
function holdAnswers(handler: (body: unknown) => Response) {
  const waiting: (() => void)[] = [];
  const route = (body: unknown) =>
    new Promise<Response>((resolve) => {
      waiting.push(() => resolve(handler(body)));
    });
  return {
    route,
    count: () => waiting.length,
    answer: () => act(async () => waiting.shift()?.()),
  };
}

test("期限切れ、これから、締切なしに分け、締切と担当者を出す", async () => {
  renderAt("/todos");
  await findCheckbox("書類を提出する");

  expect(headings()).toEqual(["期限切れ", "これから", "締切なし"]);
  expect(rows()).toEqual([
    "書類を提出する1月7日・たろう",
    "家賃を振り込む1月14日・はなこ",
    "写真を整理する全員",
  ]);
});

test("当てはまるもののない見出しは出さない", async () => {
  renderAt("/todos", [photos]);
  await findCheckbox("写真を整理する");

  expect(headings()).toEqual(["締切なし"]);
});

test("1件もなければ、そのことを出す", async () => {
  const { user } = renderAt("/todos", []);
  expect(await screen.findByText("未完了のTodoはありません")).toBeVisible();

  await user.click(radio("完了済み"));

  expect(await screen.findByText("完了済みのTodoはありません")).toBeVisible();
  expect(headings()).toEqual([]);
});

test("メニューから開け、選んだ項目になる", async () => {
  const { user } = renderAt("/");
  await findHome();
  await user.click(menuLink("Todo"));

  expect(
    await screen.findByRole("heading", { level: 1, name: "Todo" }),
  ).toHaveFocus();
  expect(menuLink("Todo")).toHaveAttribute("aria-current", "page");
  expect(menuLink("カレンダー")).not.toHaveAttribute("aria-current");
});

test("メンバーを選ぶと、その人と全員のTodoになる", async () => {
  const { user } = renderAt("/todos");
  await findCheckbox("書類を提出する");
  const depth = window.history.length;

  await user.click(radio("たろう"));
  expect(rows()).toEqual([
    "書類を提出する1月7日・たろう",
    "写真を整理する全員",
  ]);
  expect(window.location.search).toBe("?member=m1");

  await user.click(radio("完了済み"));
  expect(window.location.search).toBe("?member=m1&status=completed");

  await user.click(radio("全体"));
  await user.click(radio("未完了"));
  expect(rows()).toHaveLength(3);
  expect(window.location.search).toBe("");
  expect(window.history.length).toBe(depth);
});

test("知らないmemberとstatusは、ないものとして扱う", async () => {
  renderAt("/todos?member=unknown&status=unknown");
  await findCheckbox("書類を提出する");

  expect(radio("全体")).toBeChecked();
  expect(radio("未完了")).toBeChecked();
  expect(rows()).toHaveLength(3);
});

test("カレンダーで選んだメンバーとは連動しない", async () => {
  const { user } = renderAt("/?month=2027-02&member=m1&view=account-book");
  await findHome();

  await user.click(menuLink("Todo"));
  await findCheckbox("書類を提出する");
  expect(radio("全体")).toBeChecked();

  await user.click(radio("はなこ"));
  expect(rows()).toEqual([
    "家賃を振り込む1月14日・はなこ",
    "写真を整理する全員",
  ]);

  await user.click(menuLink("設定"));
  await screen.findByRole("heading", { name: "設定" });
  await user.click(menuLink("カレンダー"));
  expect(await findHome()).toHaveTextContent("2027年2月");
  expect(radio("たろう")).toBeChecked();
  expect(radio("家計簿")).toBeChecked();
});

test("カレンダーのメンバーは、Todoの画面を読み込み直しても残る", async () => {
  const { user } = renderAt("/todos?member=m2&calendarMember=m1");
  await findCheckbox("家賃を振り込む");
  expect(radio("はなこ")).toBeChecked();
  expect(window.location.search).toBe("?member=m2&calendarMember=m1");

  await user.click(menuLink("カレンダー"));
  await findHome();

  expect(radio("たろう")).toBeChecked();
  expect(window.location.search).toBe("?member=m1");
});

test("チェックすると、答えを待たずに一覧から外れ、元に戻せる", async () => {
  const { user, routes, complete, fetch } = renderAt("/todos");
  const held = holdAnswers(complete("papers"));
  routes[completion("papers")] = held.route;

  await user.click(await findCheckbox("書類を提出する"));

  expect(queryCheckbox("書類を提出する")).not.toBeInTheDocument();
  expect(headings()).toEqual(["これから", "締切なし"]);
  expect(statuses()).toContain("「書類を提出する」を完了にしました");
  expect(button("元に戻す")).toHaveFocus();

  await held.answer();
  await user.click(button("元に戻す"));

  expect(checkbox("書類を提出する")).toHaveFocus();
  expect(checkbox("書類を提出する")).not.toBeChecked();
  expect(
    screen.queryByRole("button", { name: "元に戻す" }),
  ).not.toBeInTheDocument();
  await held.answer();
  expect(checkbox("書類を提出する")).toBeInTheDocument();
  expect(sent(fetch)).toEqual([true, false]);
});

test("続けて押すと、1件ずつ順に送り、最後に押した状態になる", async () => {
  const { user, routes, complete, fetch, server } = renderAt("/todos");
  const held = holdAnswers(complete("papers"));
  routes[completion("papers")] = held.route;

  await user.click(await findCheckbox("書類を提出する"));
  await user.click(button("元に戻す"));
  await user.click(checkbox("書類を提出する"));
  await user.click(button("元に戻す"));

  expect(checkbox("書類を提出する")).toBeInTheDocument();
  // 前の答えが来るまで、次は送らない。
  expect(held.count()).toBe(1);

  // 完了になったという遅い答えや、その間の読み直しで、表示は戻らない。
  await held.answer();
  expect(checkbox("書類を提出する")).toBeInTheDocument();
  expect(server.get("papers")?.completedAt).not.toBeNull();
  await comeBack();
  expect(checkbox("書類を提出する")).toBeInTheDocument();

  await held.answer();
  await comeBack();
  expect(checkbox("書類を提出する")).toBeInTheDocument();
  expect(server.get("papers")?.completedAt).toBeNull();
  // 途中の状態は送らない。
  expect(sent(fetch)).toEqual([true, false]);
});

test("別のTodoは、前の答えを待たずに送る", async () => {
  const { user, routes, complete } = renderAt("/todos");
  const first = holdAnswers(complete("papers"));
  const second = holdAnswers(complete("rent"));
  routes[completion("papers")] = first.route;
  routes[completion("rent")] = second.route;

  await user.click(await findCheckbox("書類を提出する"));
  await user.click(checkbox("家賃を振り込む"));

  expect([first.count(), second.count()]).toEqual([1, 1]);
  await second.answer();
  await waitFor(() => expect(rows()).toEqual(["写真を整理する全員"]));
  expect(statuses()).toContain("「家賃を振り込む」を完了にしました");
  await first.answer();
  expect(rows()).toEqual(["写真を整理する全員"]);
});

test("失敗したら元に戻して理由を出し、もう一度押すとやり直せる", async () => {
  const { user, routes, complete } = renderAt("/todos");
  routes[completion("papers")] = offline;

  await user.click(await findCheckbox("書類を提出する"));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "「書類を提出する」を完了にできませんでした。もう一度お試しください",
  );
  expect(checkbox("書類を提出する")).toHaveFocus();
  expect(checkbox("書類を提出する")).not.toBeChecked();
  expect(
    screen.queryByRole("button", { name: "元に戻す" }),
  ).not.toBeInTheDocument();

  routes[completion("papers")] = complete("papers");
  await user.click(checkbox("書類を提出する"));

  expect(queryCheckbox("書類を提出する")).not.toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(button("元に戻す")).toHaveFocus();
});

test("元に戻すのに失敗したら完了のままにし、フォーカスを失わない", async () => {
  const { user, routes } = renderAt("/todos");
  await user.click(await findCheckbox("書類を提出する"));
  routes[completion("papers")] = offline;

  await user.click(button("元に戻す"));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "「書類を提出する」を未完了に戻せませんでした。もう一度お試しください",
  );
  expect(queryCheckbox("書類を提出する")).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});

test("先に押した分が失敗しても、最後に押した状態が保存できれば理由は出さない", async () => {
  const { user, routes, complete } = renderAt("/todos");
  const lost = holdAnswers(() => apiError("internal_error", 500));
  routes[completion("papers")] = lost.route;
  await user.click(await findCheckbox("書類を提出する"));
  await user.click(button("元に戻す"));
  routes[completion("papers")] = complete("papers");

  await lost.answer();

  await waitFor(() => expect(checkbox("書類を提出する")).toBeInTheDocument());
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("相手が削除していたら、一覧から外してそのことを出す", async () => {
  const { user, routes, server } = renderAt("/todos");
  routes[completion("papers")] = () => {
    server.delete("papers");
    return apiError("not_found", 404);
  };

  await user.click(await findCheckbox("書類を提出する"));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "「書類を提出する」は削除されています",
  );
  expect(rows()).toHaveLength(2);
  expect(document.body).not.toHaveFocus();
});

test("完了にすると、読み込み済みの完了済みの一覧にもすぐに出る", async () => {
  const { user, routes } = renderAt("/todos?status=completed", [papers, cards]);
  await findCheckbox("年賀状を出す");
  await user.click(radio("未完了"));
  await user.click(await findCheckbox("書類を提出する"));
  await waitFor(() => expect(rows()).toEqual([]));
  routes[COMPLETED] = () => new Promise(() => {});

  await user.click(radio("完了済み"));

  expect(rows()).toEqual([
    "書類を提出する1月7日・たろう",
    "年賀状を出す2026年12月30日・全員",
  ]);
  // 同じ画面の中なので、知らせは残る。
  expect(button("元に戻す")).toBeInTheDocument();
});

test("完了済みのチェックを外すと未完了に戻り、取り消せる", async () => {
  const { user } = renderAt("/todos?status=completed", [cards]);
  const checked = await findCheckbox("年賀状を出す");
  expect(headings()).toEqual(["完了済み"]);
  expect(checked).toBeChecked();

  await user.click(checked);

  expect(queryCheckbox("年賀状を出す")).not.toBeInTheDocument();
  expect(statuses()).toContain("「年賀状を出す」を未完了に戻しました");
  await user.click(button("元に戻す"));
  expect(checkbox("年賀状を出す")).toBeChecked();
  expect(checkbox("年賀状を出す")).toHaveFocus();
});

test("知らせは閉じられ、画面を離れても消える", async () => {
  const { user } = renderAt("/todos");
  await user.click(await findCheckbox("書類を提出する"));
  await user.click(button("知らせを閉じる"));
  expect(statuses()).toEqual(["", ""]);
  expect(document.body).not.toHaveFocus();

  await user.click(checkbox("家賃を振り込む"));
  expect(button("元に戻す")).toBeInTheDocument();
  await user.click(menuLink("設定"));
  await screen.findByRole("heading", { name: "設定" });
  await user.click(menuLink("Todo"));
  await findCheckbox("写真を整理する");
  expect(
    screen.queryByRole("button", { name: "元に戻す" }),
  ).not.toBeInTheDocument();
});

test("完了済みの続きは「さらに表示」で読み、読み終わると続きの先頭に移る", async () => {
  const { user, routes } = renderAt("/todos?status=completed", []);
  const next = sampleTodo({ id: "next", title: "大掃除", completedAt: DONE });
  routes[COMPLETED] = (_, url) =>
    url.searchParams.get("cursor") === "a b_1"
      ? json({ todos: [next], nextCursor: null })
      : json({ todos: [cards], nextCursor: "a b_1" });
  await screen.findByRole("button", { name: "さらに表示" });

  await user.click(button("さらに表示"));

  expect(await findCheckbox("大掃除")).toHaveFocus();
  expect(rows()).toHaveLength(2);
  expect(
    screen.queryByRole("button", { name: "さらに表示" }),
  ).not.toBeInTheDocument();
});

test("続きを読めなくても前の分は残り、もう一度試せる", async () => {
  const { user, routes } = renderAt("/todos?status=completed", []);
  const next = sampleTodo({ id: "next", title: "大掃除", completedAt: DONE });
  let broken = true;
  routes[COMPLETED] = (_, url) => {
    if (!url.searchParams.has("cursor")) {
      return json({ todos: [cards], nextCursor: "c" });
    }
    return broken
      ? apiError("internal_error", 500)
      : json({ todos: [next], nextCursor: null });
  };
  await screen.findByRole("button", { name: "さらに表示" });
  await user.click(button("さらに表示"));
  await skipRetries();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "サーバーにつながりません",
  );
  expect(rows()).toHaveLength(1);

  broken = false;
  await user.click(button("もう一度試す"));

  await findCheckbox("大掃除");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("最初の読み込みに失敗したら理由を出し、もう一度試せる", async () => {
  const { user, routes } = renderAt("/todos");
  const recover = routes[OPEN] ?? offline;
  routes[OPEN] = offline;
  await screen.findByRole("heading", { level: 1, name: "Todo" });
  expect(statuses()).toContain("読み込み中…");
  await skipRetries();

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "サーバーにつながりません",
  );
  expect(screen.queryByText("読み込み中…")).not.toBeInTheDocument();
  expect(
    screen.queryByText("未完了のTodoはありません"),
  ).not.toBeInTheDocument();

  routes[OPEN] = recover;
  await user.click(button("もう一度試す"));
  await findCheckbox("書類を提出する");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("読み直しに失敗しても、前に読んだものは残る", async () => {
  const { routes } = renderAt("/todos");
  await findCheckbox("書類を提出する");

  routes[OPEN] = offline;
  await comeBack();
  await skipRetries();

  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(rows()).toHaveLength(3);
});

test("開いたまま日付が変わっても、画面に戻ると今日に合わせて分け直す", async () => {
  renderAt("/todos");
  await findCheckbox("家賃を振り込む");
  expect(headings()).toEqual(["期限切れ", "これから", "締切なし"]);

  // 日本時間の1月15日0時。
  vi.setSystemTime(new Date("2027-01-14T15:00:00Z"));
  await comeBack();

  await waitFor(() => expect(headings()).toEqual(["期限切れ", "締切なし"]));
});

test("グループから外れていたら、はじめの設定になる", async () => {
  const { session, routes } = renderAt("/todos");
  routes[OPEN] = () => {
    session.group = null;
    return apiError("not_found", 404);
  };

  expect(
    await screen.findByRole("button", { name: /グループを作る/ }),
  ).toBeInTheDocument();
});
