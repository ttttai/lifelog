import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test } from "vitest";
import { apiError, json, offline, sampleGroup, stubSession } from "../test-api";
import { App } from "./app";

beforeEach(() => {
  window.history.replaceState(null, "", "/");
});

function renderApp() {
  const api = stubSession("user1@example.com");
  render(<App />);
  return { ...api, user: userEvent.setup() };
}

const displayName = () => screen.getByLabelText("あなたの表示名");
const groupName = () => screen.getByLabelText("グループ名");
const submit = () => screen.getByRole("button", { name: "グループを作る" });
const findForm = () => screen.findByRole("heading", { name: "はじめの設定" });
const posts = (fetch: ReturnType<typeof stubSession>["fetch"]) =>
  fetch.mock.calls.filter(([path]) => path === "/api/groups");

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await findForm();
  await user.type(displayName(), "　たろう ");
  await user.type(groupName(), "ふたりの家");
}

test("所属がなければ、はじめの設定が空の状態で出る", async () => {
  renderApp();
  expect(await findForm()).toBeVisible();
  expect(displayName()).toHaveValue("");
  expect(groupName()).toHaveValue("");
  expect(displayName()).toHaveAccessibleDescription(
    "カレンダーの切り替えに出る名前です",
  );
  expect(document.body).toHaveFocus();
  expect(
    screen.getByText("招待された方は、受け取ったリンクを開いてください"),
  ).toBeVisible();
});

test("所属があれば、グループ名とメンバーの表示名が色付きで出る", async () => {
  stubSession("user1@example.com", sampleGroup);
  render(<App />);

  expect(
    await screen.findByRole("heading", { name: "ふたりの家" }),
  ).toBeVisible();
  expect(screen.getByText("たろう")).toHaveClass("text-member-blue");
  expect(screen.getByText("はなこ")).toHaveClass("text-member-rose");
});

test("作ると、前後の空白を除いて送り、グループの画面になる", async () => {
  const { session, routes, fetch, user } = renderApp();
  let sent: unknown;
  routes["POST /api/groups"] = (body) => {
    sent = body;
    session.group = sampleGroup;
    return json(sampleGroup, 201);
  };
  routes["POST /api/groups/g1/invitations"] = () =>
    json({ token: "t", expiresAt: "2027-01-05T00:00:00.000Z" }, 201);
  await fill(user);
  const loads = () => fetch.mock.calls.filter(([path]) => path === "/api/me");
  const before = loads().length;

  await user.type(groupName(), "{Enter}");

  expect(
    await screen.findByRole("heading", { name: "相手を招待" }),
  ).toBeVisible();
  // 反映した後に、サーバーの内容にそろえ直す。
  await waitFor(() => expect(loads()).toHaveLength(before + 1));
  expect(sent).toEqual({ displayName: "たろう", name: "ふたりの家" });
  expect(posts(fetch)).toHaveLength(1);
});

test("入力が誤っていれば送らず、項目の理由を出して最初の項目に移る", async () => {
  const { fetch, user } = renderApp();
  await findForm();
  await user.type(displayName(), "　");
  await user.type(groupName(), "あ".repeat(31));

  await user.click(submit());

  expect(displayName()).toHaveFocus();
  expect(displayName()).toHaveAttribute("aria-invalid", "true");
  expect(displayName()).toHaveAccessibleDescription(
    "表示名を入力してください カレンダーの切り替えに出る名前です",
  );
  expect(groupName()).toHaveAccessibleDescription(
    "グループ名は30文字以内で入力してください",
  );
  expect(posts(fetch)).toHaveLength(0);
});

test("後の項目だけが誤っていれば、そこに移る", async () => {
  const { user } = renderApp();
  await findForm();
  await user.type(displayName(), "たろう");

  await user.click(submit());

  expect(groupName()).toHaveFocus();
  expect(displayName()).not.toHaveAttribute("aria-invalid");
});

test("サーバーが返した項目の理由も同じ場所に出し、入力は残る", async () => {
  const { routes, user } = renderApp();
  routes["POST /api/groups"] = () =>
    json(
      {
        error: {
          code: "validation_failed",
          fields: [{ path: "name", message: "サーバーの理由" }],
        },
      },
      400,
    );
  await fill(user);

  await user.click(submit());

  await waitFor(() =>
    expect(groupName()).toHaveAccessibleDescription("サーバーの理由"),
  );
  expect(groupName()).toHaveFocus();
  expect(groupName()).toHaveValue("ふたりの家");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("送っている間はボタンを押せず、2回押しても1回しか送らない", async () => {
  const { routes, fetch, user } = renderApp();
  routes["POST /api/groups"] = () => new Promise(() => {});
  await fill(user);

  await user.dblClick(submit());
  await user.type(groupName(), "{Enter}");

  // disabledにするとフォーカスが外れるので、aria-disabledで伝える。
  expect(submit()).toHaveAttribute("aria-disabled", "true");
  expect(submit()).toBeEnabled();
  expect(posts(fetch)).toHaveLength(1);
});

test("失敗したら理由を出し、入力は残って、もう一度送れる", async () => {
  const { routes, user } = renderApp();
  routes["POST /api/groups"] = offline;
  await fill(user);

  await user.click(submit());

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "グループを作れませんでした。もう一度お試しください",
  );
  expect(displayName()).toHaveValue("　たろう ");
  expect(groupName()).toHaveValue("ふたりの家");
  expect(submit()).toHaveFocus();
  expect(submit()).not.toHaveAttribute("aria-disabled");
});

test("すでに入っていたら、自分の情報を読み直してグループの画面になる", async () => {
  const { session, routes, user } = renderApp();
  routes["POST /api/groups"] = () => {
    session.group = sampleGroup;
    return apiError("already_in_group", 409);
  };
  await fill(user);

  await user.click(submit());

  expect(
    await screen.findByRole("heading", { name: "ふたりの家" }),
  ).toBeVisible();
});

test("誤りを直し始めた項目の理由は消し、ほかの項目の理由は残す", async () => {
  const { user } = renderApp();
  await findForm();
  await user.click(submit());

  await user.type(displayName(), "た");

  expect(displayName()).not.toHaveAttribute("aria-invalid");
  expect(
    screen.queryByText("表示名を入力してください"),
  ).not.toBeInTheDocument();
  expect(groupName()).toHaveAttribute("aria-invalid", "true");
});

test("所属がなくてもログアウトできる", async () => {
  const { user } = renderApp();
  await findForm();

  await user.click(screen.getByRole("button", { name: "ログアウト" }));

  expect(
    await screen.findByRole("button", { name: /user1@example\.com/ }),
  ).toBeVisible();
});

test("はじめの設定でログアウトできなければ、そのことを伝える", async () => {
  const { routes, user } = renderApp();
  routes["DELETE /api/local-login"] = offline;
  await findForm();

  await user.click(screen.getByRole("button", { name: "ログアウト" }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "ログアウトできませんでした。もう一度お試しください",
  );
  expect(
    screen.getByRole("button", { name: "ログアウト" }),
  ).not.toHaveAttribute("aria-disabled");
});
