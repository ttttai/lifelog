import { onlineManager } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { leavePage } from "../lib/leave-page";
import { apiError, offline, sampleGroup, stubSession } from "../test-api";
import { findHome } from "../test-home";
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
  expect(await findHome()).toBeVisible();
});

test("ログインしてもURLは変わらず、開いていた画面が出る", async () => {
  window.history.replaceState(null, "", "/unknown");
  stubSession();
  const { user } = renderApp();
  await user.click(await findLoginButton());
  expect(await screen.findByText("ページが見つかりません")).toBeVisible();
  expect(window.location.pathname).toBe("/unknown");
});

test("知らないURLではカレンダーへ戻れる", async () => {
  window.history.replaceState(null, "", "/unknown");
  stubSession("user1@example.com", sampleGroup);
  const { user } = renderApp();
  await user.click(
    await screen.findByRole("link", { name: "カレンダーへ戻る" }),
  );
  expect(await findHome()).toBeVisible();
  expect(window.location.pathname).toBe("/");
});

test("ログアウトするとログイン画面に戻り、URLは変わらない", async () => {
  window.history.replaceState(null, "", "/unknown");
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

test.each([
  ["ログイン中", () => apiError("not_found", 404)],
  ["期限切れ", () => apiError("unauthenticated", 401)],
])("公開した環境では、Accessのログアウトに移る: %s", async (_, respond) => {
  const goTo = vi.spyOn(leavePage, "goTo").mockReturnValue();
  const { routes } = stubSession("user1@example.com");
  routes["DELETE /api/local-login"] = respond;
  render(<App />);
  const user = userEvent.setup();

  await user.click(await screen.findByRole("button", { name: "ログアウト" }));

  await waitFor(() =>
    expect(goTo).toHaveBeenCalledExactlyOnceWith(
      `/cdn-cgi/access/logout?returnTo=${encodeURIComponent(`${window.location.origin}/`)}`,
    ),
  );
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  goTo.mockRestore();
});

test("公開した環境で、開いたときに切れていたら、「ログイン」を出したままにする", async () => {
  const { routes, fetch } = stubSession();
  routes["GET /api/local-login/users"] = () => apiError("unauthenticated", 401);
  render(<App />);
  await screen.findByRole("button", { name: "ログイン" });

  await new Promise((resolve) => setTimeout(resolve, 200));

  // 401のたびに読み直すと、読み込み中の画面との間で切り替わり続ける。
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("button", { name: "ログイン" })).toBeVisible();
});

test("ログインが済んだタブでは、元の画面に戻るように伝え、APIは呼ばない", async () => {
  window.history.pushState(null, "", "/login-complete");
  const { fetch } = stubSession();
  render(<App />);

  expect(
    await screen.findByRole("heading", { name: "ログインしました" }),
  ).toBeVisible();
  expect(screen.getByRole("main")).toHaveTextContent(
    "このタブを閉じて、元の画面に戻ってください",
  );
  expect(fetch).not.toHaveBeenCalled();
  window.history.pushState(null, "", "/");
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

  expect(await findHome()).toBeVisible();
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
