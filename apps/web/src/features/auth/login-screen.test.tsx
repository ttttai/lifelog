import { focusManager } from "@tanstack/react-query";
import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { apiError, offline, stubSession } from "../../test-api";
import { renderWithSession } from "../../test-render";
import { LoginScreen } from "./login-screen";

afterEach(() => {
  focusManager.setFocused(undefined);
});

const findLoginButton = () =>
  screen.findByRole("button", { name: /user1@example\.com/ });

test("仮ログインが使えないときは「ログインが必要です」と出る", async () => {
  const { routes } = stubSession();
  routes["GET /api/local-login/users"] = () => apiError("not_found", 404);
  renderWithSession(<LoginScreen />);
  expect(await screen.findByText("ログインが必要です")).toBeVisible();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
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
