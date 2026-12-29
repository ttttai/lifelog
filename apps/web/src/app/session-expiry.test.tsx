import type { EventDraft } from "@lifelog/contract";
import { focusManager } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

function renderAt(path: string) {
  window.history.pushState(null, "", path);
  const api = stubSession("user1@example.com", sampleGroup);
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
    json({ categories: [sampleCategory({ id: "travel", name: "旅行" })] }),
  );
  const logIn = routes["POST /api/local-login"];
  routes["POST /api/local-login"] = (body, url) => {
    // 同じグループの、もう一人。
    const { email } = body as { email: string };
    const myMemberId = email === "user1@example.com" ? "m1" : "m2";
    session.group = { ...sampleGroup, myMemberId };
    return logIn?.(body, url) ?? apiError("not_found", 404);
  };
  render(<App />);
  return {
    ...api,
    user: userEvent.setup(),
    sent: () =>
      api.fetch.mock.calls
        .filter(([path, { method }]) => path === EVENTS && method === "POST")
        .map(([, init]) => JSON.parse(init.body as string)),
  };
}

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
    title: "健診",
    note: "保険証を持っていく",
  });
});

test("切れた後に別の人がログインしたら、前の人の入力は残らない", async () => {
  const { session, user } = renderAt("/events/new?day=2027-01-20");
  await user.type(await screen.findByLabelText("予定名"), "内緒の予定");
  // 切り替えると、入力は履歴に入る。
  await user.click(screen.getByRole("radio", { name: "Todo" }));
  expect(await screen.findByLabelText("タイトル")).toHaveValue("内緒の予定");
  await expire(session);

  await user.click(await loginButton("user2@example.com"));
  await loginClosed();

  expect(await screen.findByLabelText("タイトル")).toHaveValue("");
  await user.click(screen.getByRole("radio", { name: "予定" }));
  expect(await screen.findByLabelText("予定名")).toHaveValue("");
  expect(JSON.stringify(window.history.state)).not.toContain("内緒の予定");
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

test("ログインの画面が出ている間にシートが開いても、ログインできる", async () => {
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

  act(() => window.history.forward());
  await waitFor(() => expect(screen.getByText("旅行")).toBeInTheDocument());

  expect(screen.getByText("旅行").closest("[inert]")).not.toBeNull();
  await user.click(await loginButton());
  await loginClosed();
  expect(screen.getByRole("dialog", { name: "カテゴリ" })).toBeVisible();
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
