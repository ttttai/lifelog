import { onlineManager } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test } from "vitest";
import { apiError, offline, sampleGroup, stubSession } from "../test-api";
import { App } from "./app";

beforeEach(() => {
  window.history.replaceState(null, "", "/");
});

afterEach(() => {
  onlineManager.setOnline(true);
});

// AppはSessionProviderを自分で持つ。
function renderApp() {
  render(<App />);
  return { user: userEvent.setup() };
}

const findLoginButton = () =>
  screen.findByRole("button", { name: /user1@example\.com/ });

test("ログインしていなければ、開発用の利用者を選ぶ画面が出る", async () => {
  stubSession();
  renderApp();
  expect(await findLoginButton()).toHaveTextContent("開発用1");
  expect(screen.getByText("開発用のログイン")).toBeVisible();
});

test("利用者を選ぶとログイン後の画面になる", async () => {
  stubSession(undefined, sampleGroup);
  const { user } = renderApp();
  await user.click(await findLoginButton());
  expect(
    await screen.findByRole("heading", { name: "ふたりの家" }),
  ).toBeVisible();
});

test("ログインしてもURLは変わらず、開いていた画面が出る", async () => {
  window.history.replaceState(null, "", "/todos");
  stubSession();
  const { user } = renderApp();
  await user.click(await findLoginButton());
  expect(await screen.findByText("ページが見つかりません")).toBeVisible();
  expect(window.location.pathname).toBe("/todos");
});

test("知らないURLではカレンダーへ戻れる", async () => {
  window.history.replaceState(null, "", "/todos");
  stubSession("user1@example.com", sampleGroup);
  const { user } = renderApp();
  await user.click(
    await screen.findByRole("link", { name: "カレンダーへ戻る" }),
  );
  expect(
    await screen.findByRole("heading", { name: "ふたりの家" }),
  ).toBeVisible();
  expect(window.location.pathname).toBe("/");
});

test("ログアウトするとログイン画面に戻り、URLは変わらない", async () => {
  window.history.replaceState(null, "", "/todos");
  stubSession("user1@example.com", sampleGroup);
  const { user } = renderApp();
  await user.click(
    await screen.findByRole("link", { name: "カレンダーへ戻る" }),
  );
  await user.click(await screen.findByRole("link", { name: "設定" }));
  await user.click(await screen.findByRole("button", { name: "ログアウト" }));

  expect(await findLoginButton()).toBeVisible();
  expect(window.location.pathname).toBe("/settings");
});

test("ログアウトできなければ、そのことを伝える", async () => {
  const { routes } = stubSession("user1@example.com", sampleGroup);
  routes["DELETE /api/local-login"] = offline;
  window.history.replaceState(null, "", "/settings");
  const { user } = renderApp();

  await user.click(await screen.findByRole("button", { name: "ログアウト" }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "ログアウトできませんでした",
  );
  expect(
    screen.getByRole("button", { name: "ログアウト" }),
  ).not.toHaveAttribute("aria-disabled");
});

test("ログアウトしている間は、2回押しても1回しか送らない", async () => {
  const { routes, fetch } = stubSession("user1@example.com", sampleGroup);
  routes["DELETE /api/local-login"] = () => new Promise(() => {});
  window.history.replaceState(null, "", "/settings");
  const { user } = renderApp();
  const logout = await screen.findByRole("button", { name: "ログアウト" });

  await user.dblClick(logout);

  // disabledにするとフォーカスが外れるので、aria-disabledで伝える。
  expect(logout).toHaveAttribute("aria-disabled", "true");
  expect(logout).toBeEnabled();
  expect(logout).toHaveFocus();
  expect(
    fetch.mock.calls.filter(([, init]) => init.method === "DELETE"),
  ).toHaveLength(1);
});

test("つながらないときは理由と「もう一度試す」が出て、押すと読み直す", async () => {
  const { routes } = stubSession("user1@example.com", sampleGroup);
  const me = routes["GET /api/me"] ?? offline;
  routes["GET /api/me"] = offline;
  const { user } = renderApp();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "サーバーにつながりません",
  );

  routes["GET /api/me"] = me;
  await user.click(screen.getByRole("button", { name: "もう一度試す" }));

  expect(
    await screen.findByRole("heading", { name: "ふたりの家" }),
  ).toBeVisible();
});

test("読み直している間は読み込み中と出る", async () => {
  const { routes } = stubSession();
  routes["GET /api/me"] = () => apiError("internal_error", 500);
  const { user } = renderApp();
  const retry = await screen.findByRole("button", { name: "もう一度試す" });

  routes["GET /api/me"] = () => new Promise(() => {});
  await user.click(retry);

  expect(await screen.findByRole("status")).toHaveTextContent("読み込み中…");
});

test("端末がオフラインでも読み込み中のままにしない", async () => {
  onlineManager.setOnline(false);
  const { routes } = stubSession();
  routes["GET /api/me"] = offline;
  renderApp();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "サーバーにつながりません",
  );
});
