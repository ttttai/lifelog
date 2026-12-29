import type { Group } from "@lifelog/contract";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";
import { apiError, json, offline, sampleGroup, stubSession } from "../test-api";
import { findHome } from "../test-home";
import { App } from "./app";

const TOKEN = "t".repeat(43);
const URL_TEXT = `${window.location.origin}/invite/${TOKEN}`;
const issued = { token: TOKEN, expiresAt: "2027-01-05T11:15:00.000Z" };
const alone: Group = {
  ...sampleGroup,
  members: sampleGroup.members.slice(0, 1),
};
const joinedGroup: Group = { ...sampleGroup, myMemberId: "m2" };

afterEach(() => {
  Reflect.deleteProperty(navigator, "share");
});

function renderAt(
  path: string,
  { email = "user1@example.com" as string | null, group = null } = {} as {
    email?: string | null;
    group?: Group | null;
  },
) {
  window.history.replaceState(null, "", path);
  const api = stubSession(email ?? undefined, group);
  const user = userEvent.setup();
  render(<App />);
  return { ...api, user };
}

const heading = (name: string) => screen.findByRole("heading", { name });
const button = (name: string) => screen.getByRole("button", { name });
const findButton = (name: string) => screen.findByRole("button", { name });
const queryMenu = () => screen.queryByRole("navigation", { name: "メニュー" });
const calls = (fetch: ReturnType<typeof stubSession>["fetch"], path: string) =>
  fetch.mock.calls.filter(([called]) => called === path);
const stubShare = (share: (data: ShareData) => Promise<void>) =>
  Object.defineProperty(navigator, "share", {
    value: share,
    configurable: true,
  });

describe("グループを作った直後", () => {
  const INVITE = "/api/groups/g1/invitations";

  async function createGroup(create: () => Response = () => json(issued, 201)) {
    const view = renderAt("/", { email: "user1@example.com" });
    view.routes["POST /api/groups"] = () => {
      view.session.group = alone;
      return json(alone, 201);
    };
    view.routes[`POST ${INVITE}`] = create;
    await heading("はじめの設定");
    await view.user.type(screen.getByLabelText("あなたの表示名"), "たろう");
    await view.user.type(screen.getByLabelText("グループ名"), "ふたりの家");
    await view.user.click(button("グループを作る"));
    await heading("相手を招待");
    return view;
  }

  test("招待の画面にリンクが出て、下のメニューは出ない", async () => {
    const { fetch } = await createGroup();

    expect(await screen.findByText(URL_TEXT)).toBeVisible();
    expect(screen.getByText("このリンクを相手に送ってください")).toBeVisible();
    expect(
      screen.getByText(/使えるのは1回だけで、期限は7日です。/),
    ).toHaveTextContent("あとで設定から送ることもできます。");
    expect(window.location.pathname).toBe("/invite-partner");
    expect(queryMenu()).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "相手を招待" })).toHaveFocus();
    expect(calls(fetch, INVITE)).toHaveLength(1);
  });

  test("カレンダーへ進むと、戻る操作で招待の画面に戻らない", async () => {
    const { fetch, user } = await createGroup();
    const length = window.history.length;

    await user.click(button("カレンダーへ進む"));

    expect(await findHome()).toBeVisible();
    expect(window.history.length).toBe(length);
    expect(queryMenu()).toBeInTheDocument();
    expect(calls(fetch, INVITE)).toHaveLength(1);
  });

  test("リンクを作れなければ理由を出し、もう一度試せて、先にも進める", async () => {
    let failing = true;
    const { fetch, user } = await createGroup(() => {
      if (failing) return apiError("internal_error", 500);
      return json(issued, 201);
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "招待リンクを作れませんでした",
    );
    expect(button("カレンダーへ進む")).toBeEnabled();

    failing = false;
    await user.click(button("もう一度試す"));

    expect(await screen.findByText(URL_TEXT)).toBeVisible();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(calls(fetch, INVITE)).toHaveLength(2);
  });

  test("開き直すとリンクは消えているので、カレンダーに移る", async () => {
    renderAt("/invite-partner", { group: alone });

    expect(await findHome()).toBeVisible();
    expect(window.location.pathname).toBe("/");
  });
});

describe("メンバーと招待", () => {
  const INVITE = "POST /api/groups/g1/invitations";

  async function open(group = alone) {
    const view = renderAt("/settings/members", { group });
    view.routes[INVITE] = () => json(issued, 201);
    await heading("メンバーと招待");
    return view;
  }

  const WARNING = "新しく作ると、前に作ったリンクは使えなくなります。";

  test("作る前から、前のリンクが使えなくなることを伝える", async () => {
    await open();

    expect(button("招待リンクを作る")).toBeVisible();
    expect(screen.getByText(WARNING)).toBeVisible();
  });

  test("作り直しに失敗しても、前のリンクは残して理由を出す", async () => {
    const { routes, user } = await open();
    await user.click(button("招待リンクを作る"));
    await screen.findByText(URL_TEXT);
    routes[INVITE] = offline;

    await user.click(button("作り直す"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "作り直せませんでした。前のリンクは使えなくなっている可能性があります。もう一度お試しください",
    );
    expect(screen.getByText(URL_TEXT)).toBeVisible();
    expect(screen.getByText("1月5日 20:15まで")).toBeVisible();
    expect(button("作り直す")).toBeEnabled();
  });

  test("1人のときは招待リンクを作れて、期限を日本時間で出す", async () => {
    const { user } = await open();

    await user.click(button("招待リンクを作る"));

    expect(await screen.findByText(URL_TEXT)).toBeVisible();
    expect(screen.getByText("1月5日 20:15まで")).toBeVisible();
    expect(button("リンクを共有する")).toBeVisible();
    expect(screen.getAllByText(/使えなくなります/)).toHaveLength(1);
  });

  test("作り直すと、新しいリンクになる", async () => {
    const { routes, user } = await open();
    await user.click(button("招待リンクを作る"));
    await screen.findByText(URL_TEXT);
    routes[INVITE] = () => json({ ...issued, token: "n".repeat(43) }, 201);

    await user.click(button("作り直す"));

    expect(
      await screen.findByText(
        `${window.location.origin}/invite/${"n".repeat(43)}`,
      ),
    ).toBeVisible();
    expect(screen.queryByText(URL_TEXT)).not.toBeInTheDocument();
  });

  test("作っている間に押しても、1回しか送らない", async () => {
    const { routes, fetch, user } = await open();
    routes[INVITE] = () => new Promise(() => {});

    await user.dblClick(button("招待リンクを作る"));

    expect(button("招待リンクを作る")).toHaveAttribute("aria-disabled", "true");
    expect(calls(fetch, "/api/groups/g1/invitations")).toHaveLength(1);
  });

  test("作れなければ理由を出す", async () => {
    const { routes, user } = await open();
    routes[INVITE] = offline;

    await user.click(button("招待リンクを作る"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "招待リンクを作れませんでした。もう一度お試しください",
    );
  });

  test("その間に2人になっていたら、読み直して招待を出さない", async () => {
    const { session, routes, user } = await open();
    routes[INVITE] = () => {
      session.group = sampleGroup;
      return apiError("group_full", 409);
    };

    await user.click(button("招待リンクを作る"));

    expect(await screen.findByText("はなこ")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "招待リンクを作る" }),
    ).not.toBeInTheDocument();
  });

  test("2人いるときは招待を出さない", async () => {
    await open(sampleGroup);

    expect(
      screen.queryByRole("button", { name: "招待リンクを作る" }),
    ).not.toBeInTheDocument();
  });
});

describe("リンクの共有", () => {
  async function openLink() {
    const view = renderAt("/settings/members", { group: alone });
    view.routes["POST /api/groups/g1/invitations"] = () => json(issued, 201);
    await view.user.click(await findButton("招待リンクを作る"));
    await screen.findByText(URL_TEXT);
    return view;
  }
  // 保存の知らせの欄と区別して、共有ボタンの次の欄を見る。
  const status = () => {
    const region = button("リンクを共有する").nextElementSibling as HTMLElement;
    expect(region).toHaveAttribute("role", "status");
    return region;
  };

  test("共有が使えれば、リンクを渡す", async () => {
    const share = vi.fn(async () => {});
    stubShare(share);
    const { user } = await openLink();

    await user.click(button("リンクを共有する"));

    expect(share).toHaveBeenCalledWith({ url: URL_TEXT });
    expect(status()).toBeEmptyDOMElement();
  });

  test("共有をやめても、失敗にしない", async () => {
    stubShare(async () => {
      throw new DOMException("cancel", "AbortError");
    });
    const { user } = await openLink();
    const write = vi.spyOn(navigator.clipboard, "writeText");

    await user.click(button("リンクを共有する"));

    expect(status()).toBeEmptyDOMElement();
    expect(write).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  test("共有がなければコピーして、置いてある欄で伝える", async () => {
    const { user } = await openLink();
    const region = status();

    await user.click(button("リンクを共有する"));

    await waitFor(() => expect(region).toHaveTextContent("コピーしました"));
    expect(await navigator.clipboard.readText()).toBe(URL_TEXT);
  });

  test("コピーできなければ、選んでコピーするように伝える", async () => {
    const { user } = await openLink();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error());

    await user.click(button("リンクを共有する"));

    await waitFor(() =>
      expect(status()).toHaveTextContent(
        "コピーできませんでした。リンクを選んでコピーしてください",
      ),
    );
    expect(screen.getByText(URL_TEXT)).toHaveClass("select-all");
  });
});

describe("招待されたリンクを開く", () => {
  const PATH = `/invite/${TOKEN}`;
  const PREVIEW = "POST /api/invitations/preview";
  const ACCEPT = "POST /api/invitations/accept";
  const found = {
    groupId: "g1",
    groupName: "ふたりの家",
    inviterName: "たろう",
  };
  const displayName = () => screen.getByLabelText("あなたの表示名");

  async function openInvitation() {
    const view = renderAt(PATH, { email: "user2@example.com" });
    let sent: unknown;
    view.routes[PREVIEW] = (body) => {
      sent = body;
      return json(found);
    };
    await heading("「ふたりの家」に参加");
    expect(sent).toEqual({ token: TOKEN });
    return view;
  }

  test("グループ名と招待した人が出て、参加するとカレンダーに移る", async () => {
    const { session, routes, user } = await openInvitation();
    let sent: unknown;
    routes[ACCEPT] = (body) => {
      sent = body;
      session.group = joinedGroup;
      return json(joinedGroup);
    };
    expect(screen.getByText("たろうさんから招待されています")).toBeVisible();
    expect(displayName()).toHaveAccessibleDescription(
      "カレンダーの切り替えに出る名前です",
    );
    expect(queryMenu()).not.toBeInTheDocument();
    const length = window.history.length;

    await user.type(displayName(), "　はなこ ");
    await user.click(button("参加する"));

    expect(await findHome()).toBeVisible();
    expect(sent).toEqual({ token: TOKEN, displayName: "はなこ" });
    expect(window.location.pathname).toBe("/");
    expect(window.history.length).toBe(length);
    // 参加した人として扱われる。
    await user.click(screen.getByRole("link", { name: "設定" }));
    expect(
      await screen.findByRole("link", { name: /表示名/ }),
    ).toHaveTextContent("はなこ");
  });

  test("表示名が空白だけなら送らず、理由を出す", async () => {
    const { fetch, user } = await openInvitation();
    await user.type(displayName(), "　");

    await user.click(button("参加する"));

    expect(displayName()).toHaveFocus();
    expect(displayName()).toHaveAccessibleDescription(
      "表示名を入力してください カレンダーの切り替えに出る名前です",
    );
    expect(calls(fetch, "/api/invitations/accept")).toHaveLength(0);
  });

  test("送っている間に押しても1回しか送らない", async () => {
    const { routes, fetch, user } = await openInvitation();
    routes[ACCEPT] = () => new Promise(() => {});
    await user.type(displayName(), "はなこ");
    await user.dblClick(button("参加する"));
    expect(button("参加する")).toHaveAttribute("aria-disabled", "true");
    expect(calls(fetch, "/api/invitations/accept")).toHaveLength(1);
  });

  // 参加はできたのに、応答が届かなかった状態。
  test.each([
    ["すぐに読み直せる", false],
    ["もう一度押したときに読み直せる", true],
  ])(
    "応答が失われても、参加できていればカレンダーに移る: %s",
    async (_, meLost) => {
      const { session, routes, user } = await openInvitation();
      const me = routes["GET /api/me"] as NonNullable<(typeof routes)[string]>;
      routes[ACCEPT] = () => {
        // 確認した後に名前が変わっていても、同じグループとわかる。
        session.group = { ...joinedGroup, name: "新しい家" };
        if (meLost) routes["GET /api/me"] = offline;
        throw new TypeError("Failed to fetch");
      };
      await user.type(displayName(), "はなこ");
      const length = window.history.length;
      await user.click(button("参加する"));
      if (meLost) {
        await screen.findByRole("alert");
        routes["GET /api/me"] = me;
        routes[ACCEPT] = () => apiError("invitation_used", 410);
        await user.click(button("参加する"));
      }

      expect(await findHome()).toBeVisible();
      expect(window.location.pathname).toBe("/");
      expect(window.history.length).toBe(length);
    },
  );

  test("別のグループに入っていたら、カレンダーに移さず理由を出す", async () => {
    const { session, routes, user } = await openInvitation();
    routes[ACCEPT] = () => {
      session.group = { ...joinedGroup, id: "g2" };
      return apiError("already_in_group", 409);
    };
    await user.type(displayName(), "はなこ");

    await user.click(button("参加する"));

    expect(
      await heading("すでにグループに入っているため、参加できません"),
    ).toBeVisible();
    expect(window.location.pathname).toBe(PATH);
  });

  test("通信に失敗したら理由を出し、入力は残る", async () => {
    const { routes, user } = await openInvitation();
    routes[ACCEPT] = offline;
    await user.type(displayName(), "はなこ");

    await user.click(button("参加する"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "参加できませんでした。もう一度お試しください",
    );
    expect(displayName()).toHaveValue("はなこ");
  });

  test.each([
    [
      "invitation_used",
      410,
      "この招待リンクは使用済みです。新しいリンクを作ってもらってください",
    ],
    [
      "invitation_expired",
      410,
      "この招待リンクは期限が切れています。新しいリンクを作ってもらってください",
    ],
    [
      "invitation_revoked",
      410,
      "この招待リンクは無効になりました。新しいリンクを使ってください",
    ],
    [
      "invitation_not_found",
      404,
      "招待リンクが正しくありません。リンクをもう一度確かめてください",
    ],
    ["group_full", 409, "このグループには、すでに2人が参加しています"],
  ])(
    "断られたら理由を出し、はじめの設定に移れる: %s",
    async (code, status, text) => {
      const { routes, user } = renderAt(PATH, { email: "user2@example.com" });
      routes[PREVIEW] = () => apiError(code, status);

      expect(await heading(text)).toBeVisible();
      expect(screen.queryByLabelText("あなたの表示名")).not.toBeInTheDocument();
      await user.click(screen.getByRole("link", { name: "はじめの設定へ" }));

      expect(await heading("はじめの設定")).toBeVisible();
    },
  );

  test("すでに入っている人には理由を出し、カレンダーに移れる", async () => {
    const { routes, user } = renderAt(PATH, { group: sampleGroup });
    routes[PREVIEW] = () => apiError("already_in_group", 409);

    expect(
      await heading("すでにグループに入っているため、参加できません"),
    ).toBeVisible();
    await user.click(screen.getByRole("link", { name: "カレンダーへ" }));

    expect(await findHome()).toBeVisible();
  });

  test("参加のときに断られても、理由の画面になる", async () => {
    const { routes, user } = await openInvitation();
    routes[ACCEPT] = () => apiError("invitation_used", 410);
    await user.type(displayName(), "はなこ");

    await user.click(button("参加する"));

    const reason = await heading(
      "この招待リンクは使用済みです。新しいリンクを作ってもらってください",
    );
    expect(reason).toHaveFocus();
  });

  test("確認できなければ、もう一度試せる", async () => {
    const { routes, user } = renderAt(PATH, { email: "user2@example.com" });
    routes[PREVIEW] = offline;
    await findButton("もう一度試す");
    routes[PREVIEW] = () => json(found);

    await user.click(button("もう一度試す"));

    expect(await heading("「ふたりの家」に参加")).toBeVisible();
  });

  test("ログインしていなければログイン画面が出て、ログイン後に同じ招待が出る", async () => {
    const { routes, user } = renderAt(PATH, { email: null });
    routes[PREVIEW] = () => json(found);

    await user.click(
      await screen.findByRole("button", { name: /user2@example\.com/ }),
    );

    expect(await heading("「ふたりの家」に参加")).toBeVisible();
    expect(window.location.pathname).toBe(PATH);
  });

  test("別の利用者でログインし直せる", async () => {
    const { user } = await openInvitation();

    await user.click(button("ログアウト"));

    expect(
      await screen.findByRole("button", { name: /user1@example\.com/ }),
    ).toBeVisible();
    expect(window.location.pathname).toBe(PATH);
  });
});
