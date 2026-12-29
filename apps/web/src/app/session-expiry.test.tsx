import type { EventDraft, Group } from "@lifelog/contract";
import { focusManager } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { afterEach, expect, test } from "vitest";
import {
  apiError,
  json,
  sampleCategory,
  sampleEvent,
  sampleGroup,
  stubSession,
} from "../test-api";
import { App } from "./app";

const EVENTS = "/api/groups/g1/events";
const CATEGORIES = "/api/groups/g1/categories";
const EXPIRED = "ログインの期限が切れました。入力中の内容は残っています";

afterEach(() => {
  focusManager.setFocused(undefined);
});

function renderAt(path: string, group: Group | null = sampleGroup) {
  window.history.pushState(null, "", path);
  const api = stubSession("user1@example.com", group);
  const { session, routes } = api;
  const signedIn = (respond: (body: unknown) => Response) => (body: unknown) =>
    session.email ? respond(body) : apiError("unauthenticated", 401);
  const trip = sampleEvent({ id: "trip", title: "温泉旅行" });
  routes[`GET ${EVENTS}`] = signedIn(() => json({ events: [trip] }));
  routes[`GET ${EVENTS}/trip`] = signedIn(() => json(trip));
  routes[`GET ${EVENTS}/trip/todos`] = signedIn(() => json({ todos: [] }));
  routes[`DELETE ${EVENTS}/trip`] = signedIn(
    () => new Response(null, { status: 204 }),
  );
  routes[`POST ${EVENTS}`] = signedIn((body) =>
    json(sampleEvent({ ...(body as EventDraft), id: "new" }), 201),
  );
  routes[`GET ${CATEGORIES}`] = signedIn(() =>
    json({
      categories: [
        sampleCategory({ id: "travel", name: "旅行" }),
        sampleCategory({ id: "work", name: "仕事" }),
      ],
    }),
  );
  routes["PUT /api/groups/g1/categories/travel/visibility"] = signedIn(() =>
    json(sampleCategory({ id: "travel", name: "旅行", hidden: true })),
  );
  routes["PUT /api/groups/g1/categories/work/visibility"] = signedIn(() =>
    json(sampleCategory({ id: "work", name: "仕事", hidden: true })),
  );
  const logIn = routes["POST /api/local-login"];
  routes["POST /api/local-login"] = (body, url) => {
    // 同じグループの、もう一人。
    const { email } = body as { email: string };
    const myMemberId = email === "user1@example.com" ? "m1" : "m2";
    session.group = session.group && { ...sampleGroup, myMemberId };
    return logIn?.(body, url) ?? apiError("not_found", 404);
  };
  render(<App />);
  return {
    ...api,
    user: userEvent.setup(),
    count: (method: string, path: RegExp) =>
      api.fetch.mock.calls.filter(
        ([url, init]) => init.method === method && path.test(url),
      ).length,
    sent: () =>
      api.fetch.mock.calls
        .filter(([path, { method }]) => path === EVENTS && method === "POST")
        .map(([, init]) => JSON.parse(init.body as string)),
  };
}

const focused = () => document.activeElement as HTMLElement;
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const loginButton = (email = "user1@example.com") =>
  screen.findByRole("button", { name: new RegExp(email) });
const loginScreen = () => screen.findByRole("dialog", { name: "LifeLog" });
// jsdomではどこを押しても同じ場所になるので、次に押すものがダブルタップの2回目にならないようにする。
const forgetTap = () => window.dispatchEvent(new MouseEvent("click"));
const loginClosed = async () => {
  await waitFor(() =>
    expect(screen.queryByText(/期限が切れました/)).not.toBeInTheDocument(),
  );
  forgetTap();
};

/** 切れてから、ウィンドウに戻る。 */
const expire = async (session: { email?: string }) => {
  session.email = undefined;
  await act(async () => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
  await screen.findByText(/期限が切れました/);
};

test("保存したときに切れていたら、同じ人がログインすると、入力を残したまま保存し直せる", async () => {
  const { session, user, sent } = renderAt("/events/new?day=2027-01-20");
  const title = await screen.findByLabelText("予定名");
  await user.type(title, "健診");
  await user.type(screen.getByLabelText("メモ"), "保険証を持っていく");
  session.email = undefined;
  await user.click(button("保存"));

  const login = await loginScreen();
  expect(login).toHaveAccessibleDescription(EXPIRED);
  await waitFor(() =>
    expect(
      within(login).getByRole("heading", { level: 1, name: "LifeLog" }),
    ).toHaveFocus(),
  );
  expect(title).toBeInTheDocument();
  expect(title.closest("[inert]")).not.toBeNull();
  expect(screen.queryByRole("button", { name: "保存" })).toBeNull();

  await user.click(await loginButton());
  await loginClosed();

  // 送り直すかどうかは、利用者が決める。
  expect(sent()).toHaveLength(1);
  expect(title).toBeInTheDocument();
  expect(title.closest("[inert]")).toBeNull();
  expect(title).toHaveValue("健診");
  expect(screen.getByLabelText("メモ")).toHaveValue("保険証を持っていく");
  expect(screen.getByRole("alert")).toHaveTextContent("保存できませんでした");
  await waitFor(() => expect(button("保存")).toHaveFocus());

  await user.click(button("保存"));
  await waitFor(() => expect(sent()).toHaveLength(2));
  expect(sent()[1]).toMatchObject({
    // 切れる前に保存が済んでいても、重複しない。
    id: sent()[0].id,
    title: "健診",
    note: "保険証を持っていく",
  });
});

test("保存したときに切れて、別の人がログインしたら、前の人と違うidで保存する", async () => {
  const { session, user, sent } = renderAt("/events/new?day=2027-01-20");
  await user.type(await screen.findByLabelText("予定名"), "健診");
  session.email = undefined;
  await user.click(button("保存"));
  await loginScreen();
  await user.click(await loginButton("user2@example.com"));
  await loginClosed();

  await user.type(await screen.findByLabelText("予定名"), "旅行");
  await user.click(button("保存"));
  await waitFor(() => expect(sent()).toHaveLength(2));
  expect(sent()[1].title).toBe("旅行");
  expect(sent()[1].id).not.toBe(sent()[0].id);
});

const historyState = () => JSON.stringify(window.history.state);

/** 種類を切り替えると、入力は切り替えた先に引き継がれる。 */
const typeAndSwitch = async (user: UserEvent) => {
  await user.type(await screen.findByLabelText("予定名"), "内緒の予定");
  await user.click(screen.getByRole("radio", { name: "Todo" }));
  expect(await screen.findByLabelText("タイトル")).toHaveValue("内緒の予定");
  expect(historyState()).not.toContain("内緒の予定");
};
const goBack = () => act(async () => window.history.back());

test("切れた後に別の人がログインしたら、前の人の入力は、画面にも履歴にも残らない", async () => {
  const { session, user } = renderAt("/events/new?day=2027-01-20");
  await typeAndSwitch(user);
  await expire(session);

  await user.click(await loginButton("user2@example.com"));
  await loginClosed();

  expect(historyState()).not.toContain("内緒の予定");
  expect(await screen.findByLabelText("タイトル")).toHaveValue("");
  await user.click(screen.getByRole("radio", { name: "予定" }));
  expect(await screen.findByLabelText("予定名")).toHaveValue("");
});

test("別の人がログインした後に「戻る」で開いても、前の人の入力は残らない", async () => {
  const { session, user } = renderAt("/events/new?day=2027-01-20");
  await typeAndSwitch(user);
  await user.click(screen.getByRole("link", { name: "設定" }));
  await screen.findByRole("heading", { level: 1, name: "設定" });
  await expire(session);
  await user.click(await loginButton("user2@example.com"));
  await loginClosed();
  await screen.findByRole("heading", { level: 1, name: "設定" });

  await goBack();

  expect(await screen.findByLabelText("タイトル")).toHaveValue("");
  expect(historyState()).not.toContain("内緒の予定");
});

test("自分でログアウトしたら、同じ人がログインして「戻る」で開いても、入力は残らない", async () => {
  const { user } = renderAt("/events/new?day=2027-01-20");
  await typeAndSwitch(user);
  await user.click(screen.getByRole("link", { name: "設定" }));
  await user.click(await screen.findByRole("button", { name: "ログアウト" }));
  await user.click(await loginButton());
  await screen.findByRole("heading", { level: 1, name: "設定" });

  await goBack();

  expect(await screen.findByLabelText("タイトル")).toHaveValue("");
  expect(historyState()).not.toContain("内緒の予定");
});

const VISIBILITY = /visibility$/;

/** 2つ続けて非表示にし、1つ目の答えを待つ間、2つ目を待たせる。 */
async function queueTwoChanges({ user, routes }: ReturnType<typeof renderAt>) {
  let answer: () => void = () => {};
  const path = "PUT /api/groups/g1/categories/travel/visibility";
  const respond = routes[path];
  routes[path] = async (body, url) => {
    await new Promise<void>((resolve) => {
      answer = resolve;
    });
    return respond?.(body, url) ?? apiError("not_found", 404);
  };
  await user.click(
    await screen.findByRole("button", { name: "旅行を非表示にする" }),
  );
  // 続けて同じ場所を押すとダブルタップとして扱われるので、キーボードで押す。
  button("仕事を非表示にする").focus();
  await user.keyboard("{Enter}");
  // 表示は、待たせている分もすぐに変わる。
  await screen.findByRole("button", { name: "仕事を表示する" });
  return () =>
    act(async () => {
      answer();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
}

/** 待たせている変更があると、ウィンドウに戻っても読み直さないので、ほかの一覧を開いて切れたとわからせる。 */
async function expireByReading({ session, user }: ReturnType<typeof renderAt>) {
  session.email = undefined;
  await user.click(screen.getByRole("radio", { name: "支出" }));
  await screen.findByText(/期限が切れました/);
}

test("切れた後に別の人がログインしたら、前の人が待たせていた変更は送らない", async () => {
  const view = renderAt("/settings/categories");
  const { user, count } = view;
  const answerFirst = await queueTwoChanges(view);
  await expireByReading(view);
  await user.click(await loginButton("user2@example.com"));
  await loginClosed();
  await screen.findByRole("button", { name: "仕事を非表示にする" });

  await answerFirst();

  expect(count("PUT", VISIBILITY)).toBe(1);
});

test("別の人だと確かめる読み込みを待つ間も、前の人が待たせていた変更は送らない", async () => {
  const view = renderAt("/settings/categories");
  const { session, routes, user, count } = view;
  const answerFirst = await queueTwoChanges(view);
  await expireByReading(view);
  routes["GET /api/me"] = () => new Promise(() => {});
  await user.click(await loginButton("user2@example.com"));
  await waitFor(() => expect(session.email).toBe("user2@example.com"));

  await answerFirst();

  expect(count("PUT", VISIBILITY)).toBe(1);
});

test("自分でログアウトしたら、待たせていた変更は、次の人がログインしても送らない", async () => {
  const view = renderAt("/settings");
  const { user, count } = view;
  await user.click(await screen.findByRole("link", { name: /カテゴリ/ }));
  const answerFirst = await queueTwoChanges(view);
  await goBack();
  await user.click(await screen.findByRole("button", { name: "ログアウト" }));
  await user.click(await loginButton("user2@example.com"));
  await screen.findByRole("heading", { level: 1, name: "設定" });

  await answerFirst();

  expect(count("PUT", VISIBILITY)).toBe(1);
});

test("前の人が送った後に届いた答えの続きは、次の人のログインでは行わない", async () => {
  const { routes, user, count } = renderAt("/", null);
  let answer: (response: Response) => void = () => {};
  routes["POST /api/groups"] = () =>
    new Promise((resolve) => {
      answer = resolve;
    });
  await user.type(await screen.findByLabelText("あなたの表示名"), "たろう");
  await user.type(screen.getByLabelText("グループ名"), "ふたりの家");
  await user.click(button("グループを作る"));
  await user.click(button("ログアウト"));
  await user.click(await loginButton("user2@example.com"));
  await screen.findByLabelText("あなたの表示名");

  // 届いていれば、招待のリンクを作り、招待の画面に移る。
  await act(async () => {
    answer(json(sampleGroup, 201));
    await new Promise((resolve) => setTimeout(resolve, 50));
  });

  expect(count("POST", /invitations$/)).toBe(0);
  expect(window.location.pathname).toBe("/");
});

test("カテゴリを選ぶ画面を開いたまま切れても、ログインして続きから選べる", async () => {
  const { session, user } = renderAt("/events/new?day=2027-01-20");
  await user.type(await screen.findByLabelText("予定名"), "健診");
  await user.click(button(/^カテゴリ: /));
  await screen.findByText("旅行");
  const sheet = screen.getByRole("dialog", { name: "カテゴリ" });
  await expire(session);

  expect(sheet).toBeInTheDocument();
  expect(sheet).toHaveAttribute("inert");
  // Escapeでも、下のシートは閉じない。
  await user.keyboard("{Escape}");
  expect(sheet).toBeInTheDocument();
  await user.click(await loginButton());
  await loginClosed();

  expect(sheet).toBeInTheDocument();
  expect(sheet).not.toHaveAttribute("inert");
  await user.click(within(sheet).getByRole("button", { name: "旅行" }));
  expect(
    await screen.findByRole("button", { name: "カテゴリ: 旅行" }),
  ).toBeVisible();
  expect(screen.getByLabelText("予定名")).toHaveValue("健診");
});

test("カテゴリを選ぶ画面を開いたまま別の人がログインしたら、閉じていて、開き直せる", async () => {
  const { session, user } = renderAt("/events/new?day=2027-01-20");
  await screen.findByLabelText("予定名");
  await user.click(button(/^カテゴリ: /));
  await screen.findByText("旅行");
  await expire(session);

  await user.click(await loginButton("user2@example.com"));
  await loginClosed();

  await screen.findByLabelText("予定名");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await user.click(button(/^カテゴリ: /));
  await user.click(await screen.findByRole("button", { name: "旅行" }));
  expect(
    await screen.findByRole("button", { name: "カテゴリ: 旅行" }),
  ).toBeVisible();
});

test("ログインの画面が出ている間に「進む」でシートを開いても、ログインするまで出ない", async () => {
  const { session, user } = renderAt("/events/new?day=2027-01-20");
  await screen.findByLabelText("予定名");
  await user.click(button(/^カテゴリ: /));
  await screen.findByText("旅行");
  await user.click(button("閉じる"));
  forgetTap();
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  await expire(session);
  await loginButton();

  await act(async () => {
    window.history.forward();
    await new Promise((resolve) => setTimeout(resolve, 50));
  });

  expect(historyState()).toContain("formSheet");
  expect(screen.queryByText("旅行")).not.toBeInTheDocument();
  await user.tab();
  expect(await loginButton()).toHaveFocus();
  await user.click(await loginButton());
  await loginClosed();
  const sheet = await screen.findByRole("dialog", { name: "カテゴリ" });
  await waitFor(() => expect(sheet).toContainElement(focused()));
});

test("削除を確かめる画面で切れても、ログインしてもう一度削除できる", async () => {
  const { session, user, fetch } = renderAt("/events/trip");
  await user.click(await screen.findByRole("button", { name: "予定を削除" }));
  const dialog = screen.getByRole("alertdialog");
  session.email = undefined;
  await user.click(button("削除する"));
  await screen.findByText(/期限が切れました/);

  expect(dialog).toHaveAttribute("inert");
  await user.click(await loginButton());
  await loginClosed();

  expect(within(dialog).getByRole("alert")).toHaveTextContent(
    "削除できませんでした",
  );
  await user.click(button("削除する"));
  await waitFor(() =>
    expect(
      fetch.mock.calls.filter(([, { method }]) => method === "DELETE"),
    ).toHaveLength(2),
  );
});

const heading = (name: string | RegExp) =>
  screen.findByRole("heading", { level: 1, name });

test.each([
  ["カレンダー", "/", sampleGroup, /^\d+年\d+月$/],
  ["読み込む前の予定", "/events/trip", sampleGroup, "予定"],
  ["はじめの設定", "/", null, "はじめの設定"],
])(
  "切れた後に別の人がログインしたら、%sの見出しに移る",
  async (_, path, group, name) => {
    const { session, user } = renderAt(path, group);
    await heading(name);
    await expire(session);
    await user.click(await loginButton("user2@example.com"));
    await loginClosed();

    const first = await heading(name);
    await waitFor(() => expect(first).toHaveFocus());
  },
);

test("ログアウトした後にログインしたら、最初の画面の見出しに移る", async () => {
  const { user } = renderAt("/settings");
  await user.click(await screen.findByRole("button", { name: "ログアウト" }));
  await user.click(await loginButton());

  const first = await heading("設定");
  await waitFor(() => expect(first).toHaveFocus());
});

test("ログインしたまま開いたときは、フォーカスを動かさない", async () => {
  renderAt("/settings");
  await heading("設定");
  expect(document.body).toHaveFocus();
});
