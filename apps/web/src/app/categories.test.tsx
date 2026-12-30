import type { Category, CategoryDraft } from "@lifelog/contract";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  apiError,
  json,
  offline,
  sampleCategory,
  sampleEvent,
  sampleGroup,
  stubSession,
} from "../test-api";
import { findHome } from "../test-home";
import { App } from "./app";

const LIST = "/settings/categories";
const CATEGORIES = "/api/groups/g1/categories";
const ORDER = `PUT ${CATEGORIES}/order`;

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["Date", "setTimeout", "clearTimeout"],
    shouldAdvanceTime: true,
    advanceTimeDelta: 20,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const trip = sampleCategory({ id: "trip", name: "旅行", color: "sky" });
const work = sampleCategory({ id: "work", name: "仕事", color: "red" });
const old = sampleCategory({
  id: "old",
  name: "習い事",
  color: "orange",
  hidden: true,
});
const hospital = sampleCategory({ id: "hospital", name: "通院" });
const food = sampleCategory({ id: "food", kind: "expense", name: "食費" });
const rent = sampleCategory({
  id: "rent",
  kind: "expense",
  name: "住居",
  color: "blue",
});
const salary = sampleCategory({ id: "salary", kind: "income", name: "給与" });
const ALL = [trip, food, salary, work, rent];

// カテゴリを並び順で覚えて返す、小さなサーバー。
function renderAt(
  path: string,
  initial: Category[] = [trip, work, old, hospital],
) {
  window.history.pushState(null, "", path);
  const api = stubSession("user1@example.com", sampleGroup);
  const { routes } = api;
  const server = { categories: initial };
  const ofKind = (kind: unknown) =>
    server.categories.filter((each) => each.kind === kind);
  const put =
    (id: string, update: (current: Category, body: never) => Category) =>
    (body: unknown) => {
      const current = server.categories.find((each) => each.id === id);
      if (!current) return apiError("not_found", 404);
      const next = update(current, body as never);
      server.categories = server.categories.map((each) =>
        each.id === id ? next : each,
      );
      return json(next);
    };
  const addRoutes = (id: string) => {
    routes[`PUT ${CATEGORIES}/${id}`] = put(
      id,
      (current, draft: CategoryDraft) => ({ ...current, ...draft }),
    );
    routes[`PUT ${CATEGORIES}/${id}/visibility`] = put(
      id,
      (current, body: { hidden: boolean }) => ({ ...current, ...body }),
    );
  };
  for (const { id } of initial) addRoutes(id);
  routes[`GET ${CATEGORIES}`] = (_, url) => {
    return json({ categories: ofKind(url.searchParams.get("kind")) });
  };
  routes[`POST ${CATEGORIES}`] = (body) => {
    const created = { ...(body as Category), id: "new", hidden: false };
    addRoutes("new");
    server.categories = [...server.categories, created];
    return json(created, 201);
  };
  routes[ORDER] = (body) => {
    const { kind, categoryIds } = body as {
      kind: string;
      categoryIds: string[];
    };
    const ids = new Set(categoryIds);
    const current = ofKind(kind);
    if (ids.size !== current.length || current.some(({ id }) => !ids.has(id))) {
      return apiError("version_conflict", 409);
    }
    server.categories = [
      ...server.categories.filter((each) => each.kind !== kind),
      ...categoryIds.flatMap((id) => current.filter((each) => each.id === id)),
    ];
    return json({ categories: ofKind(kind) });
  };
  render(<App />);
  return {
    ...api,
    server,
    user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }),
    sent: (method: string, path = "") =>
      api.fetch.mock.calls
        .filter(([url, init]) => init.method === method && url.endsWith(path))
        .map(([, init]) => JSON.parse(init.body as string)),
  };
}

const heading = (name: string) =>
  screen.findByRole("heading", { level: 1, name });
const field = (name: string) => screen.getByLabelText(name);
const button = (name: string) => screen.getByRole("button", { name });
const link = (name: string | RegExp) => screen.findByRole("link", { name });
const radio = (name: string) => screen.getByRole("radio", { name });
const handle = (name: string) => button(`${name}を並び替える`);
// メニューの項目は除く。
const rows = () => within(screen.getByRole("main")).getAllByRole("listitem");
const names = () =>
  rows().map((row) => {
    const { queryByRole, getByRole } = within(row);
    const mark = queryByRole("button", { name: /並び替える$/ }) ? "" : "*";
    return mark + getByRole("link").textContent;
  });
const said = () =>
  screen
    .getAllByRole("status")
    .map(({ textContent }) => textContent)
    .join("");
const openList = async () => {
  await heading("カテゴリ");
  await waitFor(() => expect(names().length).toBeGreaterThan(0));
};
const skipRetries = () => act(() => vi.advanceTimersByTimeAsync(10_000));
const refocusWindow = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
    window.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(1000);
  });

// 答える時を選べるようにする。
function hold(routes: ReturnType<typeof renderAt>["routes"], key: string) {
  const handler = routes[key] ?? offline;
  const waiting: (() => void)[] = [];
  routes[key] = (body, url) =>
    new Promise((resolve, reject) => {
      waiting.push(() => {
        try {
          resolve(handler(body, url));
        } catch (error) {
          reject(error);
        }
      });
    });
  return () =>
    act(async () => {
      waiting.shift()?.();
      await vi.advanceTimersByTimeAsync(50);
    });
}

test("設定の「予定と家計簿」の「カテゴリ」から、並び順の一覧を開いて戻れる", async () => {
  const { user } = renderAt("/settings");
  await heading("設定");
  expect(
    screen.getByRole("heading", { level: 2, name: "予定と家計簿" }),
  ).toBeInTheDocument();
  const row = await link(/^カテゴリ/);
  expect(row).toHaveTextContent("カテゴリ予定、支出、収入");
  await user.click(row);
  await openList();

  expect(names()).toEqual(["旅行", "仕事", "通院", "*習い事"]);
  expect(
    within(screen.getByRole("region", { name: "非表示のカテゴリ" })).getByRole(
      "button",
      { name: "習い事を表示する" },
    ),
  ).toBeInTheDocument();
  expect(screen.getByRole("navigation", { name: "メニュー" })).toHaveClass(
    "max-md:hidden",
  );
  expect(
    screen.getByText(/非表示にしても、付けてある予定は残ります。/),
  ).toBeInTheDocument();

  await user.click(await link("戻る"));
  await heading("設定");
});

test("1件もなければ、何に使うかを伝え、そこから追加できる", async () => {
  const { user, sent } = renderAt(LIST, []);
  expect(
    await screen.findByText(
      "予定に付けるカテゴリを作ると、カレンダーを色で見分けられます",
    ),
  ).toBeInTheDocument();
  await user.click(await link("カテゴリを追加"));
  await heading("カテゴリを追加");
  await user.type(await screen.findByLabelText("名前"), " 旅行 ");
  expect(radio("赤")).toBeChecked();
  await user.click(radio("水色"));
  await user.click(button("保存"));

  await openList();
  expect(names()).toEqual(["旅行"]);
  expect(sent("POST")).toEqual([{ kind: "event", name: "旅行", color: "sky" }]);
  expect(said()).toContain("保存しました");
  // 見える知らせ。
  expect(
    screen.getByText("保存しました", { ignore: "[role=status]" }),
  ).toBeInTheDocument();
});

test("追加では、まだ使っていない一番前の色を選んでおき、24色の名前を読み上げる", async () => {
  const { user } = renderAt(LIST);
  await openList();
  await user.click(await link("カテゴリを追加"));
  await heading("カテゴリを追加");
  await screen.findByLabelText("名前");

  // 赤と、非表示のもののオレンジは使っている。
  expect(radio("黄土")).toBeChecked();
  expect(
    within(screen.getByRole("group", { name: "色" }))
      .getAllByRole("radio")
      .map((each) => each.getAttribute("aria-label"))
      .join("、"),
  ).toBe(
    "赤、オレンジ、黄土、黄緑、緑、青緑、水色、青、紫、赤紫、ピンク、グレー、桃、黄、若草、ミント、明るい水色、ラベンダー、えんじ、茶、オリーブ、深緑、紺、黒",
  );
  expect(screen.getByRole("group", { name: "色" })).toHaveAccessibleDescription(
    "選んだ色は、カレンダーの予定に使います。",
  );
});

test("選んだ色だけにチェックを出し、薄い色では濃い印にする", async () => {
  const { user } = renderAt(`${LIST}/trip`);
  await screen.findByLabelText("名前");
  const mark = (name: string) =>
    radio(name).parentElement?.querySelector("svg")?.parentElement;

  await user.click(radio("紺"));
  expect(mark("紺")).toHaveClass("text-white");
  expect(mark("ラベンダー")).toHaveClass("text-transparent");

  await user.click(radio("ラベンダー"));
  expect(mark("ラベンダー")).toHaveClass("text-ink");
  expect(mark("紺")).toHaveClass("text-transparent");
});

test("名前と色を変えて保存すると、一覧に戻って出る", async () => {
  const { user, sent } = renderAt(LIST);
  await openList();
  await user.click(await link("旅行"));
  await heading("カテゴリを編集");
  expect(await screen.findByLabelText("名前")).toHaveValue("旅行");
  expect(radio("水色")).toBeChecked();
  await user.type(field("名前"), "2");
  await user.click(radio("紫"));
  await user.click(button("保存"));

  await openList();
  expect(names()).toEqual(["旅行2", "仕事", "通院", "*習い事"]);
  expect(sent("PUT")).toEqual([{ name: "旅行2", color: "violet" }]);
});

test("保存を待たずにカレンダーへ移っても、済んだら予定を読み直す", async () => {
  const { user, routes, fetch } = renderAt(`${LIST}/trip`);
  const eventReads = () =>
    fetch.mock.calls.filter(([url]) => url.includes("/events?")).length;
  await user.type(await screen.findByLabelText("名前"), "2");
  const finish = hold(routes, `PUT ${CATEGORIES}/trip`);
  await user.click(button("保存"));
  await user.click(await link("カレンダー"));
  await findHome();
  await act(() => vi.advanceTimersByTimeAsync(1000));
  const before = eventReads();
  await finish();

  await waitFor(() => expect(eventReads()).toBeGreaterThan(before));
});

test.each(["food", "salary"])(
  "支出や収入のカテゴリ（%s）を変えても、予定は読み直さない",
  async (id) => {
    const kind = id === "food" ? "expense" : "income";
    const { user, routes, fetch, server } = renderAt(
      `${LIST}/${id}?kind=${kind}`,
      ALL,
    );
    const eventReads = () =>
      fetch.mock.calls.filter(([url]) => url.includes("/events?")).length;
    await user.type(await screen.findByLabelText("名前"), "2");
    const finish = hold(routes, `PUT ${CATEGORIES}/${id}`);
    await user.click(button("保存"));
    await user.click(await link("カレンダー"));
    await findHome();
    await act(() => vi.advanceTimersByTimeAsync(1000));
    const before = eventReads();
    expect(before).toBeGreaterThan(0);
    await finish();
    await act(() => vi.advanceTimersByTimeAsync(1000));

    expect(server.categories.find((each) => each.id === id)?.name).toMatch(
      /2$/,
    );
    expect(eventReads()).toBe(before);
  },
);

test("保存を待たずに開いていた予定へ戻っても、済んだらその予定を読み直す", async () => {
  window.history.pushState(null, "", "/events/e1");
  const { user, routes, fetch } = renderAt(`${LIST}/trip`);
  const path = "/api/groups/g1/events/e1";
  routes[`GET ${path}`] = () => json(sampleEvent({ id: "e1" }));
  routes[`GET ${path}/todos`] = () => json({ todos: [] });
  const reads = () => fetch.mock.calls.filter(([url]) => url === path).length;
  await user.type(await screen.findByLabelText("名前"), "2");
  const finish = hold(routes, `PUT ${CATEGORIES}/trip`);
  await user.click(button("保存"));
  act(() => window.history.back());
  await heading("予定");
  await act(() => vi.advanceTimersByTimeAsync(1000));
  const before = reads();
  expect(before).toBeGreaterThan(0);
  await finish();

  await waitFor(() => expect(reads()).toBeGreaterThan(before));
});

test("並び替えの答えを待つ間に追加しても、追い越して送らない", async () => {
  const { user, routes, sent, server } = renderAt(LIST);
  await openList();
  const finish = hold(routes, ORDER);
  act(() => handle("旅行").focus());
  await user.keyboard("{ArrowDown}");
  await user.click(await link("カテゴリを追加"));
  await user.type(await screen.findByLabelText("名前"), "買い物");
  await user.click(button("保存"));
  await act(() => vi.advanceTimersByTimeAsync(100));
  expect(sent("POST")).toEqual([]);

  await finish();
  await openList();
  expect(names()).toEqual(["仕事", "旅行", "通院", "買い物", "*習い事"]);
  expect(server.categories).toHaveLength(5);
});

test.each([
  [`${LIST}/new`, "キャンセル"],
  [`${LIST}/new`, "保存"],
  [`${LIST}/trip`, "キャンセル"],
  [`${LIST}/trip`, "保存"],
])("%sを直接開いて「%s」を押すと、一覧に移る", async (path, press) => {
  const { user } = renderAt(path);
  await user.type(await screen.findByLabelText("名前"), "a");
  await user.click(button(press));

  await openList();
  expect(window.location.pathname).toBe(LIST);
});

test("名前が正しくなければ送らずに理由を出し、サーバーの理由も出す", async () => {
  const { user, routes, sent } = renderAt(`${LIST}/new`);
  await screen.findByLabelText("名前");
  await user.click(button("保存"));
  expect(field("名前")).toHaveFocus();
  expect(field("名前")).toHaveAccessibleDescription(
    "カテゴリ名を入力してください",
  );
  expect(sent("POST")).toEqual([]);

  routes[`POST ${CATEGORIES}`] = () =>
    json(
      {
        error: {
          code: "validation_failed",
          fields: [{ path: "name", message: "100件までです" }],
        },
      },
      400,
    );
  await user.type(field("名前"), "a");
  await user.click(button("保存"));
  await waitFor(() =>
    expect(field("名前")).toHaveAccessibleDescription("100件までです"),
  );
});

test("保存している間は続けて押しても1回しか送らず、失敗しても入力は残る", async () => {
  const { user, routes, sent } = renderAt(`${LIST}/new`);
  await screen.findByLabelText("名前");
  const create = routes[`POST ${CATEGORIES}`] ?? offline;
  routes[`POST ${CATEGORIES}`] = offline;
  const finish = hold(routes, `POST ${CATEGORIES}`);
  await user.type(field("名前"), "買い物");
  act(() => {
    button("保存").click();
    button("保存").click();
  });
  await waitFor(() =>
    expect(button("保存")).toHaveAttribute("aria-disabled", "true"),
  );
  await user.click(radio("青"));
  expect(radio("青")).not.toBeChecked();
  expect(sent("POST")).toHaveLength(1);
  await finish();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "保存できませんでした。もう一度お試しください",
  );
  expect(field("名前")).toHaveValue("買い物");

  routes[`POST ${CATEGORIES}`] = create;
  await user.click(button("保存"));
  await openList();
  expect(names()).toContain("買い物");
});

test("保存を待たずに戻ると、画面は移らず、済んだら一覧に出る", async () => {
  const { user, routes } = renderAt(LIST);
  await openList();
  await user.click(await link("仕事"));
  await user.type(await screen.findByLabelText("名前"), "2");
  const finish = hold(routes, `PUT ${CATEGORIES}/work`);
  await user.click(button("保存"));
  await user.click(button("キャンセル"));
  await openList();
  await user.click(await link("戻る"));
  await heading("設定");
  await finish();

  expect(await heading("設定")).toBeInTheDocument();
  expect(screen.queryByText("保存しました")).not.toBeInTheDocument();
  await user.click(await link(/^カテゴリ/));
  await openList();
  expect(names()).toContain("仕事2");
});

test.each([
  ["開いたとき", false],
  ["保存するとき", true],
])("ないカテゴリは、%sにそう伝え、一覧に戻れる", async (_, isOpened) => {
  const { user, server } = renderAt(`${LIST}/${isOpened ? "work" : "other"}`);
  await heading("カテゴリを編集");
  if (isOpened) {
    await screen.findByLabelText("名前");
    server.categories = [trip];
    await user.click(button("保存"));
  }
  await screen.findByText("このカテゴリは見つかりません");
  await user.click(await link("カテゴリの一覧へ戻る"));
  await openList();
});

test("一覧を読み込めなければ、試し直せる", async () => {
  const { user, routes } = renderAt(LIST);
  const get = routes[`GET ${CATEGORIES}`] ?? offline;
  routes[`GET ${CATEGORIES}`] = offline;
  await heading("カテゴリ");
  await skipRetries();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "カテゴリを読み込めませんでした",
  );
  routes[`GET ${CATEGORIES}`] = get;
  await user.click(button("もう一度試す"));
  await openList();
});

test("非表示にするとすぐに後ろへ移り、フォーカスは同じカテゴリに残って、戻せる", async () => {
  const { user, routes, server } = renderAt(LIST);
  await openList();
  const finish = hold(routes, `PUT ${CATEGORIES}/trip/visibility`);
  await user.click(button("旅行を非表示にする"));

  // 答えを待たない。並び順は変わらないので、非表示の中でも先頭になる。
  expect(names()).toEqual(["仕事", "通院", "*旅行", "*習い事"]);
  expect(said()).toBe("旅行を非表示にしました");
  await waitFor(() => expect(button("旅行を表示する")).toHaveFocus());
  await finish();
  expect(server.categories[0]?.hidden).toBe(true);
  await vi.advanceTimersByTimeAsync(1000);

  await user.keyboard("{Enter}");
  expect(names()).toEqual(["旅行", "仕事", "通院", "*習い事"]);
  expect(said()).toBe("旅行を表示しました");
  await waitFor(() => expect(button("旅行を非表示にする")).toHaveFocus());
});

test("非表示にできなければ、元に戻して理由を出し、フォーカスも戻る", async () => {
  const { user, routes } = renderAt(LIST);
  await openList();
  routes[`PUT ${CATEGORIES}/work/visibility`] = offline;
  await user.click(button("仕事を非表示にする"));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "「仕事」を非表示にできませんでした。もう一度お試しください",
  );
  expect(names()).toEqual(["旅行", "仕事", "通院", "*習い事"]);
  expect(said()).toBe("");
  await waitFor(() => expect(button("仕事を非表示にする")).toHaveFocus());

  // 続けてすぐに押すと、ダブルタップとして扱われる。
  await vi.advanceTimersByTimeAsync(1000);
  await user.click(button("習い事を表示する"));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("保存の前に始まった読み込みが後から届いても、保存した内容は戻らない", async () => {
  const { user, routes, server } = renderAt(LIST);
  await openList();
  const before = json({ categories: server.categories });
  let answerRead = () => {};
  routes[`GET ${CATEGORIES}`] = () =>
    new Promise((resolve) => {
      answerRead = () => resolve(before);
    });
  await refocusWindow();
  const finishTrip = hold(routes, `PUT ${CATEGORIES}/trip/visibility`);
  // 次の変更を待たせておくと、1つ目の後には読み直さない。
  hold(routes, `PUT ${CATEGORIES}/work/visibility`);
  await user.click(button("旅行を非表示にする"));
  await act(() => vi.advanceTimersByTimeAsync(1000));
  await user.click(button("仕事を非表示にする"));
  await finishTrip();
  await act(async () => {
    answerRead();
    await vi.advanceTimersByTimeAsync(100);
  });

  expect(names()).toEqual(["通院", "*旅行", "*仕事", "*習い事"]);
});

test("グループから外れていたら、一覧での変更でもわかり、最初の画面に移る", async () => {
  const { user, routes, session } = renderAt(LIST);
  await openList();
  routes[`PUT ${CATEGORIES}/trip/visibility`] = () =>
    apiError("not_found", 404);
  session.group = null;
  await user.click(button("旅行を非表示にする"));

  expect(await heading("はじめの設定")).toBeVisible();
});

test("ダブルタップの2回目では、同じ場所に来た次のカテゴリを押さない", async () => {
  const { user, sent } = renderAt(LIST);
  await openList();
  const tap = (name: string) =>
    user.pointer([
      {
        keys: "[MouseLeft]",
        target: button(`${name}を非表示にする`),
        coords: { clientX: 330, clientY: 80 },
      },
    ]);
  await tap("旅行");
  await tap("仕事");

  expect(names()).toEqual(["仕事", "通院", "*旅行", "*習い事"]);
  await waitFor(() => expect(sent("PUT")).toEqual([{ hidden: true }]));
});

test("矢印キーで1つずつ動かし、フォーカスは印に残り、結果を読み上げる", async () => {
  const { user, server } = renderAt(LIST);
  await openList();
  expect(handle("旅行")).toHaveAccessibleDescription(
    "上下の矢印キーでも動かせます",
  );
  act(() => handle("旅行").focus());
  await user.keyboard("{ArrowUp}");
  expect(said()).toBe("");
  await user.keyboard("{ArrowDown}");

  expect(names()).toEqual(["仕事", "旅行", "通院", "*習い事"]);
  expect(said()).toBe("旅行を3件中2番目に移しました");
  expect(handle("旅行")).toHaveFocus();
  await user.keyboard("{ArrowDown}");
  expect(said()).toBe("旅行を3件中3番目に移しました");
  await user.keyboard("{ArrowDown}");
  expect(names()).toEqual(["仕事", "通院", "旅行", "*習い事"]);
  // 非表示のものは、全体の中の場所が変わらない。
  await waitFor(() =>
    expect(server.categories.map(({ id }) => id)).toEqual([
      "work",
      "hospital",
      "old",
      "trip",
    ]),
  );
});

test("続けて並び替えると1つずつ送り、途中は飛ばして、最後の並びが残る", async () => {
  const { user, routes, sent, server } = renderAt(LIST);
  await openList();
  const finish = hold(routes, ORDER);
  act(() => handle("旅行").focus());
  await user.keyboard("{ArrowDown}{ArrowDown}{ArrowUp}{ArrowDown}");
  expect(names()).toEqual(["仕事", "通院", "旅行", "*習い事"]);
  expect(sent("PUT", "/order")).toHaveLength(1);

  await finish();
  // 先の答えが届いても、後の並びのまま。
  expect(names()).toEqual(["仕事", "通院", "旅行", "*習い事"]);
  expect(sent("PUT", "/order")).toHaveLength(2);
  await finish();
  expect(sent("PUT", "/order")).toHaveLength(2);
  expect(server.categories.map(({ id }) => id)).toEqual([
    "work",
    "hospital",
    "old",
    "trip",
  ]);
  await refocusWindow();
  expect(names()).toEqual(["仕事", "通院", "旅行", "*習い事"]);
});

test("並び替えの前に相手が足していたら、読み直して伝え、もう一度並び替えられる", async () => {
  const { user, server } = renderAt(LIST);
  await openList();
  server.categories = [
    ...server.categories,
    sampleCategory({ id: "added", name: "記念日" }),
  ];
  act(() => handle("旅行").focus());
  await user.keyboard("{ArrowDown}");

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "ほかの人が変更したので、読み直しました。もう一度並び替えてください",
  );
  await waitFor(() =>
    expect(names()).toEqual(["旅行", "仕事", "通院", "記念日", "*習い事"]),
  );
  expect(said()).toBe("");
  expect(handle("旅行")).toHaveFocus();
  expect(server.categories[0]?.id).toBe("trip");

  await user.keyboard("{ArrowDown}");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await waitFor(() => expect(server.categories[0]?.id).toBe("work"));
});

test("並び替えを保存できなければ、サーバーの並びに戻して理由を出す", async () => {
  const { user, routes } = renderAt(LIST);
  await openList();
  routes[ORDER] = offline;
  const finish = hold(routes, ORDER);
  act(() => handle("通院").focus());
  await user.keyboard("{ArrowUp}");
  expect(names()).toEqual(["旅行", "通院", "仕事", "*習い事"]);
  await finish();

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "並び替えを保存できませんでした。もう一度お試しください",
  );
  expect(names()).toEqual(["旅行", "仕事", "通院", "*習い事"]);
});

test("先の並び替えに失敗しても、後の並びを保存できれば、失敗と伝えない", async () => {
  const { user, routes, server } = renderAt(LIST);
  await openList();
  const save = routes[ORDER] ?? offline;
  let count = 0;
  routes[ORDER] = (body, url) => {
    count += 1;
    return count === 1 ? offline(body, url) : save(body, url);
  };
  const finish = hold(routes, ORDER);
  act(() => handle("旅行").focus());
  await user.keyboard("{ArrowDown}{ArrowDown}");
  await finish();
  await finish();

  expect(server.categories.at(-1)?.id).toBe("trip");
  expect(names()).toEqual(["仕事", "通院", "旅行", "*習い事"]);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

const kindSwitch = () => screen.getByRole("group", { name: "カテゴリの種類" });
const kindOf = () => within(kindSwitch()).getByRole("radio", { checked: true });
const location = () => window.location.pathname + window.location.search;

test("予定、支出、収入を切り替えると、URLも変わり、フォーカスは残り、履歴は増えない", async () => {
  window.history.pushState(null, "", "/settings");
  const { user } = renderAt(LIST, ALL);
  await openList();
  expect(
    within(kindSwitch())
      .getAllByRole("radio")
      .map((each) => (each as HTMLInputElement).labels?.[0]?.textContent),
  ).toEqual(["予定", "支出", "収入"]);
  expect(kindOf()).toBe(radio("予定"));
  expect(names()).toEqual(["旅行", "仕事"]);

  const before = window.history.length;
  await user.click(radio("支出"));
  await waitFor(() => expect(names()).toEqual(["食費", "住居"]));
  expect(location()).toBe(`${LIST}?kind=expense`);
  expect(kindOf()).toBe(radio("支出"));
  expect(radio("支出")).toHaveFocus();
  await user.keyboard("{ArrowRight}");
  await waitFor(() => expect(names()).toEqual(["給与"]));
  expect(location()).toBe(`${LIST}?kind=income`);
  expect(radio("収入")).toHaveFocus();
  await user.click(radio("予定"));
  await waitFor(() => expect(names()).toEqual(["旅行", "仕事"]));
  expect(location()).toBe(LIST);
  expect(window.history.length).toBe(before);

  await user.click(radio("支出"));
  await waitFor(() => expect(names()).toEqual(["食費", "住居"]));
  act(() => window.history.back());
  await heading("設定");
});

test.each(["event", "todo", ""])(
  "知らない種類や予定を指定したURL（kind=%s）は、予定の一覧を出す",
  async (kind) => {
    renderAt(`${LIST}?kind=${kind}`, ALL);
    await openList();
    expect(kindOf()).toBe(radio("予定"));
    expect(names()).toEqual(["旅行", "仕事"]);
  },
);

test("1件もない種類でも、読み込めない種類でも、ほかの種類に切り替えられる", async () => {
  const { user, routes } = renderAt(LIST, [food]);
  await screen.findByText(/^予定に付けるカテゴリを作ると/);
  await user.click(radio("支出"));
  await openList();
  const get = routes[`GET ${CATEGORIES}`] ?? offline;
  routes[`GET ${CATEGORIES}`] = (body, url) =>
    url.searchParams.get("kind") === "income"
      ? offline(body, url)
      : get(body, url);
  await user.click(radio("収入"));
  await skipRetries();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "カテゴリを読み込めませんでした",
  );
  await user.click(radio("支出"));
  await openList();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

const RECORDS = "選んだ色は、カテゴリ別の集計と一覧に使います。";
test.each([
  [
    "expense",
    "支出に付けるカテゴリを作ると、何に使ったかを集計で見分けられます",
    "食費",
  ],
  [
    "income",
    "収入に付けるカテゴリを作ると、何の収入かを集計で見分けられます",
    "給与",
  ],
])(
  "%sの説明は、空の画面でも、追加でも、一覧の下でも、その種類に合う",
  async (kind, empty, name) => {
    const { user, sent } = renderAt(`${LIST}?kind=${kind}`, []);
    expect(await screen.findByText(empty)).toBeInTheDocument();
    await user.click(await link("カテゴリを追加"));
    await user.type(await screen.findByLabelText("名前"), name);
    expect(
      screen.getByRole("group", { name: "色" }),
    ).toHaveAccessibleDescription(RECORDS);
    await user.click(button("保存"));

    await openList();
    expect(location()).toBe(`${LIST}?kind=${kind}`);
    expect(names()).toEqual([name]);
    expect(sent("POST")).toEqual([{ kind, name, color: "red" }]);
    expect(
      screen.getByText(/非表示にしても、過去の記録は残ります。$/),
    ).toBeInTheDocument();
  },
);

test("追加と並び替えは、開いている種類だけに効く", async () => {
  const { user, sent, server } = renderAt(`${LIST}?kind=expense`, ALL);
  await openList();
  act(() => handle("食費").focus());
  await user.keyboard("{ArrowDown}");
  expect(said()).toBe("食費を2件中2番目に移しました");
  await waitFor(() =>
    expect(sent("PUT", "/order")).toEqual([
      { kind: "expense", categoryIds: ["rent", "food"] },
    ]),
  );
  await user.click(await link("カテゴリを追加"));
  await user.type(await screen.findByLabelText("名前"), "外食");
  // 緑と青は支出で使っている。予定だけで使っている赤は選べる。
  expect(radio("赤")).toBeChecked();
  await user.click(button("保存"));
  await openList();
  await waitFor(() => expect(names()).toEqual(["住居", "食費", "外食"]));

  // 前の種類の読み上げは残らない。
  await user.click(radio("予定"));
  await waitFor(() => expect(names()).toEqual(["旅行", "仕事"]));
  expect(said()).not.toContain("移しました");
  expect(server.categories.filter(({ kind }) => kind === "event")).toEqual([
    trip,
    work,
  ]);
});

test.each([
  ["new", "キャンセル"],
  ["new", "保存"],
  ["food", "キャンセル"],
  ["food", "保存"],
])(
  "支出の%sを一覧から開いて「%s」を押すと、支出の一覧に戻る",
  async (page, press) => {
    const { user } = renderAt(`${LIST}?kind=expense`, ALL);
    await openList();
    const opener = page === "new" ? "カテゴリを追加" : "食費";
    await user.click(await link(opener));
    await user.type(await screen.findByLabelText("名前"), "a");
    expect(location()).toBe(`${LIST}/${page}?kind=expense`);
    await user.click(button(press));
    await openList();
    expect(location()).toBe(`${LIST}?kind=expense`);
    expect(kindOf()).toBe(radio("支出"));
  },
);

test.each([
  ["new", "キャンセル"],
  ["new", "保存"],
  ["food", "キャンセル"],
  ["food", "保存"],
])(
  "支出の%sをURLで直接開いて「%s」を押すと、支出の一覧に移る",
  async (page, press) => {
    const { user } = renderAt(`${LIST}/${page}?kind=expense`, ALL);
    await user.type(await screen.findByLabelText("名前"), "a");
    await user.click(button(press));
    await openList();
    expect(location()).toBe(`${LIST}?kind=expense`);
  },
);

test.each(["", "?kind=income", "?kind=todo"])(
  "支出のカテゴリを種類の違うURL（%s）で開くと、支出として直せて、支出の一覧に戻る",
  async (search) => {
    const { user, sent } = renderAt(`${LIST}/food${search}`, ALL);
    expect(await screen.findByLabelText("名前")).toHaveValue("食費");
    expect(location()).toBe(`${LIST}/food?kind=expense`);
    expect(
      screen.getByRole("group", { name: "色" }),
    ).toHaveAccessibleDescription(RECORDS);
    await user.type(field("名前"), "2");
    await user.click(button("保存"));

    await openList();
    expect(location()).toBe(`${LIST}?kind=expense`);
    expect(names()).toEqual(["食費2", "住居"]);
    expect(sent("PUT")).toEqual([{ name: "食費2", color: "green" }]);
  },
);

test("ほかの種類から探せなかったときは、ないとは言わずに、試し直せる", async () => {
  const { user, routes } = renderAt(`${LIST}/food`, ALL);
  const get = routes[`GET ${CATEGORIES}`] ?? offline;
  routes[`GET ${CATEGORIES}`] = (body, url) =>
    url.searchParams.get("kind") === "expense"
      ? offline(body, url)
      : get(body, url);
  await skipRetries();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "カテゴリを読み込めませんでした",
  );
  routes[`GET ${CATEGORIES}`] = get;
  await user.click(button("もう一度試す"));
  expect(await screen.findByLabelText("名前")).toHaveValue("食費");
});

test.each([
  [
    "並び替え",
    ORDER,
    "並び替えを保存できませんでした。もう一度お試しください",
    async (user: ReturnType<typeof userEvent.setup>) => {
      act(() => handle("食費").focus());
      await user.keyboard("{ArrowDown}");
    },
  ],
  [
    "非表示",
    `PUT ${CATEGORIES}/food/visibility`,
    "「食費」を非表示にできませんでした。もう一度お試しください",
    (user: ReturnType<typeof userEvent.setup>) =>
      user.click(button("食費を非表示にする")),
  ],
])(
  "%sの保存を待つ間に種類を切り替えても、失敗した理由を、その種類に戻ったときに出す",
  async (_, key, reason, press) => {
    const { user, routes } = renderAt(`${LIST}?kind=expense`, ALL);
    await openList();
    const saveChange = routes[key] ?? offline;
    routes[key] = offline;
    const finish = hold(routes, key);
    await press(user);
    await user.click(radio("収入"));
    await waitFor(() => expect(names()).toEqual(["給与"]));
    await finish();
    // ほかの種類の一覧には出さない。
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await user.click(radio("支出"));
    expect(await screen.findByRole("alert")).toHaveTextContent(reason);
    expect(names()).toEqual(["食費", "住居"]);

    // 次に変えると消える。
    routes[key] = saveChange;
    await vi.advanceTimersByTimeAsync(1000);
    await press(user);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  },
);

test("種類を切り替えた後に画面を離れたら、失敗した理由は残らない", async () => {
  const { user, routes } = renderAt(`${LIST}?kind=expense`, ALL);
  await openList();
  routes[ORDER] = offline;
  const finish = hold(routes, ORDER);
  act(() => handle("食費").focus());
  await user.keyboard("{ArrowDown}");
  await user.click(radio("収入"));
  await waitFor(() => expect(names()).toEqual(["給与"]));
  await finish();
  await user.click(await link("戻る"));
  await heading("設定");
  await user.click(await link(/^カテゴリ/));
  await openList();
  await user.click(radio("支出"));
  await waitFor(() => expect(names()).toEqual(["食費", "住居"]));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

// jsdomは大きさを計算しないので、1行を50pxとして答える。
function stubRows() {
  vi.spyOn(HTMLLIElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLLIElement) {
      const top = [...(this.parentElement?.children ?? [])].indexOf(this) * 50;
      return new DOMRect(0, 100 + top, 335, 50);
    },
  );
  Element.prototype.setPointerCapture = () => {};
}
const pointer = (type: "Down" | "Move" | "Up" | "Cancel", y: number, id = 1) =>
  ({
    Down: fireEvent.pointerDown,
    Move: fireEvent.pointerMove,
    Up: fireEvent.pointerUp,
    Cancel: fireEvent.pointerCancel,
  })[type](handle("旅行"), {
    pointerId: id,
    isPrimary: id === 1,
    button: 0,
    clientY: y,
  });
const shifts = () => rows().map(({ style }) => style.transform);

test("印を持って動かすと、行が指に付いて動き、ほかの行は場所を空け、離すと移る", async () => {
  const { server, sent } = renderAt(LIST);
  await openList();
  stubRows();
  pointer("Down", 125);
  pointer("Move", 185);
  // ほかの指の動きは使わない。
  pointer("Move", 400, 2);

  expect(shifts()).toEqual([
    "translateY(60px)",
    "translateY(-50px)",
    "translateY(0px)",
    "",
  ]);
  expect(names()).toEqual(["旅行", "仕事", "通院", "*習い事"]);
  // 一覧の外には出さない。
  pointer("Move", 700);
  expect(shifts()[0]).toBe("translateY(100px)");
  pointer("Up", 700);

  expect(shifts()).toEqual(["", "", "", ""]);
  expect(names()).toEqual(["仕事", "通院", "旅行", "*習い事"]);
  expect(said()).toBe("旅行を3件中3番目に移しました");
  await waitFor(() => expect(server.categories.at(-1)?.id).toBe("trip"));
  expect(sent("PUT")).toHaveLength(1);
});

test.each([
  ["Escape", () => fireEvent.keyDown(document.body, { key: "Escape" })],
  ["操作の取り消し", () => pointer("Cancel", 185)],
  [
    "指を追えなくなったとき",
    () => fireEvent.lostPointerCapture(handle("旅行"), { pointerId: 1 }),
  ],
])("動かしている間の%sでは、元に戻して送らない", async (_, cancel) => {
  const { sent } = renderAt(LIST);
  await openList();
  stubRows();
  pointer("Down", 125);
  pointer("Move", 185);
  cancel();

  expect(shifts()).toEqual(["", "", "", ""]);
  expect(said()).toBe("並び替えをやめました");
  pointer("Up", 185);
  expect(names()).toEqual(["旅行", "仕事", "通院", "*習い事"]);
  await vi.advanceTimersByTimeAsync(100);
  expect(sent("PUT")).toEqual([]);

  // 同じ文のままだと、もう一度やめたことが読み上げられない。
  pointer("Down", 125);
  expect(said()).toBe("");
  cancel();
  expect(said()).toBe("並び替えをやめました");
});

test.each([
  ["右クリック", { button: 2, isPrimary: true }],
  ["2本目の指", { button: 0, isPrimary: false }],
])("%sでは動かない", async (_, init) => {
  renderAt(LIST);
  await openList();
  stubRows();
  fireEvent.pointerDown(handle("旅行"), {
    pointerId: 1,
    clientY: 125,
    ...init,
  });
  pointer("Move", 185);

  expect(shifts()).toEqual(["", "", "", ""]);
});

test("動かしている間は、ほかの印も矢印キーも使えない", async () => {
  const { sent } = renderAt(LIST);
  await openList();
  stubRows();
  pointer("Down", 125);
  pointer("Move", 185);
  const during = shifts();
  // 指で動かしている間のマウスも、isPrimaryになる。
  const mouse = { pointerId: 9, isPrimary: true, button: 0 };
  fireEvent.pointerDown(handle("通院"), { ...mouse, clientY: 225 });
  fireEvent.pointerMove(handle("通院"), { ...mouse, clientY: 125 });
  fireEvent.keyDown(handle("旅行"), { key: "ArrowDown" });
  await act(() => vi.advanceTimersByTimeAsync(100));

  expect(shifts()).toEqual(during);
  expect(sent("PUT")).toEqual([]);
  expect(said()).toBe("");
});

test("動かしている間に画面を離れると、行を追うのをやめる", async () => {
  // 偽の時計のせいでコマが進まないことがあるので、1コマずつ進める。
  let frames: FrameRequestCallback[] = [];
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((frame) =>
    frames.push(frame),
  );
  const nextFrame = () => {
    const current = frames;
    frames = [];
    act(() => {
      for (const frame of current) frame(0);
    });
  };
  renderAt(LIST);
  await openList();
  stubRows();
  pointer("Down", 125);
  pointer("Move", 185);
  nextFrame();
  expect(frames).toHaveLength(1);

  fireEvent.click(await link("戻る"));
  await heading("設定");
  nextFrame();
  expect(frames).toHaveLength(0);
});

test("動かしている間に相手の追加を読み込んでも、行は動かず、離すと知らせる", async () => {
  const { server } = renderAt(LIST);
  await openList();
  stubRows();
  pointer("Down", 125);
  pointer("Move", 185);
  server.categories = [
    sampleCategory({ id: "added", name: "記念日" }),
    ...server.categories,
  ];
  await refocusWindow();
  expect(names()).toEqual(["旅行", "仕事", "通院", "*習い事"]);
  pointer("Up", 185);

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "ほかの人が変更したので",
  );
  await waitFor(() =>
    expect(names()).toEqual(["記念日", "旅行", "仕事", "通院", "*習い事"]),
  );
  expect(server.categories[1]?.id).toBe("trip");
});

test.each([LIST, `${LIST}/new`, `${LIST}/trip`])(
  "所属がなければ、%sは最初の画面に移る",
  async (path) => {
    window.history.pushState(null, "", path);
    stubSession("user1@example.com");
    render(<App />);
    expect(await heading("はじめの設定")).toBeVisible();
  },
);
