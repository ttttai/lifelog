import type {
  Category,
  CategoryDraft,
  Event,
  EventDraft,
} from "@lifelog/contract";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { categoryColors, noCategoryColors } from "../lib/category-colors";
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

vi.mock("../features/calendar/observe-lanes", () => ({
  observeLanes: (onChange: (lanes: number) => void) => () => onChange(3),
}));

const EVENTS = "/api/groups/g1/events";
const CATEGORIES = "/api/groups/g1/categories";
const REFUSED = "このカテゴリは使えません。選び直してください";

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["Date", "setTimeout", "clearTimeout"],
    shouldAdvanceTime: true,
    advanceTimeDelta: 20,
  });
  vi.setSystemTime(new Date("2027-01-14T02:00:00Z"));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const travel = sampleCategory({ id: "travel", name: "旅行", color: "sky" });
const work = sampleCategory({ id: "work", name: "仕事", color: "red" });
const lesson = sampleCategory({
  id: "lesson",
  name: "習い事",
  color: "orange",
  hidden: true,
});
const trip = sampleEvent({
  id: "trip",
  title: "温泉旅行",
  startDate: "2027-01-22",
  categoryId: "travel",
});
const yoga = sampleEvent({
  id: "yoga",
  title: "ヨガ",
  startDate: "2027-01-22",
  categoryId: "lesson",
});

// 予定とカテゴリを覚え、予定に今のカテゴリを付けて返す、小さなサーバー。
function renderAt(path: string, initial: Category[] = [travel, work, lesson]) {
  window.history.pushState(null, "", path);
  const api = stubSession("user1@example.com", sampleGroup);
  const { routes } = api;
  const server = {
    categories: initial,
    events: new Map([trip, yoga].map((event) => [event.id, event])),
  };
  const joined = (event: Event): Event => {
    const found = server.categories.find(({ id }) => id === event.categoryId);
    return {
      ...event,
      category: found ? { name: found.name, color: found.color } : null,
    };
  };
  const save = (id: string, draft: EventDraft, status = 200) => {
    const before = server.events.get(id);
    const { categoryId } = draft;
    if (
      categoryId !== null &&
      categoryId !== before?.categoryId &&
      !server.categories.some(({ id, hidden }) => id === categoryId && !hidden)
    ) {
      return json(
        {
          error: {
            code: "validation_failed",
            fields: [{ path: "categoryId", message: REFUSED }],
          },
        },
        400,
      );
    }
    const event = sampleEvent({
      ...draft,
      id,
      version: (before?.version ?? 0) + 1,
    });
    server.events.set(id, event);
    addRoutes(id);
    return json(joined(event), status);
  };
  const addRoutes = (id: string) => {
    routes[`GET ${EVENTS}/${id}`] = () => {
      const event = server.events.get(id);
      return event ? json(joined(event)) : apiError("not_found", 404);
    };
    routes[`GET ${EVENTS}/${id}/todos`] = () => json({ todos: [] });
    routes[`PUT ${EVENTS}/${id}`] = (body) => save(id, body as EventDraft);
  };
  for (const id of server.events.keys()) addRoutes(id);
  routes[`GET ${EVENTS}`] = () =>
    json({ events: [...server.events.values()].map(joined) });
  routes[`POST ${EVENTS}`] = (body) => save("new", body as EventDraft, 201);
  routes[`GET ${CATEGORIES}`] = () => json({ categories: server.categories });
  routes[`POST ${CATEGORIES}`] = (body) => {
    const created = sampleCategory({ ...(body as CategoryDraft), id: "new" });
    server.categories = [...server.categories, created];
    return json(created, 201);
  };
  routes[`PUT ${CATEGORIES}/travel`] = (body) => {
    const updated = { ...travel, ...(body as CategoryDraft) };
    server.categories = server.categories.map((each) =>
      each.id === "travel" ? updated : each,
    );
    return json(updated);
  };
  render(<App />);
  return {
    ...api,
    server,
    user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }),
    sent: (method: string, path: string) =>
      api.fetch.mock.calls
        .filter(([url, init]) => init.method === method && url === path)
        .map(([, init]) => JSON.parse(init.body as string)),
  };
}
type User = ReturnType<typeof renderAt>["user"];

const heading = (name: string) =>
  screen.findByRole("heading", { level: 1, name });
const field = (name: string) => screen.getByLabelText(name);
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const link = (name: string | RegExp) => screen.findByRole("link", { name });
const radio = (name: string) => screen.getByRole("radio", { name });
const save = () => button("保存");
const row = (name: string) =>
  screen.findByRole("button", { name: `カテゴリ: ${name}` });
const findSheet = (name = "カテゴリ") => screen.findByRole("dialog", { name });
/**
 * jsdomではどこを押しても同じ場所になるので、閉じた直後の操作がダブルタップとして
 * 扱われないように、間を空ける。
 */
const closed = async () => {
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  await act(() => vi.advanceTimersByTimeAsync(450));
};
const pressBack = () => act(async () => window.history.back());
const pressForward = () => act(async () => window.history.forward());
const historyIndex = () => window.history.state.__TSR_index;
const skipRetries = () => act(() => vi.advanceTimersByTimeAsync(10_000));
const choices = () =>
  screen
    .getAllByRole("listitem")
    .map(
      (item) =>
        (within(item).getByRole("button").getAttribute("aria-current")
          ? "✓"
          : "") + item.textContent,
    );
const ADD = "＋ カテゴリを追加";
const openSheet = async (user: User) => {
  await user.click(await screen.findByRole("button", { name: /^カテゴリ: / }));
  const sheet = await findSheet();
  await within(sheet).findByRole("button", { name: ADD });
  return sheet;
};
const openAdding = async (user: User) => {
  await openSheet(user);
  await user.click(button(ADD));
  return findSheet("カテゴリを追加");
};
/** 色の印は、文の前に置く。 */
const markBefore = (text: HTMLElement) =>
  text.previousElementSibling ?? text.parentElement?.previousElementSibling;
const bar = (label: string) =>
  screen
    .getAllByTestId("calendar-bar")
    .find(({ textContent }) => textContent === label);

test("カテゴリを選んで追加すると、カレンダーの帯がその色になる", async () => {
  const { user, sent } = renderAt("/events/new?month=2027-01");
  await user.type(await screen.findByLabelText("予定名"), "会議");
  expect(await row("なし")).toBeInTheDocument();

  await openSheet(user);
  // 非表示のカテゴリは、新しく選べない。
  expect(choices()).toEqual(["✓なし", "旅行", "仕事"]);
  await user.click(button("仕事"));

  await closed();
  await waitFor(async () => expect(await row("仕事")).toHaveFocus());
  await openSheet(user);
  expect(choices()).toEqual(["なし", "旅行", "✓仕事"]);
  await user.keyboard("{Escape}");
  await closed();
  await user.click(save());

  await findHome();
  expect(sent("POST", EVENTS)).toMatchObject([{ categoryId: "work" }]);
  await waitFor(() => expect(bar("会議")).toHaveClass(categoryColors.red.bar));
  expect(bar("温泉旅行")).toHaveClass(categoryColors.sky.bar);
});

test("カテゴリを外すと灰色になり、予定の画面は「なし」になる", async () => {
  const { user, sent } = renderAt("/?month=2027-01&day=2027-01-22");
  await user.click(await link(/温泉旅行.*終日・全員・旅行$/));
  await heading("予定");
  const category = () =>
    screen.getByText("カテゴリ", { selector: "dt" }).nextElementSibling;
  expect(category()).toHaveTextContent("旅行");
  await user.click(await link("編集"));
  await openSheet(user);
  await user.click(button("なし"));
  await closed();
  await user.click(save());

  await heading("予定");
  await waitFor(() => expect(category()).toHaveTextContent("なし"));
  expect(sent("PUT", `${EVENTS}/trip`)).toMatchObject([{ categoryId: null }]);
  await user.click(button("戻る"));
  await link(/温泉旅行.*終日・全員$/);
  await user.keyboard("{Escape}");
  await closed();
  expect(bar("温泉旅行")).toHaveClass(noCategoryColors.bar);
});

test("入力の途中でカテゴリを足すと、選ばれた状態で戻り、入力は残る", async () => {
  const { user, sent } = renderAt("/");
  await findHome();
  await user.click(
    (await screen.findAllByRole("link", { name: "追加" }))[0] as HTMLElement,
  );
  await user.type(await screen.findByLabelText("予定名"), "健診");
  const sheet = await openAdding(user);
  expect(sheet).toHaveFocus();
  // 使っていない一番前の色。非表示のカテゴリの色も、使っているものに数える。
  expect(radio("黄土")).toBeChecked();
  await user.click(radio("緑"));
  // Enterでは、予定ではなくカテゴリを保存する。
  await user.type(field("名前"), "通院{Enter}");

  await closed();
  expect(sent("POST", CATEGORIES)).toEqual([
    { kind: "event", name: "通院", color: "green" },
  ]);
  expect(sent("POST", EVENTS)).toEqual([]);
  await waitFor(async () => expect(await row("通院")).toHaveFocus());
  expect(field("予定名")).toHaveValue("健診");
  await user.click(save());

  // 積んだ履歴は残らず、元の画面に戻る。
  await findHome();
  expect(sent("POST", EVENTS)).toMatchObject([
    { title: "健診", categoryId: "new" },
  ]);
});

test("名前が空のままEnterを押しても予定は保存されず、理由が出る", async () => {
  const { user, sent } = renderAt("/events/new");
  await user.type(await screen.findByLabelText("予定名"), "健診");
  await openAdding(user);
  await user.type(field("名前"), "{Enter}");

  expect(field("名前")).toHaveAccessibleDescription(
    "カテゴリ名を入力してください",
  );
  expect(sent("POST", EVENTS)).toEqual([]);
  expect(sent("POST", CATEGORIES)).toEqual([]);
});

test("追加の欄から「戻る」と選ぶ画面に、もう一度戻るとフォームになる", async () => {
  const { user } = renderAt("/events/new");
  await user.type(await screen.findByLabelText("予定名"), "健診");
  await openAdding(user);

  await user.click(button("戻る"));
  await findSheet();
  await waitFor(() => expect(button(ADD)).toHaveFocus());

  await user.click(button(ADD));
  await findSheet("カテゴリを追加");
  await pressBack();
  await findSheet();
  await pressBack();
  await closed();
  expect(field("予定名")).toHaveValue("健診");
  await waitFor(async () => expect(await row("なし")).toHaveFocus());
});

test("追加の欄をEscapeで閉じると、一度でフォームまで戻る", async () => {
  const { user } = renderAt("/events/new");
  await heading("追加");
  await openAdding(user);
  await user.keyboard("{Escape}");
  await closed();

  await user.click(button("キャンセル"));
  await findHome();
});

test("カテゴリの保存を待つ間に戻ると、後から選ばれない", async () => {
  const { user, routes } = renderAt("/events/new");
  await heading("追加");
  const create = routes[`POST ${CATEGORIES}`] ?? offline;
  let finish = () => {};
  routes[`POST ${CATEGORIES}`] = (body, url) =>
    new Promise((resolve) => {
      finish = () => resolve(create(body, url));
    });
  await openAdding(user);
  await user.type(field("名前"), "通院{Enter}");
  await user.click(button("戻る"));
  await findSheet();
  await act(async () => finish());

  await waitFor(() =>
    expect(choices()).toEqual(["✓なし", "旅行", "仕事", "通院"]),
  );
});

test("カテゴリを保存できなければ理由を出し、予定の入力も残る", async () => {
  const { user, routes } = renderAt("/events/new");
  await user.type(await screen.findByLabelText("予定名"), "健診");
  routes[`POST ${CATEGORIES}`] = offline;
  await openAdding(user);
  await user.type(field("名前"), "通院{Enter}");

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "保存できませんでした。もう一度お試しください",
  );
  expect(field("名前")).toHaveValue("通院");
  await user.keyboard("{Escape}");
  await closed();
  expect(field("予定名")).toHaveValue("健診");
});

test("カテゴリが1つもなければ、「なし」と追加だけを出す", async () => {
  const { user } = renderAt("/events/new", []);
  await heading("追加");
  await openSheet(user);

  expect(choices()).toEqual(["✓なし"]);
});

test("一覧を読み込めなくても予定は保存でき、シートの中で試し直せる", async () => {
  const { user, routes, sent } = renderAt("/events/new");
  const get = routes[`GET ${CATEGORIES}`] ?? offline;
  routes[`GET ${CATEGORIES}`] = offline;
  await user.type(await screen.findByLabelText("予定名"), "健診");
  await user.click(await row("なし"));
  const sheet = await findSheet();
  expect(within(sheet).getByRole("status")).toHaveTextContent("読み込み中…");
  await skipRetries();
  await waitFor(() =>
    expect(within(sheet).getByRole("status")).toHaveTextContent(
      "カテゴリを読み込めませんでした",
    ),
  );
  expect(choices()).toEqual(["✓なし"]);

  routes[`GET ${CATEGORIES}`] = get;
  await user.click(button("もう一度試す"));
  await waitFor(() => expect(choices()).toEqual(["✓なし", "旅行", "仕事"]));
  await waitFor(() => expect(sheet).toHaveFocus());

  await user.keyboard("{Escape}");
  await closed();
  await user.click(save());
  await findHome();
  expect(sent("POST", EVENTS)).toMatchObject([{ categoryId: null }]);
});

test("付いているカテゴリが非表示でも、選択欄に残り、ほかを選んだ後も戻して保存できる", async () => {
  const { user, sent } = renderAt("/events/yoga/edit");
  await row("習い事");
  await openSheet(user);
  expect(choices()).toEqual(["なし", "旅行", "仕事", "✓習い事"]);
  await user.click(button("仕事"));
  await closed();
  await openSheet(user);
  expect(choices()).toEqual(["なし", "旅行", "✓仕事", "習い事"]);
  await user.click(button("習い事"));
  await closed();
  await user.click(save());

  await findHome();
  expect(sent("PUT", `${EVENTS}/yoga`)).toMatchObject([
    { categoryId: "lesson" },
  ]);
});

test("選んだカテゴリを相手が非表示にしていたら、そのそばに理由を出し、選び直せる", async () => {
  const { user, server } = renderAt("/events/new");
  await user.type(await screen.findByLabelText("予定名"), "会議");
  await openSheet(user);
  await user.click(button("仕事"));
  await closed();
  server.categories = [travel, { ...work, hidden: true }];
  await user.click(save());

  const category = await row("仕事");
  await waitFor(() => expect(category).toHaveAccessibleDescription(REFUSED));
  expect(category).toHaveFocus();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await openSheet(user);
  await user.click(button("旅行"));
  await closed();
  expect(await row("旅行")).toHaveAccessibleDescription("");
  await user.click(save());
  await findHome();
});

test("保存している間は、選ぶ画面を開けない", async () => {
  const { user, routes } = renderAt("/events/new");
  routes[`POST ${EVENTS}`] = () => new Promise(() => {});
  await user.type(await screen.findByLabelText("予定名"), "会議");
  await user.click(save());
  await user.click(await row("なし"));

  expect(await row("なし")).toHaveAttribute("aria-disabled", "true");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("Todoに切り替えてから戻しても、選んだカテゴリが残る", async () => {
  const { user } = renderAt("/events/new");
  await heading("追加");
  await openSheet(user);
  await user.click(button("旅行"));
  await closed();
  await user.click(radio("Todo"));
  await screen.findByLabelText("タイトル");
  await user.click(radio("予定"));

  expect(await row("旅行")).toBeInTheDocument();
});

test("カテゴリの名前と色を変えると、月、1日の詳細、予定、編集、紐づける予定のどれにも出る", async () => {
  const { user } = renderAt("/?month=2027-01");
  await findHome();
  await waitFor(() =>
    expect(bar("温泉旅行")).toHaveClass(categoryColors.sky.bar),
  );
  const [settings] = await screen.findAllByRole("link", { name: "設定" });
  await user.click(settings as HTMLElement);
  await user.click(await link(/^カテゴリ/));
  await user.click(await link("旅行"));
  await user.clear(await screen.findByLabelText("名前"));
  await user.type(field("名前"), "遠出");
  await user.click(radio("紫"));
  await user.click(save());
  await link("遠出");
  const [calendar] = await screen.findAllByRole("link", { name: "カレンダー" });
  await user.click(calendar as HTMLElement);

  await findHome();
  await waitFor(() =>
    expect(bar("温泉旅行")).toHaveClass(categoryColors.violet.bar),
  );
  const { dot } = categoryColors.violet;
  await user.click(button(/^1月22日/));
  const entry = await link(/温泉旅行.*終日・全員・遠出$/);
  expect(markBefore(within(entry).getByText("温泉旅行"))).toHaveClass(dot);
  await user.click(entry);
  const title = await screen.findByRole("heading", {
    level: 2,
    name: "温泉旅行",
  });
  expect(markBefore(title)).toHaveClass(dot);
  expect(markBefore(screen.getByText("遠出"))).toHaveClass(dot);
  await user.click(await link("編集"));
  expect(markBefore(within(await row("遠出")).getByText("遠出"))).toHaveClass(
    dot,
  );
  await user.click(button("キャンセル"));
  await heading("予定");
  await user.click(await link("＋ この予定のTodoを追加"));
  await user.click(
    await screen.findByRole("button", { name: "紐づく予定: 温泉旅行" }),
  );
  const details = await screen.findByText("1月22日(金)・終日・全員・遠出");
  expect(markBefore(details.previousElementSibling as HTMLElement)).toHaveClass(
    dot,
  );
});

/** 答えを、返した関数を呼ぶまで待たせる。 */
function hold(
  routes: ReturnType<typeof renderAt>["routes"],
  key: string,
): () => Promise<void> {
  const respond = routes[key] ?? offline;
  let finish = () => {};
  routes[key] = (body, url) =>
    new Promise((resolve) => {
      finish = () => resolve(respond(body, url));
    });
  return () => act(async () => finish());
}

const reopenings = [
  ["選ぶ画面", openSheet, 1],
  ["カテゴリを追加する欄", openAdding, 2],
] as const;

test.each(
  (
    [
      ["カレンダーから開いた追加", "/", "/events/new", `POST ${EVENTS}`],
      ["直接開いた追加", "/events/new", "/events/new", `POST ${EVENTS}`],
      [
        "予定から開いた編集",
        "/events/trip",
        "/events/trip/edit",
        `PUT ${EVENTS}/trip`,
      ],
      [
        "直接開いた編集",
        "/events/trip/edit",
        "/events/trip/edit",
        `PUT ${EVENTS}/trip`,
      ],
    ] as const
  ).flatMap(([name, ...from]) =>
    reopenings.map(
      ([sheet, open, depth]) => [name, sheet, ...from, open, depth] as const,
    ),
  ),
)(
  "%sの答えを待つ間に「進む」で%sを開いても、元の画面に戻る",
  async (_, _sheet, start, path, key, open, depth) => {
    const { user, routes } = renderAt(start);
    if (start === "/") await findHome();
    else await screen.findByRole("heading", { level: 1 });
    const index = historyIndex();
    if (start !== path) {
      const [opener] = await screen.findAllByRole("link", {
        name: start === "/" ? "追加" : "編集",
      });
      await user.click(opener as HTMLElement);
    }
    await user.type(await screen.findByLabelText("予定名"), "2");
    await open(user);
    for (let step = 0; step < depth; step++) await pressBack();
    await closed();

    const finish = hold(routes, key);
    await user.click(save());
    for (let step = 0; step < depth; step++) await pressForward();
    await findSheet(depth === 1 ? "カテゴリ" : "カテゴリを追加");
    await finish();

    if (start === "/events/trip") await heading("予定");
    else await findHome();
    await closed();
    expect(historyIndex()).toBe(index);
  },
);

test.each(reopenings)(
  "予定の削除を待つ間に「進む」で編集の%sを開いても、閉じて元の画面に戻れる",
  async (_, open, depth) => {
    const { user, routes, server } = renderAt("/?month=2027-01");
    await findHome();
    const index = historyIndex();
    await user.click(button(/^1月22日/));
    await user.click(await link(/温泉旅行/));
    await user.click(await link("編集"));
    await open(user);
    for (let step = 0; step < depth + 1; step++) await pressBack();
    await heading("予定");

    routes[`DELETE ${EVENTS}/trip`] = () => {
      server.events.delete("trip");
      return new Response(null, { status: 204 });
    };
    const finish = hold(routes, `DELETE ${EVENTS}/trip`);
    await user.click(await screen.findByRole("button", { name: "予定を削除" }));
    await user.click(await screen.findByRole("button", { name: "削除する" }));
    for (let step = 0; step < depth + 1; step++) await pressForward();
    await findSheet(depth === 1 ? "カテゴリ" : "カテゴリを追加");
    await finish();

    await user.keyboard("{Escape}");
    await closed();
    await user.click(
      await screen.findByRole("button", { name: /キャンセル|戻る/ }),
    );
    await heading("予定");
    expect(await screen.findByText("この予定は削除されています")).toBeVisible();
    await user.click(button("戻る"));
    await findHome();
    await user.keyboard("{Escape}");
    await closed();
    expect(historyIndex()).toBe(index);
  },
);

/**
 * ブラウザは、重なった移動を1つずつ順に行う。jsdomは、重なると1回分しか動かないので、
 * 前の移動が済んでから次を始める。
 */
function moveInOrder() {
  const { history } = window;
  const go = history.go.bind(history);
  let before = Promise.resolve();
  const move = (delta = 0) => {
    before = before.then(
      () =>
        new Promise((resolve) => {
          window.addEventListener("popstate", () => resolve(), { once: true });
          go(delta);
        }),
    );
  };
  vi.spyOn(history, "go").mockImplementation(move);
  vi.spyOn(history, "back").mockImplementation(() => move(-1));
}
const settle = () => act(() => vi.advanceTimersByTimeAsync(200));

test("閉じる操作が重なっても、フォームより前には戻らず、もう一度開いて閉じられる", async () => {
  moveInOrder();
  const { user } = renderAt("/");
  await findHome();
  await user.click(
    (await screen.findAllByRole("link", { name: "追加" }))[0] as HTMLElement,
  );
  await user.type(await screen.findByLabelText("予定名"), "健診");
  const index = historyIndex();
  for (const name of ["旅行", "仕事"]) {
    const sheet = await openSheet(user);
    const choice = within(sheet).getByRole("button", { name });
    act(() => {
      choice.click();
      choice.click();
    });
    await row(name);
    await closed();
    await settle();
    expect(historyIndex()).toBe(index);
  }
  // 「進む」で開き直した画面も、閉じられる。
  await pressForward();
  await findSheet();
  await user.keyboard("{Escape}");
  await closed();
  expect(field("予定名")).toHaveValue("健診");
});

test("追加の欄の「戻る」が重なっても、選ぶ画面で止まる", async () => {
  moveInOrder();
  const { user } = renderAt("/events/new");
  await heading("追加");
  await openAdding(user);
  const back = button("戻る");
  act(() => {
    back.click();
    back.click();
  });
  await findSheet();
  await settle();
  await findSheet();
});

test("追加の欄の「戻る」のすぐ後に閉じると、フォームまで戻る", async () => {
  moveInOrder();
  const { user } = renderAt("/");
  await findHome();
  await user.click(
    (await screen.findAllByRole("link", { name: "追加" }))[0] as HTMLElement,
  );
  await heading("追加");
  const index = historyIndex();
  await openAdding(user);
  const back = button("戻る");
  const close = button("閉じる");
  act(() => {
    back.click();
    close.click();
  });
  await closed();
  await settle();
  expect(historyIndex()).toBe(index);
});
