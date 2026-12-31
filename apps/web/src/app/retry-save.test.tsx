import type {
  EventDraft,
  FixedCostDraft,
  NewRecord,
  TodoDraft,
  TransactionDraft,
} from "@lifelog/contract";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  apiError,
  json,
  offline,
  sampleCategory,
  sampleEvent,
  sampleExpense,
  sampleFixedCost,
  sampleGroup,
  sampleIncome,
  sampleTodo,
  stubSession,
} from "../test-api";
import { App } from "./app";

vi.mock("../features/calendar/observe-lanes", () => ({
  observeLanes: (onChange: (lanes: number) => void) => () => onChange(3),
}));

const GROUP = "/api/groups/g1";
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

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
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function renderAt(path: string) {
  window.history.pushState(null, "", path);
  const api = stubSession("user1@example.com", sampleGroup);
  const { routes } = api;
  const fixedCosts = new Map<string, ReturnType<typeof sampleFixedCost>>();
  for (const path of ["categories", "categories/frequent"]) {
    routes[`GET ${GROUP}/${path}`] = (_, url) => {
      const kind = url.searchParams.get("kind") as "expense";
      return json({ categories: [sampleCategory({ kind, name: "分類" })] });
    };
  }
  routes[`GET ${GROUP}/fixed-costs`] = () =>
    json({ fixedCosts: [...fixedCosts.values()] });
  const works = {
    [`POST ${GROUP}/events`]: (body: unknown) =>
      json(sampleEvent(body as NewRecord<EventDraft>), 201),
    [`POST ${GROUP}/todos`]: (body: unknown) =>
      json(sampleTodo(body as NewRecord<TodoDraft>), 201),
    [`POST ${GROUP}/transactions`]: (body: unknown) => {
      const draft = body as NewRecord<TransactionDraft>;
      return json(
        draft.kind === "expense" ? sampleExpense(draft) : sampleIncome(draft),
        201,
      );
    },
    [`POST ${GROUP}/fixed-costs`]: (body: unknown) => {
      const { id, name } = body as NewRecord<FixedCostDraft>;
      const isNew = !fixedCosts.has(id);
      fixedCosts.set(id, sampleFixedCost({ id, name }));
      return json(fixedCosts.get(id), isNew ? 201 : 200);
    },
  };
  Object.assign(routes, works);
  const answerAll = (answer: (typeof routes)[string]) => {
    for (const key of Object.keys(works)) routes[key] = answer;
  };
  render(<App />);
  return {
    routes,
    user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }),
    works,
    answerAll,
    recover: () => Object.assign(routes, works),
    sent: () =>
      api.fetch.mock.calls
        .filter(([, init]) => init.method === "POST")
        .map(([, init]) => JSON.parse(init.body as string)),
  };
}
type User = ReturnType<typeof renderAt>["user"];

const heading = (name: string) =>
  screen.findByRole("heading", { level: 1, name });
const field = (name: string) => screen.getByLabelText(name);
const save = (user: User) =>
  user.click(screen.getByRole("button", { name: "保存" }));
const switchTo = async (user: User, name: string) => {
  await user.click(screen.getByRole("radio", { name }));
  await waitFor(() =>
    expect(screen.getByRole("radio", { name })).toBeChecked(),
  );
};
const pickCategory = async (user: User) =>
  user.click(await screen.findByRole("radio", { name: "分類" }));
/** 固定費では、一覧を開いて選ぶ。 */
const chooseCategory = async (user: User) => {
  await user.click(screen.getByRole("button", { name: /^カテゴリ: / }));
  const dialog = await screen.findByRole("dialog");
  await user.click(await within(dialog).findByRole("button", { name: "分類" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  // 閉じた直後の操作が、ダブルタップとして扱われないようにする。
  await act(() => vi.advanceTimersByTimeAsync(450));
};
const alertText = async () =>
  (await screen.findByRole("alert")).textContent ?? "";
const left = () =>
  waitFor(() =>
    expect(screen.queryByRole("button", { name: "保存" })).toBeNull(),
  );

const KINDS = [
  {
    name: "予定",
    path: "/events/new",
    title: "追加",
    main: "予定名",
    fill: (user: User) => user.type(field("予定名"), "旅行"),
    value: "旅行5",
  },
  {
    name: "Todo",
    path: "/todos/new",
    title: "追加",
    main: "タイトル",
    fill: (user: User) => user.type(field("タイトル"), "予約"),
    value: "予約5",
  },
  {
    name: "支出",
    path: "/transactions/new?kind=expense",
    title: "追加",
    main: "金額",
    fill: async (user: User) => {
      await user.type(field("金額"), "80");
      await pickCategory(user);
    },
    value: "805",
  },
  {
    name: "固定費",
    path: "/fixed-costs/new",
    title: "固定費を追加",
    main: "金額",
    fill: async (user: User) => {
      await user.type(field("名前"), "家賃");
      await user.type(field("金額"), "80");
      await chooseCategory(user);
    },
    value: "805",
  },
];

test.each(KINDS)(
  "応答が届かず、直してもう一度保存しても、同じidを送る: $name",
  async ({ path, title, main, fill }) => {
    const { user, answerAll, recover, sent } = renderAt(path);
    await heading(title);
    await fill(user);
    answerAll(offline);
    await save(user);
    expect(await alertText()).toBe(
      "保存できませんでした。もう一度お試しください",
    );
    await user.type(field(main), "5");
    recover();
    await save(user);
    await left();

    const [first, second, ...rest] = sent();
    expect(rest).toEqual([]);
    expect(first.id).toMatch(UUID);
    expect(second.id).toBe(first.id);
    expect(second).not.toEqual(first);
  },
);

test.each(KINDS)(
  "httpで開いてrandomUUIDがなくても、追加できる: $name",
  async ({ path, title, fill }) => {
    const { crypto } = globalThis;
    vi.stubGlobal("crypto", {
      getRandomValues: (bytes: Uint8Array<ArrayBuffer>) =>
        crypto.getRandomValues(bytes),
    });
    const { user, sent } = renderAt(path);
    await heading(title);
    await fill(user);
    await save(user);
    await left();

    expect(sent()).toHaveLength(1);
    expect(sent()[0].id).toMatch(UUID);
  },
);

test.each(KINDS)(
  "保存した後に、もう一度追加を開くと、idが変わる: $name",
  async ({ path, title, fill }) => {
    const ids: string[] = [];
    const { user, sent } = renderAt(path);
    await heading(title);
    await fill(user);
    await save(user);
    await left();
    ids.push(sent()[0].id);

    // 履歴を戻さずに、アプリの中で開き直す。
    act(() => {
      window.history.pushState(null, "", path);
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await heading(title);
    await fill(user);
    await save(user);
    await left();
    expect(sent()[1].id).toMatch(UUID);
    expect(sent()[1].id).not.toBe(ids[0]);
  },
);

test.each(KINDS)(
  "もう保存されていて内容が違えば、そう伝えて、入力は消さない: $name",
  async ({ path, title, main, fill, value }) => {
    const { user, answerAll } = renderAt(path);
    await heading(title);
    await fill(user);
    await user.type(field(main), "5");
    answerAll(() => apiError("version_conflict", 409));
    await save(user);

    expect(await alertText()).toBe(
      "この記録は、もう保存されていて、いまの入力とは内容が違います。キャンセルして、保存された内容を確かめてください",
    );
    expect(field(main)).toHaveValue(value);
  },
);

test("種類ごとに違うidを使い、戻った種類では、前にその種類で使ったidを使う", async () => {
  const { user, answerAll, sent } = renderAt("/events/new");
  await heading("追加");
  answerAll(offline);
  const tryToSave = async (count: number) => {
    await save(user);
    await screen.findByRole("alert");
    await waitFor(() => expect(sent()).toHaveLength(count));
    return sent()[count - 1].id as string;
  };

  await user.type(field("予定名"), "旅行");
  const event = await tryToSave(1);
  await switchTo(user, "Todo");
  const todo = await tryToSave(2);
  await switchTo(user, "支出");
  await user.type(field("金額"), "80");
  await pickCategory(user);
  const expense = await tryToSave(3);
  await switchTo(user, "収入");
  await pickCategory(user);
  const income = await tryToSave(4);
  expect(new Set([event, todo, expense, income]).size).toBe(4);

  await switchTo(user, "支出");
  expect(await tryToSave(5)).toBe(expense);
  await switchTo(user, "予定");
  expect(await tryToSave(6)).toBe(event);
  await switchTo(user, "Todo");
  expect(await tryToSave(7)).toBe(todo);
});

test("切り替えて戻してから保存し、「進む」で開き直しても、前のidは使わない", async () => {
  const { user, sent } = renderAt("/");
  // 幅で出し分けるので、文書には2つある。
  const [add] = await screen.findAllByRole("link", { name: "追加" });
  if (!add) throw new Error("追加がありません");
  await user.click(add);
  await heading("追加");
  await switchTo(user, "Todo");
  await switchTo(user, "予定");
  await user.type(field("予定名"), "旅行");
  await save(user);
  await left();
  expect(window.location.pathname).toBe("/");

  act(() => window.history.forward());
  await heading("追加");
  await user.type(field("予定名"), "別の旅行");
  await save(user);
  await left();

  expect(sent()).toHaveLength(2);
  expect(sent()[1].id).not.toBe(sent()[0].id);
});

/** カレンダーから追加を開き、予定名を入れて、支出を経てTodoに切り替える。 */
async function openAndSwitch(user: User) {
  // 幅で出し分けるので、文書には2つある。
  const [add] = await screen.findAllByRole("link", { name: "追加" });
  if (!add) throw new Error("追加がありません");
  await user.click(add);
  await heading("追加");
  await user.type(field("予定名"), "旅行");
  await switchTo(user, "支出");
  await switchTo(user, "Todo");
  expect(field("タイトル")).toHaveValue("旅行");
}
const move = async (count: number) => {
  await act(async () => window.history.go(count));
};
const leaveAndReturn = async (count: number) => {
  await move(-count);
  await left();
  await move(count);
};

test("切り替えて保存に失敗した後、「戻る」「進む」で開き直しても、入力と同じidが残り、保存すると両方なくなる", async () => {
  const { user, answerAll, recover, sent } = renderAt("/");
  await openAndSwitch(user);
  answerAll(offline);
  await save(user);
  await screen.findByRole("alert");

  await leaveAndReturn(1);
  await heading("追加");
  expect(field("タイトル")).toHaveValue("旅行");
  recover();
  await save(user);
  await left();
  expect(sent()).toHaveLength(2);
  expect(sent()[1].id).toBe(sent()[0].id);

  await move(1);
  await heading("追加");
  expect(field("タイトル")).toHaveValue("");
  await user.type(field("タイトル"), "別の用事");
  await save(user);
  await left();
  expect(sent()).toHaveLength(3);
  expect(sent()[2].id).not.toBe(sent()[0].id);
});

test("選ぶ画面を開いた履歴に戻っても、入力と同じidが残り、保存すると両方なくなる", async () => {
  const { user, answerAll, recover, sent } = renderAt("/");
  await openAndSwitch(user);
  answerAll(offline);
  await save(user);
  await screen.findByRole("alert");
  const sheet = () => screen.findByRole("dialog");
  const closeSheet = async () => {
    await sheet();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  };
  await user.click(screen.getByRole("button", { name: /^紐づく予定: / }));
  await sheet();

  // フォームを通らずに、選ぶ画面を開いた履歴へ直接移る。
  await leaveAndReturn(2);
  await closeSheet();
  expect(field("タイトル")).toHaveValue("旅行");
  recover();
  await save(user);
  await left();
  expect(sent()).toHaveLength(2);
  expect(sent()[1].id).toBe(sent()[0].id);

  await move(2);
  await closeSheet();
  expect(field("タイトル")).toHaveValue("");
  await user.type(field("タイトル"), "別の用事");
  await save(user);
  await left();
  expect(sent()[2].id).not.toBe(sent()[0].id);
});

test("保存の途中で「戻る」で離れても、保存できていれば、「進む」で前の入力とidは出ない", async () => {
  const { user, answerAll, recover, works, sent } = renderAt("/");
  await openAndSwitch(user);
  let answer = () => {};
  answerAll(
    (body) =>
      new Promise<Response>((resolve) => {
        answer = () =>
          resolve(works[`POST ${GROUP}/todos`]?.(body) ?? new Response());
      }),
  );
  await save(user);
  await waitFor(() => expect(sent()).toHaveLength(1));
  await move(-1);
  await left();
  await act(async () => answer());
  recover();

  await move(1);
  await heading("追加");
  expect(field("タイトル")).toHaveValue("");
  await user.type(field("タイトル"), "別の用事");
  await save(user);
  await left();
  expect(sent()[1].id).not.toBe(sent()[0].id);
});

test("固定費の保存のやり直しで、読み込んだ一覧にもうあっても、2つは出ない", async () => {
  const { user, routes, works, recover } = renderAt(
    "/account-book?tab=fixed-costs",
  );
  const add = () => screen.findByRole("link", { name: "＋ 固定費を追加" });
  await add();
  const list = routes[`GET ${GROUP}/fixed-costs`] ?? offline;
  let release = () => {};
  const waiting = vi.fn(
    (body: unknown, url: URL) =>
      new Promise<Response>((resolve) => {
        release = () => resolve(list(body, url));
      }),
  );
  routes[`GET ${GROUP}/fixed-costs`] = waiting;
  // 一覧に戻ったときの読み直しが終わる前に、追加を開く。
  const [todos] = screen.getAllByRole("link", { name: "Todo" });
  if (!todos) throw new Error("Todoがありません");
  await user.click(todos);
  await heading("Todo");
  act(() => window.history.back());
  await user.click(await add());
  await heading("固定費を追加");
  expect(waiting).toHaveBeenCalledOnce();
  await user.type(field("名前"), "家賃");
  await user.type(field("金額"), "80");
  await chooseCategory(user);
  // 保存は済むが、応答は届かない。
  const key = `POST ${GROUP}/fixed-costs`;
  routes[key] = async (body, url) => {
    works[key]?.(body);
    await act(async () => release());
    return offline(body, url);
  };
  await save(user);
  await screen.findByRole("alert");
  recover();
  await save(user);
  await left();

  // 読み直しを待たせたままでも、1つだけ出る。
  expect(await screen.findAllByRole("link", { name: /家賃/ })).toHaveLength(1);
  expect(waiting).toHaveBeenCalledTimes(2);
  await act(async () => release());
});
