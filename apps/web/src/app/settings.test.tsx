import type { Group } from "@lifelog/contract";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { json, offline, sampleGroup, stubSession } from "../test-api";
import { findHome, HOME_HEADING } from "../test-home";
import { App } from "./app";

function renderAt(path: string, group: Group | null = sampleGroup) {
  window.history.replaceState(null, "", path);
  const api = stubSession("user1@example.com", group);
  render(<App />);
  return { ...api, user: userEvent.setup() };
}

const heading = (name: string | RegExp) =>
  screen.findByRole("heading", { name });
const menu = () => screen.getByRole("navigation", { name: "メニュー" });
const queryMenu = () => screen.queryByRole("navigation", { name: "メニュー" });
const menuLink = (name: string) => within(menu()).getByRole("link", { name });
const save = () => screen.getByRole("button", { name: "保存" });
const patches = (fetch: ReturnType<typeof stubSession>["fetch"]) =>
  fetch.mock.calls.filter(([, init]) => init.method === "PATCH");

// 戻る、進むは後から反映されるので、popstateまで待つ。
const travel = (delta: number) =>
  act(async () => {
    const popped = new Promise((resolve) =>
      window.addEventListener("popstate", resolve, { once: true }),
    );
    window.history.go(delta);
    await popped;
  });
// 見える知らせ。読み上げる文は、別に置いてある。
const notice = () =>
  screen.queryByText("保存しました", { ignore: "[role=status]" });

async function saveGroupName() {
  const view = renderAt("/settings");
  view.routes["PATCH /api/groups/g1"] = saveRenamed(view.session);
  await heading("設定");
  await view.user.click(screen.getByRole("link", { name: /メンバーと招待/ }));
  await view.user.click(
    await screen.findByRole("link", { name: /グループ名/ }),
  );
  await heading("グループ名");
  await view.user.click(save());
  await heading("メンバーと招待");
  expect(notice()).toBeVisible();
  return view;
}

const renamed: Group = {
  ...sampleGroup,
  name: "新しい家",
  members: [
    { id: "m1", displayName: "たろすけ", color: "blue" },
    { id: "m2", displayName: "はなこ", color: "rose" },
  ],
};

// 保存した内容を、読み直したときにも返す。
const saveRenamed =
  (session: ReturnType<typeof stubSession>["session"]) => () => {
    session.group = renamed;
    return json(renamed);
  };

test("メニューは家計簿への切り替え、Todo、追加、資産管理、設定で、今の画面に印が付く", async () => {
  const { user } = renderAt("/");
  await findHome();

  expect(
    within(menu())
      .getAllByRole("link")
      .map((link) => link.textContent),
    // 幅ごとに片方の「追加」だけを見せる。CSSのないここでは両方ある。
  ).toEqual(["追加", "家計簿", "Todo", "追加", "資産管理", "設定"]);
  expect(menuLink("家計簿")).toHaveAttribute("aria-current", "page");
  expect(menuLink("設定")).not.toHaveAttribute("aria-current");
  expect(
    screen.queryByRole("button", { name: "ログアウト" }),
  ).not.toBeInTheDocument();

  await user.click(menuLink("設定"));

  expect(await heading("設定")).toBeVisible();
  expect(menuLink("設定")).toHaveAttribute("aria-current", "page");
  expect(menuLink("カレンダー")).not.toHaveAttribute("aria-current");
});

test("設定に、表示名と、グループの名前と人数と、ログイン中のメールアドレスが出る", async () => {
  renderAt("/settings");
  await heading("設定");

  expect(screen.getByRole("link", { name: /表示名/ })).toHaveTextContent(
    "たろう",
  );
  expect(
    screen.getByRole("link", { name: /メンバーと招待/ }),
  ).toHaveTextContent("ふたりの家・2人");
  expect(screen.getByRole("button", { name: "ログアウト" })).toBeVisible();
  expect(screen.getByText("user1@example.com")).toBeVisible();
  expect(
    within(screen.getByRole("main")).queryByText("家計簿"),
  ).not.toBeInTheDocument();
});

test("設定の下の画面は、設定が選ばれたままで、スマホでは下のメニューを出さない", async () => {
  const { user } = renderAt("/settings");
  await heading("設定");
  expect(menu()).not.toHaveClass("max-md:hidden");

  await user.click(screen.getByRole("link", { name: /表示名/ }));
  await heading("表示名");

  expect(menu()).toHaveClass("max-md:hidden");
  expect(menuLink("設定")).toHaveAttribute("aria-current", "page");

  const back = screen.getByRole("link", { name: "戻る" });
  expect(back).not.toHaveAttribute("aria-current");
  await user.click(back);

  expect(await heading("設定")).toBeVisible();
  expect(window.location.pathname).toBe("/settings");
});

test.each([
  "/settings",
  "/settings/display-name",
  "/settings/members",
  "/settings/group-name",
])("所属がなければメニューはなく、%sは/に移る", async (path) => {
  renderAt(path, null);

  expect(await heading("はじめの設定")).toBeVisible();
  expect(window.location.pathname).toBe("/");
  expect(queryMenu()).not.toBeInTheDocument();
});

test.each([
  ["所属がある", sampleGroup],
  ["所属がない", null],
])("知らないURLは、%s人にも見つからないと出る", async (_, group) => {
  renderAt("/nowhere", group);

  expect(await screen.findByText("ページが見つかりません")).toBeVisible();
  expect(queryMenu() !== null).toBe(group !== null);
});

test("表示名を保存すると設定に戻って伝え、どの画面も新しい名前になる", async () => {
  const { session, routes, fetch, user } = renderAt("/settings/display-name");
  let sent: unknown;
  routes["PATCH /api/groups/g1/members/me"] = (body) => {
    sent = body;
    session.group = renamed;
    return json(renamed);
  };
  await heading("表示名");
  const input = screen.getByLabelText("表示名");
  expect(input).toHaveValue("たろう");
  expect(input).toHaveAccessibleDescription(
    "カレンダーなどの切り替えに出る名前です。相手の画面にも反映されます。",
  );

  await user.clear(input);
  await user.type(input, "　たろすけ {Enter}");

  expect(await heading("設定")).toBeVisible();
  expect(sent).toEqual({ displayName: "たろすけ" });
  expect(patches(fetch)).toHaveLength(1);
  expect(screen.getByRole("status")).toHaveTextContent("保存しました");
  expect(screen.getByRole("link", { name: /表示名/ })).toHaveTextContent(
    "たろすけ",
  );

  // jsdomにはAnimationEventがないので、Reactは接頭辞の付いた名前で待つ。
  fireEvent(
    notice() as HTMLElement,
    new Event("webkitAnimationEnd", { bubbles: true }),
  );
  expect(screen.queryByText("保存しました")).not.toBeInTheDocument();

  // カレンダーを経ても、ほかの画面に新しい名前が出る。
  await user.click(menuLink("カレンダー"));
  await findHome();
  await user.click(menuLink("設定"));
  await user.click(await screen.findByRole("link", { name: /メンバーと招待/ }));
  expect(await screen.findByText("たろすけ")).toBeVisible();
});

test("保存した後にほかの画面へ移ると、「保存しました」は残らない", async () => {
  const { session, routes, user } = renderAt("/settings/display-name");
  routes["PATCH /api/groups/g1/members/me"] = saveRenamed(session);
  await heading("表示名");
  await user.click(save());
  await heading("設定");

  await user.click(screen.getByRole("link", { name: /表示名/ }));
  await user.click(await screen.findByRole("link", { name: "戻る" }));
  await heading("設定");

  expect(screen.queryByText("保存しました")).not.toBeInTheDocument();
});

test("メンバーと招待に、グループ名の行と、参加した順のメンバーが出る", async () => {
  renderAt("/settings/members", { ...sampleGroup, myMemberId: "m2" });
  await heading("メンバーと招待");

  expect(screen.getByRole("link", { name: /グループ名/ })).toHaveTextContent(
    "ふたりの家",
  );
  expect(
    within(screen.getByRole("main"))
      .getAllByRole("listitem")
      .map((item) => item.textContent),
  ).toEqual(["たろう参加済み", "はなこ自分"]);
  expect(screen.getByText("グループに入れるのは2人までです。")).toBeVisible();
});

test("グループ名を保存するとメンバーと招待に戻って伝える", async () => {
  const { session, routes, user } = renderAt("/settings/members");
  let sent: unknown;
  routes["PATCH /api/groups/g1"] = (body) => {
    sent = body;
    session.group = renamed;
    return json(renamed);
  };
  await heading("メンバーと招待");
  await user.click(screen.getByRole("link", { name: /グループ名/ }));
  await heading("グループ名");
  const input = screen.getByLabelText("グループ名");
  expect(input).toHaveValue("ふたりの家");
  expect(input).not.toHaveAccessibleDescription();

  await user.clear(input);
  await user.type(input, "新しい家");
  await user.click(save());

  expect(await heading("メンバーと招待")).toBeVisible();
  expect(sent).toEqual({ name: "新しい家" });
  expect(screen.getByRole("status")).toHaveTextContent("保存しました");
  expect(screen.getByRole("link", { name: /グループ名/ })).toHaveTextContent(
    "新しい家",
  );
});

test("入力が誤っていれば送らず、入力欄の近くに理由を出す", async () => {
  const { fetch, user } = renderAt("/settings/display-name");
  await heading("表示名");
  const input = screen.getByLabelText("表示名");
  await user.clear(input);
  await user.type(input, "　");

  await user.click(save());

  expect(input).toHaveFocus();
  expect(input).toHaveAttribute("aria-invalid", "true");
  expect(input).toHaveAccessibleDescription(/表示名を入力してください/);
  expect(patches(fetch)).toHaveLength(0);

  await user.type(input, "た");
  expect(input).not.toHaveAttribute("aria-invalid");
});

test("サーバーが返した項目の理由を出し、入力は残る", async () => {
  const { routes, user } = renderAt("/settings/group-name");
  routes["PATCH /api/groups/g1"] = () =>
    json(
      {
        error: {
          code: "validation_failed",
          fields: [{ path: "name", message: "サーバーの理由" }],
        },
      },
      400,
    );
  await heading("グループ名");

  await user.click(save());

  const input = screen.getByLabelText("グループ名");
  expect(await screen.findByText("サーバーの理由")).toBeVisible();
  expect(input).toHaveFocus();
  expect(input).toHaveValue("ふたりの家");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("指せる項目がない誤りが返っても、保存できないと伝える", async () => {
  const { routes, user } = renderAt("/settings/display-name");
  routes["PATCH /api/groups/g1/members/me"] = () =>
    json(
      {
        error: {
          code: "validation_failed",
          fields: [{ path: "other", message: "別の項目" }],
        },
      },
      400,
    );
  await heading("表示名");

  await user.click(save());

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "保存できませんでした",
  );
});

test("保存できなければ、この画面に残って理由を出し、もう一度送れる", async () => {
  const { routes, user } = renderAt("/settings/display-name");
  routes["PATCH /api/groups/g1/members/me"] = offline;
  await heading("表示名");
  const input = screen.getByLabelText("表示名");
  await user.type(input, "丸");

  await user.click(save());

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "保存できませんでした。もう一度お試しください",
  );
  expect(input).toHaveValue("たろう丸");
  expect(save()).not.toHaveAttribute("aria-disabled");
  expect(window.location.pathname).toBe("/settings/display-name");
});

test("送っている間は、2回押しても1回しか送らない", async () => {
  const { routes, fetch, user } = renderAt("/settings/display-name");
  routes["PATCH /api/groups/g1/members/me"] = () => new Promise(() => {});
  await heading("表示名");

  await user.dblClick(save());
  await user.type(screen.getByLabelText("表示名"), "{Enter}");

  expect(save()).toHaveAttribute("aria-disabled", "true");
  expect(save()).toBeEnabled();
  expect(patches(fetch)).toHaveLength(1);
});

test("送っている間に戻ったら、後で届いても画面を移さず、名前は反映する", async () => {
  const { session, routes, user } = renderAt("/settings/display-name");
  let respond: (response: Response) => void = () => {};
  routes["PATCH /api/groups/g1/members/me"] = () =>
    new Promise((resolve) => {
      respond = resolve;
    });
  await heading("表示名");
  await user.click(save());
  await user.click(screen.getByRole("link", { name: "戻る" }));
  await user.click(await screen.findByRole("link", { name: /メンバーと招待/ }));
  await heading("メンバーと招待");

  session.group = renamed;
  respond(json(renamed));

  expect(await screen.findByText("たろすけ")).toBeVisible();
  expect(window.location.pathname).toBe("/settings/members");
  expect(screen.queryByText("保存しました")).not.toBeInTheDocument();
});

test("設定からログアウトできる", async () => {
  const { user } = renderAt("/settings");
  await heading("設定");

  await user.click(screen.getByRole("button", { name: "ログアウト" }));

  expect(
    await screen.findByRole("button", { name: /user1@example\.com/ }),
  ).toBeVisible();
});

test("戻るで離れて進むで開き直しても、「保存しました」は出ない", async () => {
  await saveGroupName();

  // 保存の後は入力の画面を置き換えるので、1つ前も同じ画面になる。
  await travel(-1);
  await travel(-1);
  await heading("設定");
  expect(notice()).not.toBeInTheDocument();
  await travel(1);

  await heading("メンバーと招待");
  expect(notice()).not.toBeInTheDocument();
});

test("メニューで離れて戻っても、「保存しました」は出ない", async () => {
  const { user } = await saveGroupName();

  await user.click(menuLink("設定"));
  await heading("設定");
  expect(notice()).not.toBeInTheDocument();
  await travel(-1);

  await heading("メンバーと招待");
  expect(notice()).not.toBeInTheDocument();
});

test("知らせる枠は入力の画面からあり、中身だけが変わる", async () => {
  const { session, routes, user } = renderAt("/settings/display-name");
  routes["PATCH /api/groups/g1/members/me"] = saveRenamed(session);
  await heading("表示名");
  const region = screen.getByRole("status");
  expect(region).toBeEmptyDOMElement();

  await user.click(save());
  await heading("設定");

  expect(screen.getByRole("status")).toBe(region);
  expect(region).toHaveTextContent("保存しました");
});

test("保存した後に戻っても、入力の画面は開かない", async () => {
  const { session, routes, user } = renderAt("/");
  routes["PATCH /api/groups/g1/members/me"] = saveRenamed(session);
  await findHome();
  await user.click(menuLink("設定"));
  await user.click(await screen.findByRole("link", { name: /表示名/ }));
  await heading("表示名");
  await user.click(save());
  await heading("設定");

  await travel(-1);
  expect(
    screen.queryByRole("heading", { name: "表示名" }),
  ).not.toBeInTheDocument();
  await travel(-1);

  expect(await findHome()).toBeVisible();
});

test.each([
  ["/", HOME_HEADING],
  ["/settings", "設定"],
  ["/settings/members", "メンバーと招待"],
])("最初に開いたときは、見出しに移らない: %s", async (path, name) => {
  renderAt(path);
  await heading(name);

  expect(document.body).toHaveFocus();
});

test("画面を移ると、新しい画面の見出しに移る", async () => {
  const { session, routes, user } = renderAt("/");
  routes["PATCH /api/groups/g1/members/me"] = saveRenamed(session);
  await findHome();
  const focused = async (name: string) => {
    const target = await heading(name);
    await waitFor(() => expect(target).toHaveFocus());
  };

  await user.click(menuLink("設定"));
  await focused("設定");
  await user.click(screen.getByRole("link", { name: /表示名/ }));
  await focused("表示名");
  await user.click(save());
  await focused("設定");
  await user.click(screen.getByRole("link", { name: /メンバーと招待/ }));
  await focused("メンバーと招待");
  await user.click(screen.getByRole("link", { name: "戻る" }));
  await focused("設定");
  await travel(-1);
  await focused("メンバーと招待");
});

test("見つからない画面からの移動でも、見出しに移る", async () => {
  const { user } = renderAt("/nowhere");
  await user.click(
    await screen.findByRole("link", { name: "カレンダーへ戻る" }),
  );

  const target = await findHome();
  await waitFor(() => expect(target).toHaveFocus());
});

test("先に送った保存の応答が後から届いても、変えた名前は元に戻らない", async () => {
  const { session, routes, user } = renderAt("/settings/display-name");
  let answerFirst = (_: Response) => {};
  await heading("表示名");
  routes["PATCH /api/groups/g1/members/me"] = () => {
    session.group = { ...sampleGroup, members: renamed.members };
    return new Promise((resolve) => {
      answerFirst = resolve;
    });
  };
  await user.click(save());
  const staleGroup = session.group;
  await user.click(screen.getByRole("link", { name: "戻る" }));
  await user.click(await screen.findByRole("link", { name: /メンバーと招待/ }));
  await user.click(await screen.findByRole("link", { name: /グループ名/ }));
  await heading("グループ名");
  routes["PATCH /api/groups/g1"] = () => {
    // DBには両方とも保存できている。
    session.group = renamed;
    return json(renamed);
  };
  await user.click(save());
  await heading("メンバーと招待");

  await act(async () => {
    answerFirst(json(staleGroup));
    // 古い内容がキャッシュに入るところまで進める。
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  await waitFor(() =>
    expect(screen.getByRole("link", { name: /グループ名/ })).toHaveTextContent(
      "新しい家",
    ),
  );
  expect(screen.getByText("たろすけ")).toBeVisible();
});
