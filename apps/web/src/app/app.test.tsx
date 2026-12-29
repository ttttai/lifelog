import { onlineManager } from "@tanstack/react-query";
import { screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test } from "vitest";
import { apiError, offline, stubSession } from "../test-api";
import { renderWithQuery } from "../test-render";
import { App } from "./app";

beforeEach(() => {
  window.history.replaceState(null, "", "/");
});

afterEach(() => {
  onlineManager.setOnline(true);
});

const findLoginButton = () =>
  screen.findByRole("button", { name: /user1@example\.com/ });

test("ログインしていなければ、開発用の利用者を選ぶ画面が出る", async () => {
  stubSession();
  renderWithQuery(<App />);
  expect(await findLoginButton()).toHaveTextContent("開発用1");
  expect(screen.getByText("開発用のログイン")).toBeVisible();
});

test("利用者を選ぶとログイン後の画面になる", async () => {
  stubSession();
  const { user } = renderWithQuery(<App />);
  await user.click(await findLoginButton());
  expect(await screen.findByText("user1@example.com")).toBeVisible();
  expect(screen.getByRole("button", { name: "ログアウト" })).toBeVisible();
});

test("ログインしてもURLは変わらず、開いていた画面が出る", async () => {
  window.history.replaceState(null, "", "/todos");
  stubSession();
  const { user } = renderWithQuery(<App />);
  await user.click(await findLoginButton());
  expect(await screen.findByText("ページが見つかりません")).toBeVisible();
  expect(window.location.pathname).toBe("/todos");
});

test("知らないURLではカレンダーへ戻れる", async () => {
  window.history.replaceState(null, "", "/todos");
  stubSession("user1@example.com");
  const { user } = renderWithQuery(<App />);
  await user.click(
    await screen.findByRole("link", { name: "カレンダーへ戻る" }),
  );
  expect(await screen.findByText("user1@example.com")).toBeVisible();
  expect(window.location.pathname).toBe("/");
});

test("ログアウトするとログイン画面に戻り、前の人のデータが残らない", async () => {
  stubSession("user1@example.com");
  const { user, queryClient } = renderWithQuery(<App />);
  const logout = await screen.findByRole("button", { name: "ログアウト" });
  queryClient.setQueryData(["groups", "1"], { name: "前の人のグループ" });

  await user.click(logout);

  expect(await findLoginButton()).toBeVisible();
  expect(queryClient.getQueryData(["groups", "1"])).toBeUndefined();
  expect(queryClient.getQueryData(["me"])).toBeUndefined();
});

test("ログアウトできなければ、そのことを伝える", async () => {
  const { routes } = stubSession("user1@example.com");
  routes["DELETE /api/local-login"] = offline;
  const { user } = renderWithQuery(<App />);

  await user.click(await screen.findByRole("button", { name: "ログアウト" }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "ログアウトできませんでした",
  );
  expect(screen.getByRole("button", { name: "ログアウト" })).toBeEnabled();
});

test("つながらないときは理由と「もう一度試す」が出て、押すと読み直す", async () => {
  const { routes } = stubSession("user1@example.com");
  const me = routes["GET /api/me"] ?? offline;
  routes["GET /api/me"] = offline;
  const { user } = renderWithQuery(<App />);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "サーバーにつながりません",
  );

  routes["GET /api/me"] = me;
  await user.click(screen.getByRole("button", { name: "もう一度試す" }));

  expect(await screen.findByText("user1@example.com")).toBeVisible();
});

test("読み直している間は読み込み中と出る", async () => {
  const { routes } = stubSession();
  routes["GET /api/me"] = () => apiError("internal_error", 500);
  const { user } = renderWithQuery(<App />);
  const retry = await screen.findByRole("button", { name: "もう一度試す" });

  routes["GET /api/me"] = () => new Promise(() => {});
  await user.click(retry);

  expect(await screen.findByText("読み込み中…")).toBeVisible();
});

test("端末がオフラインでも読み込み中のままにしない", async () => {
  onlineManager.setOnline(false);
  const { routes } = stubSession();
  routes["GET /api/me"] = offline;
  renderWithQuery(<App />);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "サーバーにつながりません",
  );
});
