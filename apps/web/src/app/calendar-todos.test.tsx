import type { Todo } from "@lifelog/contract";
import { focusManager } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  apiError,
  json,
  offline,
  sampleEvent,
  sampleGroup,
  sampleTodo,
  stubSession,
} from "../test-api";
import { findHome } from "../test-home";
import { App } from "./app";

vi.mock("../features/calendar/observe-lanes", () => ({
  observeLanes: (onChange: (lanes: number) => void) => () => onChange(3),
}));

const EVENTS = "GET /api/groups/g1/events";
const DUE = "GET /api/groups/g1/todos/due";
const completion = (id: string) =>
  `PUT /api/groups/g1/todos/${id}/completion` as const;
const DONE = "2027-01-02T00:00:00.000Z";

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["Date", "setTimeout", "clearTimeout"],
    shouldAdvanceTime: true,
    advanceTimeDelta: 20,
  });
  vi.setSystemTime(new Date("2027-01-14T03:00:00Z"));
});

afterEach(() => {
  focusManager.setFocused(undefined);
  vi.useRealTimers();
});

const trip = sampleEvent({
  id: "trip",
  title: "温泉旅行",
  startDate: "2027-01-22",
  endDate: "2027-01-23",
});
const call = sampleTodo({
  id: "call",
  title: "宿に連絡",
  dueDate: "2027-01-22",
  eventId: "trip",
  eventTitle: "温泉旅行",
});
const pack = sampleTodo({
  id: "pack",
  title: "荷造り",
  dueDate: "2027-01-22",
  memberId: "m1",
});
const card = sampleTodo({
  id: "card",
  title: "はがき",
  dueDate: "2027-01-22",
  memberId: "m2",
  completedAt: DONE,
});
const december = sampleTodo({
  id: "december",
  title: "大掃除",
  dueDate: "2026-12-30",
});
const someday = sampleTodo({ id: "someday", title: "写真を整理" });

// 締切の期間と完了を覚える、小さなサーバー。
function renderAt(
  path: string,
  initial: Todo[] = [card, pack, call, december, someday],
  before?: (routes: ReturnType<typeof stubSession>["routes"]) => void,
) {
  window.history.pushState(null, "", path);
  const api = stubSession("user1@example.com", sampleGroup);
  const server = new Map(initial.map((todo) => [todo.id, todo]));
  api.routes[EVENTS] = () => json({ events: [trip] });
  api.routes[DUE] = (_, url) => {
    const [from, to] = ["from", "to"].map((key) => url.searchParams.get(key));
    return json({
      todos: [...server.values()].filter(
        ({ dueDate }) =>
          dueDate && from && to && dueDate >= from && dueDate <= to,
      ),
    });
  };
  const complete = (id: string) => (body: unknown) => {
    const { completed } = body as { completed: boolean };
    const todo = {
      ...(server.get(id) as Todo),
      completedAt: completed ? new Date().toISOString() : null,
    };
    server.set(id, todo);
    return json(todo);
  };
  for (const { id } of initial) {
    api.routes[completion(id)] = complete(id);
    api.routes[`GET /api/groups/g1/todos/${id}`] = () => json(server.get(id));
  }
  before?.(api.routes);
  render(<App />);
  return {
    ...api,
    server,
    complete,
    user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }),
    sent: () =>
      api.fetch.mock.calls
        .filter(([, init]) => init.method === "PUT")
        .map(([, init]) => JSON.parse(init.body as string).completed),
    requests: (part: string) =>
      api.fetch.mock.calls
        .map(([path]) => path)
        .filter((path) => {
          return path.includes(part);
        }),
  };
}

const marks = () => screen.queryAllByTestId("calendar-todo");
const mark = (title: string) =>
  marks().find(({ textContent }) => textContent === title);
const names = () => marks().map(({ textContent }) => textContent);
const summary = () => screen.getByTestId("month-summary").textContent;
const radio = (name: string) => screen.getByRole("radio", { name });
const dayButton = (date: string) => {
  const button = document
    .querySelector(`time[datetime="${date}"]`)
    ?.closest("button");
  if (!button) throw new Error(`マスがありません: ${date}`);
  return button;
};
const findSheet = () => screen.findByRole("dialog");
const rows = () =>
  within(screen.getByRole("dialog"))
    .queryAllByRole("listitem")
    .map((item) => [...item.querySelectorAll("a p")].map((p) => p.textContent));
const titles = () => rows().map(([title]) => title);
const checkbox = (title: string) =>
  screen.getByRole("checkbox", { name: `${title}を完了にする` });
const findCheckbox = (title: string) =>
  screen.findByRole("checkbox", { name: `${title}を完了にする` });
const status = () =>
  within(screen.getByRole("dialog")).getByRole("status").textContent;
const retryButton = () => screen.findByRole("button", { name: "もう一度試す" });
const skipRetries = () => act(() => vi.advanceTimersByTimeAsync(10_000));
const comeBack = () =>
  act(async () => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });

test("締切の日に、予定の後に、未完了、完了済みの順で並べる", async () => {
  const more = sampleTodo({ id: "more", title: "予約", dueDate: "2027-01-05" });
  const old = { ...more, id: "old", title: "あいさつ", completedAt: DONE };
  renderAt("/", [old, more, december, someday, call]);

  await waitFor(() => expect(marks()).toHaveLength(4));
  expect(names()).not.toContain("写真を整理");
  expect(mark("予約")).toHaveStyle({ gridRow: "1" });
  expect(mark("あいさつ")).toHaveStyle({ gridRow: "2" });
  expect(mark("宿に連絡")).toHaveStyle({ gridRow: "2" });
  // 完了したものにだけ、チェックの印が付く。
  expect(mark("あいさつ")?.querySelector("svg")).toBeInTheDocument();
  expect(mark("予約")?.querySelector("svg")).not.toBeInTheDocument();
  expect(mark("あいさつ")).toHaveClass("opacity-80");
  expect(mark("大掃除")).toHaveClass("opacity-80");
  // 色は担当者で変えない。
  expect(mark("予約")).toHaveClass("text-sub");
});

test("入らない日の「+N」は、予定とTodoを合わせて数える", async () => {
  renderAt("/");

  await waitFor(() => expect(names()).toEqual(["大掃除", "宿に連絡"]));
  expect(screen.getByText("+2")).toBeInTheDocument();
  expect(
    screen.getByRole("button", {
      name: "1月22日 金曜日、予定1件、Todo3件",
    }),
  ).toHaveAccessibleDescription("温泉旅行、宿に連絡、荷造り、はがき（完了）");
  expect(dayButton("2026-12-30")).toHaveAccessibleName(
    "12月30日 水曜日、Todo1件",
  );
  expect(dayButton("2027-01-23")).toHaveAccessibleName(
    "1月23日 土曜日、予定1件",
  );
});

test("表示中の月が締切の未完了だけを、選んだメンバーで数える", async () => {
  const { user } = renderAt("/");
  await waitFor(() => expect(summary()).toContain("未完了のTodo2件"));

  await user.click(radio("はなこ"));
  // 全員のものは、どの表示にも出す。
  expect(summary()).toContain("未完了のTodo1件");
  expect(names()).toEqual(["大掃除", "宿に連絡", "はがき"]);
  await user.click(radio("たろう"));
  expect(summary()).toContain("未完了のTodo2件");
  expect(names()).toEqual(["大掃除", "宿に連絡", "荷造り"]);
});

test("予定と同じ期間を読み、読み終わるまで前の月のTodoも件数も出さない", async () => {
  const { user, routes, requests } = renderAt("/");
  await waitFor(() => expect(marks()).not.toHaveLength(0));
  expect(requests("/todos/due").sort()).toEqual([
    "/api/groups/g1/todos/due?from=2026-11-29&to=2027-01-09",
    "/api/groups/g1/todos/due?from=2026-12-27&to=2027-02-06",
    "/api/groups/g1/todos/due?from=2027-01-31&to=2027-03-13",
  ]);

  routes[DUE] = () => new Promise(() => {});
  await user.click(screen.getByRole("button", { name: "次の月" }));
  await user.click(screen.getByRole("button", { name: "次の月" }));

  expect(await findHome()).toHaveTextContent("2027年3月");
  expect(marks()).toEqual([]);
  expect(summary()).toContain("未完了のTodo–件");
});

test("家計簿では、マスには出さず、1日の詳細には予定もTodoも出す", async () => {
  const { user } = renderAt("/?view=account-book");
  await findHome();
  expect(marks()).toEqual([]);
  expect(dayButton("2027-01-22")).toHaveAccessibleName("1月22日 金曜日");

  await user.click(dayButton("2027-01-22"));
  await findSheet();

  await waitFor(() =>
    expect(titles()).toEqual(["温泉旅行", "宿に連絡", "荷造り", "はがき"]),
  );
  expect(marks()).toEqual([]);
});

test("1日の詳細では、担当者と紐づく予定を出し、押すと編集に進んで、詳細に戻る", async () => {
  const { user } = renderAt("/?day=2027-01-22");
  await findCheckbox("宿に連絡");
  expect(
    within(screen.getByRole("dialog"))
      .getAllByRole("heading", { level: 3 })
      .map(({ textContent }) => textContent),
  ).toEqual(["予定", "Todo"]);
  expect(rows().slice(1)).toEqual([
    ["宿に連絡", "全員・温泉旅行に紐づけ"],
    ["荷造り", "たろう"],
    ["はがき", "はなこ"],
  ]);

  await user.click(screen.getByRole("link", { name: /宿に連絡/ }));
  await screen.findByRole("heading", { level: 1, name: "Todoを編集" });
  await user.click(await screen.findByRole("button", { name: "キャンセル" }));

  expect(await findSheet()).toHaveAccessibleName("1月22日(金)");
  expect(await findCheckbox("宿に連絡")).not.toBeChecked();
});

test("チェックすると、行はその場に残り、マスと件数が変わる。開き直すと後ろに並ぶ", async () => {
  const { user, fetch } = renderAt("/", [call, pack]);
  await waitFor(() => expect(summary()).toContain("未完了のTodo2件"));
  await user.click(dayButton("2027-01-22"));
  await user.click(await findCheckbox("宿に連絡"));

  expect(checkbox("宿に連絡")).toBeChecked();
  expect(checkbox("宿に連絡")).toHaveFocus();
  await waitFor(() => expect(summary()).toContain("未完了のTodo1件"));
  expect(dayButton("2027-01-22")).toHaveAccessibleDescription(
    "温泉旅行、荷造り、宿に連絡（完了）",
  );
  // 読み直した後も、動かない。
  const reads = () =>
    fetch.mock.calls.filter(([path]) => path.includes("/due")).length;
  const before = reads();
  await comeBack();
  await waitFor(() => expect(reads()).toBeGreaterThan(before));
  expect(titles()).toEqual(["温泉旅行", "宿に連絡", "荷造り"]);

  await user.keyboard("{Escape}");
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  await user.click(dayButton("2027-01-22"));
  await findSheet();
  expect(titles()).toEqual(["温泉旅行", "荷造り", "宿に連絡"]);
});

test("相手が足したTodoは最後に足し、今ある行を動かさない", async () => {
  const { server } = renderAt("/?day=2027-01-22", [call, pack]);
  await findCheckbox("宿に連絡");

  server.set("a", sampleTodo({ id: "a", title: "a", dueDate: "2027-01-22" }));
  await comeBack();

  await findCheckbox("a");
  expect(titles()).toEqual(["温泉旅行", "宿に連絡", "荷造り", "a"]);
});

test("遅い通信の間に続けて押しても、最後に押した状態になる", async () => {
  const { user, routes, complete, sent, server } = renderAt("/?day=2027-01-22");
  const answers: (() => void)[] = [];
  routes[completion("call")] = (body) =>
    new Promise((resolve) => {
      answers.push(() => resolve(complete("call")(body)));
    });
  const box = await findCheckbox("宿に連絡");

  for (const checked of [true, false, true]) {
    await user.click(box);
    await waitFor(() => expect(box.matches(":checked")).toBe(checked));
  }
  expect(sent()).toEqual([true]);
  await act(async () => answers[0]?.());

  // 途中の分は送らず、最後の分だけを送る。
  await waitFor(() => expect(answers).toHaveLength(2));
  expect(box).toBeChecked();
  await act(async () => answers[1]?.());
  await comeBack();
  expect(sent()).toEqual([true, true]);
  expect(box).toBeChecked();
  expect(server.get("call")?.completedAt).not.toBeNull();
});

const tapAt = (
  user: ReturnType<typeof renderAt>["user"],
  title: string,
  y: number,
) =>
  user.pointer([
    {
      keys: "[MouseLeft]",
      target: checkbox(title),
      coords: { clientX: 30, clientY: y },
    },
  ]);
const sheetNotice = async () => {
  const dialog = await findSheet();
  return within(dialog).findByRole("alert");
};

test("保存できなければ、一覧の外に理由をまとめて出し、閉じられる", async () => {
  const { user, routes } = renderAt("/?day=2027-01-22", [call, pack]);
  routes[completion("call")] = offline;
  routes[completion("pack")] = offline;
  await user.click(await findCheckbox("宿に連絡"));

  expect(await sheetNotice()).toHaveTextContent(
    "「宿に連絡」を完了にできませんでした。もう一度お試しください",
  );
  // 行の間に出すと、ほかの行が動く。
  expect((await sheetNotice()).closest("section")).toBeNull();
  expect(checkbox("宿に連絡")).not.toBeChecked();
  await tapAt(user, "荷造り", 458);
  await waitFor(async () =>
    expect(await sheetNotice()).toHaveTextContent("「宿に連絡」「荷造り」"),
  );

  await user.click(screen.getByRole("button", { name: "知らせを閉じる" }));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole("dialog")).toHaveFocus());
});

test("保存している間にシートを閉じても、開き直すと、その日の理由が出る", async () => {
  const other = sampleTodo({ id: "o", title: "予約", dueDate: "2027-01-20" });
  const { user, routes } = renderAt("/", [call, other]);
  let fail = () => {};
  routes[completion("call")] = () =>
    new Promise((_, reject) => {
      fail = () => reject(new TypeError("Failed to fetch"));
    });
  await waitFor(() => expect(marks()).toHaveLength(2));
  const close = async () => {
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  };
  await user.click(dayButton("2027-01-22"));
  await user.click(await findCheckbox("宿に連絡"));
  await close();
  await act(async () => fail());

  // ほかの日には出さない。
  await user.click(dayButton("2027-01-20"));
  await findCheckbox("予約");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await close();
  await user.click(dayButton("2027-01-22"));
  expect(await sheetNotice()).toHaveTextContent(
    "「宿に連絡」を完了にできません",
  );
});

test("シートを閉じた後に保存できなければ、カレンダーに理由を重ねて出し、閉じられる", async () => {
  const { user, routes } = renderAt("/?day=2027-01-22", [call]);
  let fail = () => {};
  routes[completion("call")] = () =>
    new Promise((_, reject) => {
      fail = () => reject(new TypeError("Failed to fetch"));
    });
  await user.click(await findCheckbox("宿に連絡"));
  await user.keyboard("{Escape}");
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(dayButton("2027-01-22")).toHaveAccessibleDescription(/（完了）/);
  routes[DUE] = offline;
  await act(async () => fail());

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "「宿に連絡」を完了にできませんでした",
  );
  expect(dayButton("2027-01-22")).not.toHaveAccessibleDescription(/（完了）/);
  // 読み込めなかった知らせと、重ならないように並べる。
  await skipRetries();
  await waitFor(() => expect(screen.getAllByRole("alert")).toHaveLength(2));

  await user.click(screen.getByRole("button", { name: "知らせを閉じる" }));
  expect(screen.getByRole("alert")).toHaveTextContent(
    "サーバーにつながりません",
  );
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});

test("押した行が削除されていて次の行が同じ場所に来ても、ダブルタップの2回目では押さない", async () => {
  const { user, routes, server } = renderAt("/?day=2027-01-22", [call, pack]);
  routes[completion("call")] = () => {
    server.delete("call");
    return apiError("not_found", 404);
  };
  await findCheckbox("宿に連絡");
  await tapAt(user, "宿に連絡", 400);
  await waitFor(() => expect(titles()).toEqual(["温泉旅行", "荷造り"]));
  // 行が消えても、近い行に移る。
  await waitFor(() => expect(checkbox("荷造り")).toHaveFocus());
  await tapAt(user, "荷造り", 400);

  expect(checkbox("荷造り")).not.toBeChecked();
  expect(server.get("pack")?.completedAt).toBeNull();
});

test("読み直してフォーカスのある題名の行が消えても、フォーカスはシートに残る", async () => {
  const { server } = renderAt("/?day=2027-01-22", [call, pack]);
  await findCheckbox("宿に連絡");
  screen.getByRole("link", { name: /宿に連絡/ }).focus();

  server.delete("call");
  await comeBack();
  await waitFor(() => expect(titles()).toEqual(["温泉旅行", "荷造り"]));

  await waitFor(() => expect(screen.getByRole("dialog")).toHaveFocus());
});

test("完了したものは薄くし、前後の月の日付ではさらに薄くする", async () => {
  renderAt("/?day=2027-01-22", [
    card,
    pack,
    { ...december, completedAt: DONE },
    sampleTodo({ id: "beans", title: "豆", dueDate: "2027-02-03" }),
  ]);
  await findCheckbox("荷造り");

  expect(mark("荷造り")?.className).not.toContain("opacity");
  expect(mark("はがき")).toHaveClass("opacity-80");
  expect(mark("豆")).toHaveClass("opacity-80");
  expect(mark("大掃除")).toHaveClass("opacity-65");
  const title = (name: string) =>
    within(screen.getByRole("dialog")).getByText(name);
  expect(title("はがき")).toHaveClass("text-ink/70");
  expect(title("荷造り")).not.toHaveClass("text-ink/70");
});

test("相手が先に削除していたら、行を外し、理由をシートの中に出す", async () => {
  const { user, routes, server } = renderAt("/?day=2027-01-22", [call]);
  routes[EVENTS] = () => json({ events: [] });
  await comeBack();
  routes[completion("call")] = () => {
    server.delete("call");
    return apiError("not_found", 404);
  };
  await user.click(await findCheckbox("宿に連絡"));

  const dialog = screen.getByRole("dialog");
  expect(await within(dialog).findByRole("alert")).toHaveTextContent(
    "「宿に連絡」は削除されています",
  );
  expect(titles()).toEqual([]);
  expect(status()).toBe("予定もTodoも家計簿の記録もありません");
  await user.click(screen.getByRole("button", { name: "知らせを閉じる" }));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await waitFor(() => expect(dialog).toHaveFocus());
});

test("どちらもない日は1つの文だけを、片方だけの日はある方だけを出す", async () => {
  const lonely = { ...pack, dueDate: "2027-01-12" };
  const { user } = renderAt("/?day=2027-01-13", [lonely]);
  const dialog = await findSheet();
  await waitFor(() =>
    expect(status()).toBe("予定もTodoも家計簿の記録もありません"),
  );
  const headings = () =>
    screen
      .queryAllByRole("heading", { level: 3 })
      .map(({ textContent }) => textContent);
  expect(headings()).toEqual([]);

  await user.keyboard("{Escape}");
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  await user.click(dayButton("2027-01-12"));
  await findCheckbox("荷造り");
  expect(headings()).toEqual(["Todo"]);
  expect(status()).toBe("");
});

test("相手だけのTodoがある日は、自分の表示では、ないと伝える", async () => {
  renderAt("/?member=m1&day=2027-01-12", [
    { ...pack, memberId: "m2", dueDate: "2027-01-12" },
  ]);
  await findSheet();
  await waitFor(() =>
    expect(status()).toBe("予定もTodoも家計簿の記録もありません"),
  );
});

test.each([
  ["Todo", DUE, EVENTS, "/todos/due", ["温泉旅行"]],
  ["予定", EVENTS, DUE, "/events", ["宿に連絡"]],
] as const)(
  "%sだけ読めなければ、読めた方を出し、読めなかった方だけを読み直す",
  async (name, broken, _, path, shown) => {
    const { user, routes, requests } = renderAt("/", [call], (routes) => {
      routes[broken] = offline;
    });
    await findHome();
    await skipRetries();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "サーバーにつながりません",
    );
    expect(summary()).toContain(`${name === "予定" ? name : "のTodo"}–件`);
    expect(summary()).toContain("1件");

    await user.click(dayButton("2027-01-22"));
    const dialog = await findSheet();
    expect(titles()).toEqual(shown);
    expect(status()).toBe(`${name}を読み込めませんでした`);

    routes[broken] = () =>
      json(broken === DUE ? { todos: [call] } : { events: [trip] });
    const all = requests("from=").length;
    const own = requests(`${path}?from=`).length;
    await user.click(
      within(dialog).getByRole("button", { name: "もう一度試す" }),
    );
    await waitFor(() => expect(titles()).toEqual(["温泉旅行", "宿に連絡"]));
    expect(status()).toBe("");
    expect(requests("from=").length - all).toBe(1);
    expect(requests(`${path}?from=`).length - own).toBe(1);
  },
);

test("どちらも読めなくても、知らせとボタンは1つで、両方を読み直す", async () => {
  const { user, routes } = renderAt("/", [call], (routes) => {
    routes[DUE] = offline;
    routes[EVENTS] = offline;
  });
  await findHome();
  await skipRetries();
  const retry = await retryButton();
  expect(screen.getAllByRole("alert")).toHaveLength(1);

  await user.click(retry);
  expect(retry).toHaveAttribute("aria-disabled", "true");
  await skipRetries();
  await waitFor(() => expect(retry).toHaveAttribute("aria-disabled", "false"));

  await user.click(dayButton("2027-01-22"));
  const dialog = await findSheet();
  expect(status()).toBe("予定とTodoを読み込めませんでした");
  routes[DUE] = () => json({ todos: [call] });
  routes[EVENTS] = () => json({ events: [trip] });
  await user.click(
    within(dialog).getByRole("button", { name: "もう一度試す" }),
  );
  await waitFor(() => expect(titles()).toEqual(["温泉旅行", "宿に連絡"]));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("「この日に追加」でTodoに切り替えて保存すると、詳細とカレンダーに出る", async () => {
  const { user, routes, server } = renderAt("/", [call]);
  routes["POST /api/groups/g1/todos"] = (body) => {
    const todo = sampleTodo({ ...(body as Todo), id: "new" });
    server.set("new", todo);
    return json(todo, 201);
  };
  await findHome();
  await user.click(dayButton("2027-01-20"));
  await user.click(await screen.findByRole("link", { name: /この日に追加/ }));
  await screen.findByLabelText("予定名");
  await user.click(radio("Todo"));
  expect(await screen.findByLabelText("締切日（なしでもよい）")).toHaveValue(
    "2027-01-20",
  );
  await user.type(screen.getByLabelText("タイトル"), "本を返す");
  await user.click(screen.getByRole("button", { name: "保存" }));

  expect(await findSheet()).toHaveAccessibleName("1月20日(水)");
  expect(await findCheckbox("本を返す")).not.toBeChecked();
  expect(names()).toContain("本を返す");
  expect(summary()).toContain("未完了のTodo2件");
});
