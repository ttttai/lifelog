import { focusManager } from "@tanstack/react-query";
import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { ApiError } from "../../lib/api-client";
import { leavePage } from "../../lib/leave-page";
import { apiError, offline, stubSession } from "../../test-api";
import { renderWithSession } from "../../test-render";
import { LoginScreen } from "./login-screen";

afterEach(() => {
  vi.restoreAllMocks();
  focusManager.setFocused(undefined);
});

const findLoginButton = () =>
  screen.findByRole("button", { name: /user1@example\.com/ });

test.each([
  [
    "Accessの期限が切れている",
    () => new Response("<!doctype html>", { status: 401 }),
  ],
  ["仮ログインが使えない", () => apiError("not_found", 404)],
])("%sときは、「ログイン」でページを読み込み直す", async (_, respond) => {
  const reload = vi.spyOn(leavePage, "reload").mockReturnValue();
  const { routes } = stubSession();
  routes["GET /api/local-login/users"] = respond;
  const { user } = renderWithSession(<LoginScreen />);

  await user.click(await screen.findByRole("button", { name: "ログイン" }));

  expect(reload).toHaveBeenCalledOnce();
  expect(screen.queryByText("開発用のログイン")).not.toBeInTheDocument();
});

describe("公開した環境で、使っている途中に切れたとき", () => {
  function renderExpired(onLogin: () => Promise<unknown>) {
    const { routes } = stubSession();
    routes["GET /api/local-login/users"] = () =>
      apiError("unauthenticated", 401);
    return renderWithSession(<LoginScreen expired={{ onLogin }} />);
  }
  const resume = () => screen.findByRole("button", { name: "続きから使う" });

  test("ログインは、いつも同じ別のタブで開く", async () => {
    renderExpired(async () => {});

    const link = await screen.findByRole("link", {
      name: "新しいタブでログイン",
    });
    expect(link).toHaveAttribute("href", "/login-complete");
    expect(link).toHaveAttribute("target", "lifelog-login");
    // noopenerを付けると、名前があっても毎回新しいタブになる。
    expect(link).not.toHaveAttribute("rel");
  });

  test("まだログインできていなければ伝えて、もう一度試せる", async () => {
    const onLogin = vi.fn(() =>
      Promise.reject(new ApiError("", { status: 401 })),
    );
    const { user } = renderExpired(onLogin);

    await user.click(await resume());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "まだログインできていません。新しいタブでログインしてください",
    );
    await user.click(await resume());
    expect(onLogin).toHaveBeenCalledTimes(2);
  });

  test("通信に失敗したら、ログインとは別に伝える", async () => {
    const { user } = renderExpired(() => Promise.reject(new ApiError("")));

    await user.click(await resume());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "サーバーにつながりません",
    );
  });

  test("確かめている間は、2回押しても1回しか確かめない", async () => {
    const onLogin = vi.fn(() => new Promise(() => {}));
    const { user } = renderExpired(onLogin);

    await user.dblClick(await resume());

    expect(onLogin).toHaveBeenCalledOnce();
    expect(await resume()).toHaveAttribute("aria-disabled", "true");
    expect(await resume()).toHaveFocus();
  });

  test("入力を捨てて、ログインし直せる", async () => {
    const reload = vi.spyOn(leavePage, "reload").mockReturnValue();
    const { user } = renderExpired(async () => {});

    await user.click(
      await screen.findByRole("button", {
        name: "入力を捨ててログインし直す",
      }),
    );

    expect(reload).toHaveBeenCalledOnce();
  });
});

test("利用者の一覧を読めないときは、もう一度試せる", async () => {
  const { routes } = stubSession();
  const users = routes["GET /api/local-login/users"] ?? offline;
  routes["GET /api/local-login/users"] = offline;
  const { user } = renderWithSession(<LoginScreen />);
  const retry = await screen.findByRole("button", { name: "もう一度試す" });

  routes["GET /api/local-login/users"] = users;
  await user.click(retry);

  expect(await findLoginButton()).toBeVisible();
});

test("ログインに失敗したら伝えて、もう一度選べる", async () => {
  const { routes } = stubSession();
  routes["POST /api/local-login"] = offline;
  const { user } = renderWithSession(<LoginScreen />);

  await user.click(await findLoginButton());

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "ログインできませんでした",
  );
  expect(await findLoginButton()).not.toHaveAttribute("aria-disabled");
});

test("ログインしている間はボタンを押せず、2回押しても1回しか送らない", async () => {
  const { routes, fetch } = stubSession();
  routes["POST /api/local-login"] = () => new Promise(() => {});
  const { user } = renderWithSession(<LoginScreen />);
  const button = await findLoginButton();

  await user.dblClick(button);

  // disabledにするとフォーカスが外れるので、aria-disabledで伝える。
  for (const each of screen.getAllByRole("button")) {
    expect(each).toHaveAttribute("aria-disabled", "true");
    expect(each).toBeEnabled();
  }
  expect(button).toHaveFocus();
  expect(
    fetch.mock.calls.filter(([, init]) => init.method === "POST"),
  ).toHaveLength(1);
});

test("一覧の読み直しに失敗しても、表示中のボタンは消さない", async () => {
  const { routes } = stubSession();
  const { current } = renderWithSession(<LoginScreen />);
  await findLoginButton();

  routes["GET /api/local-login/users"] = offline;
  await act(async () => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
  await waitFor(() =>
    expect(current.client?.getQueryState(["local-login-users"])?.status).toBe(
      "error",
    ),
  );

  expect(await findLoginButton()).toBeVisible();
});
