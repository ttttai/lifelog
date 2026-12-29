import { meResponseSchema } from "@lifelog/contract";
import { focusManager, QueryObserver, useQuery } from "@tanstack/react-query";
import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { requestJson } from "../lib/api-client";
import { apiError, json, offline, stubSession } from "../test-api";
import { renderWithSession } from "../test-render";
import { AuthGate } from "./auth-gate";

afterEach(() => {
  focusManager.setFocused(undefined);
});

const groupQuery = {
  queryKey: ["group"],
  queryFn: () => requestJson("/api/group", { schema: meResponseSchema }),
};

function GroupData() {
  const { data } = useQuery(groupQuery);
  return <p>中身{data?.user.email}</p>;
}

const loginButton = (email = "user1@example.com") =>
  screen.findByRole("button", { name: new RegExp(email) });

const refocus = () =>
  act(async () => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });

test("使っている途中で401が返ったら、画面を残したまま、ログイン画面を重ねる", async () => {
  const { session, routes } = stubSession("user1@example.com");
  routes["GET /api/group"] = () => {
    session.email = undefined;
    return apiError("unauthenticated", 401);
  };
  renderWithSession(
    <AuthGate>
      <GroupData />
    </AuthGate>,
  );

  expect(
    await screen.findByRole("button", { name: /user1@example\.com/ }),
  ).toBeVisible();
  expect(
    screen.getByRole("dialog", { name: "LifeLog" }),
  ).toHaveAccessibleDescription(
    "ログインの期限が切れました。入力中の内容は残っています",
  );
  expect(screen.getByText("中身").closest("[inert]")).not.toBeNull();
});

test("切れた後に別の利用者でログインしても、前の人のデータは残らない", async () => {
  const { session, routes } = stubSession("user1@example.com");
  routes["GET /api/group"] = () =>
    session.email
      ? new Response(
          JSON.stringify({
            user: { id: "g", email: "前の人のデータ" },
            group: null,
          }),
        )
      : apiError("unauthenticated", 401);
  const { user, current } = renderWithSession(
    <AuthGate>
      <GroupData />
    </AuthGate>,
  );
  await screen.findByText("中身前の人のデータ");

  session.email = undefined;
  await act(async () => {
    await current.client?.invalidateQueries({ queryKey: ["group"] });
  });
  routes["GET /api/group"] = () => new Promise(() => {});
  await user.click(
    await screen.findByRole("button", { name: /user2@example\.com/ }),
  );

  expect(await screen.findByText("中身")).toBeVisible();
});

test("ログイン後の読み直しに失敗しても、表示中の画面は消さない", async () => {
  const { routes } = stubSession("user1@example.com");
  const { current } = renderWithSession(<AuthGate>中身</AuthGate>);
  await screen.findByText("中身");

  routes["GET /api/me"] = offline;
  await refocus();
  await waitFor(() =>
    expect(current.client?.getQueryState(["me"])?.status).toBe("error"),
  );

  expect(screen.getByText("中身")).toBeVisible();
});

test("ログイン画面のままウィンドウに戻っても、読み込み中にしない", async () => {
  const { fetch } = stubSession();
  renderWithSession(<AuthGate>中身</AuthGate>);
  await screen.findByRole("button", { name: /user1@example\.com/ });
  const meCalls = () =>
    fetch.mock.calls.filter(([path]) => path === "/api/me").length;
  const before = meCalls();

  await refocus();

  expect(screen.queryByText("読み込み中…")).not.toBeInTheDocument();
  expect(meCalls()).toBe(before);
});

test("ログインした後に自分の情報を読めなければ、誰なのかわからないので、画面を出さない", async () => {
  const { session, routes } = stubSession("user1@example.com");
  const loadMe = routes["GET /api/me"] ?? offline;
  const { user } = renderWithSession(<AuthGate>中身</AuthGate>);
  await screen.findByText("中身");
  session.email = undefined;
  await refocus();
  const button = await loginButton();

  routes["GET /api/me"] = offline;
  await user.click(button);

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "ログインできませんでした",
  );
  expect(screen.getByText("中身").closest("[inert]")).not.toBeNull();

  routes["GET /api/me"] = loadMe;
  // jsdomではどこを押しても同じ場所になるので、ダブルタップの2回目にならないようにする。
  window.dispatchEvent(new MouseEvent("click"));
  await user.click(await loginButton());
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(screen.getByText("中身").closest("[inert]")).toBeNull();
});

test("切れた後に、ログインする人の一覧を読めなければ、もう一度試せる", async () => {
  const { session, routes } = stubSession("user1@example.com");
  const users = routes["GET /api/local-login/users"] ?? offline;
  const { user } = renderWithSession(<AuthGate>中身</AuthGate>);
  await screen.findByText("中身");
  routes["GET /api/local-login/users"] = offline;
  session.email = undefined;
  await refocus();
  const retry = await screen.findByRole("button", { name: "もう一度試す" });

  routes["GET /api/local-login/users"] = users;
  await user.click(retry);

  expect(await loginButton()).toBeVisible();
  // 押したボタンは消えるので、見出しに移る。
  expect(screen.getByRole("heading", { name: "LifeLog" })).toHaveFocus();
});

test("切れている間に失敗した読み込みは、別のタブで同じ人がログインしても読み直す", async () => {
  const { session, routes } = stubSession("user1@example.com");
  routes["GET /api/group"] = () =>
    session.email
      ? json({ user: { id: "g", email: "読めた" }, group: null })
      : apiError("unauthenticated", 401);
  const { current } = renderWithSession(
    <AuthGate>
      <button type="button">開いている画面</button>
    </AuthGate>,
  );
  await screen.findByText("開いている画面");
  session.email = undefined;
  const { client } = current;
  const observer = client && new QueryObserver(client, groupQuery);
  const stop = observer?.subscribe(() => {});
  await loginButton();

  session.email = "user1@example.com";
  await refocus();

  await waitFor(() =>
    expect(observer?.getCurrentResult().data?.user.email).toBe("読めた"),
  );
  stop?.();
});
