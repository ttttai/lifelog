import type { Event, Todo, TodoDraft } from "@lifelog/contract";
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

const EVENTS = "/api/groups/g1/events";
const TODOS = "/api/groups/g1/todos";

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["Date", "setTimeout", "clearTimeout"],
    shouldAdvanceTime: true,
    advanceTimeDelta: 20,
  });
  // 日本時間の11時。
  vi.setSystemTime(new Date("2027-01-14T02:00:00Z"));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const trip = sampleEvent({
  id: "trip",
  title: "温泉旅行",
  startDate: "2027-01-22",
  endDate: "2027-01-23",
});
const lunch = sampleEvent({
  id: "lunch",
  title: "友人とランチ",
  memberId: "m2",
  startDate: "2027-02-03",
  startTime: "12:00",
  endTime: "14:00",
});
const yoga = sampleEvent({
  id: "yoga",
  title: "ヨガ",
  memberId: "m1",
  startDate: "2026-06-02",
  startTime: "19:30",
  endTime: "20:30",
  recurrence: "weekly",
});
const packing = sampleTodo({
  id: "packing",
  title: "荷造りをする",
  dueDate: "2027-01-21",
  eventId: "trip",
  eventTitle: "温泉旅行",
  note: "着替え",
});
const booking = sampleTodo({
  id: "booking",
  title: "宿を予約する",
  dueDate: "2027-01-10",
  memberId: "m1",
  eventId: "trip",
  eventTitle: "温泉旅行",
  completedAt: "2027-01-09T00:00:00.000Z",
});
const rent = sampleTodo({ id: "rent", title: "家賃", memberId: "m2" });

// 予定とTodoを覚えて返す、小さなサーバー。
function renderAt(
  path: string,
  { todos: initial = [packing, booking, rent] }: { todos?: Todo[] } = {},
) {
  window.history.pushState(null, "", path);
  const api = stubSession("user1@example.com", sampleGroup);
  const events = new Map([trip, lunch, yoga].map((each) => [each.id, each]));
  const todos = new Map(initial.map((todo) => [todo.id, todo]));
  const { routes } = api;
  const withTitle = (todo: Todo): Todo => ({
    ...todo,
    eventTitle: (todo.eventId && events.get(todo.eventId)?.title) || null,
  });
  const list = (filter: (todo: Todo) => boolean) =>
    [...todos.values()].filter(filter).map(withTitle);
  const save = (id: string, todo: Todo, status = 200) => {
    if (todo.eventId && !events.has(todo.eventId)) {
      return json(
        {
          error: {
            code: "validation_failed",
            fields: [
              {
                path: "eventId",
                message: "紐づく予定が見つかりません。選び直してください",
              },
            ],
          },
        },
        400,
      );
    }
    todos.set(id, todo);
    return json(withTitle(todo), status);
  };
  const addTodoRoutes = (id: string) => {
    const get = () => todos.get(id);
    routes[`GET ${TODOS}/${id}`] = () => {
      const todo = get();
      return todo ? json(withTitle(todo)) : apiError("not_found", 404);
    };
    routes[`PUT ${TODOS}/${id}`] = (body) => {
      const { version, ...draft } = body as TodoDraft & { version: number };
      const todo = get();
      if (!todo) return apiError("not_found", 404);
      if (todo.version !== version) return apiError("version_conflict", 409);
      return save(id, { ...todo, ...draft, version: version + 1 });
    };
    routes[`PUT ${TODOS}/${id}/completion`] = (body) => {
      const todo = get();
      if (!todo) return apiError("not_found", 404);
      const { completed } = body as { completed: boolean };
      return save(id, {
        ...todo,
        completedAt: completed ? new Date().toISOString() : null,
      });
    };
    routes[`DELETE ${TODOS}/${id}`] = () =>
      todos.delete(id)
        ? new Response(null, { status: 204 })
        : apiError("not_found", 404);
  };
  for (const { id } of initial) addTodoRoutes(id);
  const deleteEvent = (id: string) => {
    events.delete(id);
    for (const todo of todos.values()) {
      if (todo.eventId === id) todos.set(todo.id, { ...todo, eventId: null });
    }
  };
  routes[`GET ${EVENTS}`] = () => json({ events: [...events.values()] });
  for (const { id } of [trip, lunch, yoga]) {
    routes[`GET ${EVENTS}/${id}`] = () =>
      events.has(id) ? json(events.get(id)) : apiError("not_found", 404);
    routes[`GET ${EVENTS}/${id}/todos`] = () =>
      events.has(id)
        ? json({ todos: list(({ eventId }) => eventId === id) })
        : apiError("not_found", 404);
    routes[`PUT ${EVENTS}/${id}`] = (body) => {
      const event = sampleEvent({ ...(body as Event), id, version: 2 });
      events.set(id, event);
      return json(event);
    };
    routes[`DELETE ${EVENTS}/${id}`] = () => {
      deleteEvent(id);
      return new Response(null, { status: 204 });
    };
  }
  routes[`GET ${TODOS}/open`] = () =>
    json({ todos: list(({ completedAt }) => completedAt === null) });
  routes[`GET ${TODOS}/completed`] = () =>
    json({
      todos: list(({ completedAt }) => completedAt !== null),
      nextCursor: null,
    });
  routes[`POST ${TODOS}`] = (body) => {
    addTodoRoutes("new");
    return save(
      "new",
      sampleTodo({ ...(body as TodoDraft), id: "new", version: 1 }),
      201,
    );
  };
  render(<App />);
  return {
    ...api,
    events,
    todos,
    deleteEvent,
    user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }),
    sent: (method: string) =>
      api.fetch.mock.calls
        .filter(([, init]) => init.method === method)
        .map(([, init]) => JSON.parse((init.body as string) ?? "null")),
  };
}

const heading = (name: string) =>
  screen.findByRole("heading", { level: 1, name });
const field = (name: string) => screen.getByLabelText(name);
const DUE = "締切日（なしでもよい）";
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const save = () => button("保存");
const link = (name: string | RegExp) => screen.findByRole("link", { name });
const radio = (name: string) => screen.getByRole("radio", { name });
const checkbox = (title: string) =>
  screen.getByRole("checkbox", { name: `${title}を完了にする` });
const change = (name: string, value: string) =>
  fireEvent.change(field(name), { target: { value } });
const menuAdd = async () =>
  (await screen.findAllByRole("link", { name: "追加" }))[0] as HTMLElement;
const findPicker = () => screen.findByRole("dialog", { name: "紐づく予定" });
const pickerMonth = (picker: HTMLElement) =>
  within(picker).getByRole("heading", { level: 3 }).textContent;
const pickerRows = (picker: HTMLElement) =>
  within(picker)
    .getAllByRole("listitem")
    .map(({ textContent }) => textContent);
const linkedTodos = () =>
  within(screen.getByRole("region", { name: "紐づくTodo" }))
    .queryAllByRole("listitem")
    .map(({ textContent }) => textContent);
const skipRetries = () => act(() => vi.advanceTimersByTimeAsync(10_000));
const openForm = async () => {
  await heading("追加");
  await screen.findByLabelText("タイトル");
};

// 答える時を選べるようにする。
function hold(
  routes: ReturnType<typeof renderAt>["routes"],
  key: string,
): () => Promise<void> {
  const handler = routes[key] ?? offline;
  let finish = () => {};
  routes[key] = (body, url) =>
    new Promise((resolve) => {
      finish = () => resolve(handler(body, url));
    });
  return () => act(async () => finish());
}

test.each(["/todos/new", "/todos/packing/edit"])(
  "%sを直接開いてキャンセルすると、Todoの一覧に移る",
  async (path) => {
    const { user } = renderAt(path);
    await screen.findByLabelText("タイトル");
    await user.click(button("キャンセル"));

    await heading("Todo");
  },
);

test("Todoの一覧の「追加」は、選んでいる人のTodoになり、保存すると同じ一覧に戻る", async () => {
  const { user, sent } = renderAt("/?member=m1");
  await findHome();
  await user.click(await link("Todo"));
  await heading("Todo");
  await user.click(radio("はなこ"));
  const { search } = window.location;
  await user.click(await menuAdd());
  await openForm();

  expect(await heading("追加")).toHaveFocus();
  expect(radio("Todo")).toBeChecked();
  expect(field("タイトル")).toHaveValue("");
  expect(field(DUE)).toHaveValue("");
  expect(radio("はなこ")).toBeChecked();
  expect(button("紐づく予定: なし")).toBeInTheDocument();

  await user.type(field("タイトル"), " 本を返す ");
  await user.click(save());

  await heading("Todo");
  expect(sent("POST")).toEqual([
    {
      id: expect.any(String),
      title: "本を返す",
      dueDate: null,
      memberId: "m2",
      eventId: null,
      note: null,
    },
  ]);
  expect(checkbox("本を返す")).toBeInTheDocument();
  expect(window.location.search).toBe(search);
});

test("Todoの一覧が「全体」なら、カレンダーで人を選んでいても全員のTodoになる", async () => {
  const { user } = renderAt("/?member=m1");
  await findHome();
  await user.click(await link("Todo"));
  await heading("Todo");
  await user.click(await menuAdd());
  await openForm();

  expect(radio("全員")).toBeChecked();
});

test("カレンダーの「追加」は予定になり、切り替えると、タイトルとメンバーだけを引き継ぐ", async () => {
  const { user } = renderAt("/?month=2027-02&member=m1");
  await findHome();
  await user.click(await menuAdd());
  await heading("追加");
  expect(radio("予定")).toBeChecked();
  const depth = window.history.length;
  await user.type(field("予定名"), "手土産を買う");
  await user.click(radio("はなこ"));
  change("メモ", "駅前");
  await user.click(radio("Todo"));

  await openForm();
  expect(field("タイトル")).toHaveValue("手土産を買う");
  expect(radio("はなこ")).toBeChecked();
  expect(field("メモ")).toHaveValue("");
  expect(field(DUE)).toHaveValue("");
  expect(radio("Todo")).toHaveFocus();
  expect(window.location.search).not.toContain("手土産");
  expect(decodeURIComponent(window.location.search)).not.toContain("手土産");

  await user.type(field("タイトル"), "2");
  await user.click(radio("全員"));
  await user.click(radio("予定"));
  await screen.findByLabelText("予定名");
  expect(field("予定名")).toHaveValue("手土産を買う2");
  expect(radio("全員")).toBeChecked();
  expect(radio("予定")).toHaveFocus();
  expect(window.history.length).toBe(depth);

  // 切り替えた後も、来た画面に戻る。
  await user.click(button("キャンセル"));
  expect(await findHome()).toHaveTextContent("2027年2月");
});

test("追加の画面でメニューの「追加」を押しても、入力も履歴も変わらない", async () => {
  const { user } = renderAt("/todos");
  await heading("Todo");
  await user.click(await menuAdd());
  await openForm();
  const depth = window.history.length;
  await user.type(field("タイトル"), "本を返す");

  await user.click(await menuAdd());

  expect(field("タイトル")).toHaveValue("本を返す");
  expect(window.history.length).toBe(depth);
  await user.click(button("キャンセル"));
  await heading("Todo");
});

test("保存している間は、続けて押しても1回しか送らず、種類も切り替わらない", async () => {
  const { user, routes, sent } = renderAt("/todos/new");
  await openForm();
  const finish = hold(routes, `POST ${TODOS}`);
  await user.type(field("タイトル"), "本を返す");
  act(() => {
    save().click();
    save().click();
  });
  await waitFor(() => expect(save()).toHaveAttribute("aria-disabled", "true"));
  await user.click(radio("予定"));

  expect(field("タイトル")).toHaveValue("本を返す");
  expect(sent("POST")).toHaveLength(1);
  await finish();
  // 直接開いたので、一覧に移る。
  await heading("Todo");
  expect(await screen.findByText("本を返す")).toBeInTheDocument();
});

test("開いていた日を締切日にし、消して締切なしにできる", async () => {
  const { user, sent } = renderAt("/?day=2027-01-24");
  await user.click(await link("＋ この日に追加"));
  await heading("追加");
  await user.click(radio("Todo"));
  await openForm();
  expect(field(DUE)).toHaveValue("2027-01-24");

  await user.click(button("締切日を消す"));

  expect(field(DUE)).toHaveValue("");
  expect(field(DUE)).toHaveFocus();
  expect(
    screen.queryByRole("button", { name: "締切日を消す" }),
  ).not.toBeInTheDocument();
  await user.type(field("タイトル"), "a");
  await user.click(save());
  await screen.findByRole("dialog");
  expect(sent("POST")).toMatchObject([{ dueDate: null }]);
});

test("カレンダーの端に出る、締切日にできない日から開いたら、締切なしにする", async () => {
  renderAt("/todos/new?day=1999-12-28");
  await openForm();

  expect(field(DUE)).toHaveValue("");
});

test("正しくない項目の近くに理由を出し、最初の項目に移る", async () => {
  const { user, sent } = renderAt("/todos/new");
  await openForm();
  change(DUE, "1999-12-31");
  change("メモ", "あ".repeat(2001));
  await user.click(save());

  expect(field("タイトル")).toHaveFocus();
  expect(field("タイトル")).toHaveAccessibleDescription(
    "タイトルを入力してください",
  );
  expect(field(DUE)).toHaveAccessibleDescription(
    "締切日を正しく入力してください",
  );
  expect(field("メモ")).toHaveAccessibleDescription(
    "メモは2000文字以内で入力してください",
  );
  expect(sent("POST")).toEqual([]);
  await user.type(field("タイトル"), "a");
  expect(field("タイトル")).toBeValid();
  expect(field(DUE)).toBeInvalid();
});

test("途中まで入れた締切日は、締切なしにせずに理由を出す", async () => {
  const { user, sent } = renderAt("/todos/new");
  await openForm();
  await user.type(field("タイトル"), "a");
  Object.defineProperty(field(DUE), "validity", { value: { badInput: true } });
  await user.click(save());

  expect(field(DUE)).toHaveFocus();
  expect(field(DUE)).toHaveAccessibleDescription(
    "締切日を正しく入力してください",
  );
  expect(sent("POST")).toEqual([]);
});

test("保存に失敗しても入力は残り、もう一度試せる", async () => {
  const { user, routes } = renderAt("/todos/new");
  await openForm();
  const create = routes[`POST ${TODOS}`] ?? offline;
  routes[`POST ${TODOS}`] = offline;
  await user.type(field("タイトル"), "本を返す");
  await user.click(save());

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "保存できませんでした。もう一度お試しください",
  );
  expect(field("タイトル")).toHaveValue("本を返す");
  routes[`POST ${TODOS}`] = create;
  await user.click(save());
  await heading("Todo");
});

test("予定から追加すると、紐づけと開始日が入り、予定に戻って出る", async () => {
  const { user, sent } = renderAt("/events/trip");
  await user.click(await link("＋ この予定のTodoを追加"));
  await openForm();

  expect(field(DUE)).toHaveValue("2027-01-22");
  expect(button("紐づく予定: 温泉旅行")).toBeInTheDocument();
  // 種類を切り替えて戻しても、紐づけは残る。
  await user.click(radio("予定"));
  await screen.findByLabelText("予定名");
  await user.click(radio("Todo"));
  await openForm();
  expect(button("紐づく予定: 温泉旅行")).toBeInTheDocument();

  await user.type(field("タイトル"), "手土産を買う");
  await user.click(save());

  await heading("予定");
  expect(sent("POST")).toMatchObject([
    { eventId: "trip", dueDate: "2027-01-22" },
  ]);
  expect(linkedTodos()).toEqual([
    "荷造りをする1月21日(木)・全員",
    "手土産を買う1月22日(金)・全員",
    "宿を予約する1月10日(日)・たろう",
  ]);
});

test("紐づける予定を直接開いて読み込めなければ、試し直せる", async () => {
  const { user, routes } = renderAt("/todos/new?event=trip");
  const get = routes[`GET ${EVENTS}/trip`] ?? offline;
  routes[`GET ${EVENTS}/trip`] = offline;
  await heading("追加");
  expect(
    within(screen.getByRole("main")).getByRole("status"),
  ).toHaveTextContent("読み込み中…");
  await skipRetries();
  routes[`GET ${EVENTS}/trip`] = get;
  await user.click(await screen.findByRole("button", { name: "もう一度試す" }));

  expect(
    await screen.findByRole("button", { name: "紐づく予定: 温泉旅行" }),
  ).toBeInTheDocument();
  const title = await heading("追加");
  await waitFor(() => expect(title).toHaveFocus());
});

test("締切日の月の予定から選び、選ぶと押した行に戻る", async () => {
  const { user } = renderAt("/todos/new");
  await openForm();
  change(DUE, "2027-02-10");
  await user.click(button("紐づく予定: なし"));
  const picker = await findPicker();

  expect(pickerMonth(picker)).toBe("2027年2月");
  await within(picker).findByText("友人とランチ");
  // 繰り返しの予定は、月に1行だけ出す。
  expect(pickerRows(picker)).toEqual([
    "なし",
    "ヨガ2月2日(火) 19:30〜20:30・たろう・毎週",
    "友人とランチ2月3日(水) 12:00〜14:00・はなこ",
  ]);
  expect(within(picker).getByRole("button", { name: "なし" })).toHaveAttribute(
    "aria-current",
    "true",
  );

  await user.click(within(picker).getByRole("button", { name: /友人と/ }));
  const row = await screen.findByRole("button", {
    name: "紐づく予定: 友人とランチ",
  });
  await waitFor(() => expect(row).toHaveFocus());
  await pickerClosed();

  await user.click(row);
  expect(
    within(await findPicker()).getByRole("button", { name: /友人と/ }),
  ).toHaveAttribute("aria-current", "true");
  await user.click(within(await findPicker()).getByText("なし"));
  expect(
    await screen.findByRole("button", { name: "紐づく予定: なし" }),
  ).toBeInTheDocument();
});

test("締切日がなければ選んである予定の月、それもなければ今月から始める", async () => {
  const { user } = renderAt("/todos/new?event=lunch");
  await openForm();
  await user.click(await screen.findByRole("button", { name: "締切日を消す" }));
  await user.click(button("紐づく予定: 友人とランチ"));
  const picker = await findPicker();
  await waitFor(() => expect(pickerMonth(picker)).toBe("2027年2月"));

  await user.click(within(picker).getByText("なし"));
  await pickerClosed();
  await user.click(
    await screen.findByRole("button", { name: "紐づく予定: なし" }),
  );
  expect(pickerMonth(await findPicker())).toBe("2027年1月");
});

test("締切日のない繰り返しの予定では、次の回の月から始める", async () => {
  const { user } = renderAt("/todos/new?event=yoga");
  await openForm();
  await user.click(await screen.findByRole("button", { name: "締切日を消す" }));
  await user.click(button("紐づく予定: ヨガ"));
  const picker = await findPicker();

  await waitFor(() => expect(pickerMonth(picker)).toBe("2027年1月"));
});

test("前後の月に、表示できる範囲だけ移れる", async () => {
  const { user } = renderAt("/todos/new");
  await openForm();
  change(DUE, "2099-11-30");
  await user.click(button("紐づく予定: なし"));
  const picker = await findPicker();
  const next = within(picker).getByRole("button", { name: "次の月" });
  // 描き直す前に続けて押しても、1か月ずつ進む。
  act(() => {
    next.click();
    next.click();
  });

  expect(pickerMonth(picker)).toBe("2099年12月");
  expect(next).toHaveAttribute("aria-disabled", "true");
  const previous = within(picker).getByRole("button", { name: "前の月" });
  await user.click(previous);
  await user.click(previous);
  expect(pickerMonth(picker)).toBe("2099年10月");
});

test("選ぶ画面は、読み込み中、失敗、予定のない月をそれぞれ伝える", async () => {
  const { user, routes, events } = renderAt("/todos/new");
  events.clear();
  await openForm();
  const get = routes[`GET ${EVENTS}`] ?? offline;
  routes[`GET ${EVENTS}`] = offline;
  await user.click(button("紐づく予定: なし"));
  const picker = await findPicker();
  expect(within(picker).getByRole("status")).toHaveTextContent("読み込み中…");
  await skipRetries();
  await waitFor(() =>
    expect(within(picker).getByRole("status")).toHaveTextContent(
      "予定を読み込めませんでした",
    ),
  );

  routes[`GET ${EVENTS}`] = get;
  const finish = hold(routes, `GET ${EVENTS}`);
  await user.click(
    within(picker).getByRole("button", { name: "もう一度試す" }),
  );
  expect(within(picker).getByRole("status")).toHaveTextContent(
    "もう一度読み込んでいます",
  );
  await finish();
  await waitFor(() =>
    expect(within(picker).getByRole("status")).toHaveTextContent(
      "この月の予定はありません",
    ),
  );
  // 押したボタンが消えるので、月に移る。
  await waitFor(() =>
    expect(within(picker).getByRole("heading", { level: 3 })).toHaveFocus(),
  );
});

const pressBack = () => act(async () => window.history.back());
const openPicker = async (user: ReturnType<typeof renderAt>["user"]) => {
  await user.click(button(/^紐づく予定/));
  const picker = await findPicker();
  await within(picker).findByText("ヨガ");
  return picker;
};
/**
 * jsdomではどこを押しても同じ場所になるので、閉じた直後の操作がダブルタップとして
 * 扱われないように、間を空ける。
 */
const pickerClosed = async () => {
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  await act(() => vi.advanceTimersByTimeAsync(450));
};

test("選ぶ画面でブラウザの「戻る」を押すと、選ぶ画面だけが閉じて入力は残る", async () => {
  const { user } = renderAt("/todos");
  await user.click(await menuAdd());
  await openForm();
  await user.type(field("タイトル"), "本を返す");
  await openPicker(user);
  await pressBack();

  await pickerClosed();
  expect(field("タイトル")).toHaveValue("本を返す");
  await waitFor(() => expect(button("紐づく予定: なし")).toHaveFocus());

  // 「進む」でも、入力は残る。
  await act(async () => window.history.forward());
  await findPicker();
  expect(screen.getByLabelText("タイトル")).toHaveValue("本を返す");
  await user.keyboard("{Escape}");
  await pickerClosed();

  await user.click(button("キャンセル"));
  await heading("Todo");
});

test.each([
  ["予定を選んで", "友人とランチ"],
  ["Escapeで", undefined],
])("%s閉じた後も、保存すると元の画面に戻る", async (_, choice) => {
  const { user, sent } = renderAt("/todos?todoMember=m2");
  await user.click(await menuAdd());
  await openForm();
  await user.type(field("タイトル"), "本を返す");
  change(DUE, "2027-02-10");
  const picker = await openPicker(user);
  if (choice) await user.click(within(picker).getByText(choice));
  else await user.keyboard("{Escape}");
  await pickerClosed();
  expect(field("タイトル")).toHaveValue("本を返す");
  await user.click(save());

  await heading("Todo");
  expect(window.location.search).toContain("todoMember=m2");
  expect(sent("POST")).toMatchObject([{ eventId: choice ? "lunch" : null }]);
});

test.each(["/todos/new", "/todos/packing/edit"])(
  "%sを直接開いて予定を選んでも、キャンセルするとTodoの一覧に移る",
  async (path) => {
    const { user } = renderAt(path);
    await screen.findByLabelText("タイトル");
    const picker = await openPicker(user);
    await user.click(within(picker).getByText("ヨガ"));
    await screen.findByRole("button", { name: "紐づく予定: ヨガ" });
    await pickerClosed();
    await user.click(button("キャンセル"));

    await heading("Todo");
  },
);

const historyIndex = () => window.history.state.__TSR_index;

test.each(
  (
    [
      ["追加", "/todos/new", `POST ${TODOS}`, ["保存"]],
      ["編集", "/todos/packing/edit", `PUT ${TODOS}/packing`, ["保存"]],
      [
        "削除",
        "/todos/packing/edit",
        `DELETE ${TODOS}/packing`,
        ["Todoを削除", "削除する"],
      ],
    ] as const
  ).flatMap(
    ([name, path, key, presses]) =>
      [
        [`一覧から開いた${name}`, "/todos", path, key, presses],
        [`直接開いた${name}`, path, path, key, presses],
      ] as const,
  ),
)(
  "%sの答えを待つ間に「進む」で選ぶ画面を開いても、一覧に戻る",
  async (_, start, path, key, presses) => {
    const { user, routes } = renderAt(start);
    if (start === "/todos") {
      await heading("Todo");
      await link(/荷造りをする/);
    } else await screen.findByLabelText("タイトル");
    const index = historyIndex();
    if (start === "/todos") {
      await user.click(
        path === "/todos/new" ? await menuAdd() : await link(/荷造りをする/),
      );
    }
    await user.type(await screen.findByLabelText("タイトル"), "2");
    await openPicker(user);
    await pressBack();
    await pickerClosed();

    const finish = hold(routes, key);
    for (const name of presses) await user.click(button(name));
    await act(async () => window.history.forward());
    await findPicker();
    await finish();

    await heading("Todo");
    await pickerClosed();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(historyIndex()).toBe(index);
  },
);

test("選んである予定は、その月を見ていなくてもわかる", async () => {
  const { user } = renderAt("/todos/packing/edit");
  await screen.findByLabelText("タイトル");
  change(DUE, "2027-05-10");
  const picker = await openPicker(user);

  expect(within(picker).getByText("選択中: 温泉旅行")).toBeInTheDocument();
});

test("追加の画面を直接開いてやめたら、日付と予定を次のTodoに引き継がない", async () => {
  const { user } = renderAt("/todos/new?event=trip&day=2027-01-24");
  await openForm();
  await user.click(button("キャンセル"));
  await heading("Todo");
  expect(window.location.search).toBe("");

  await user.click(await menuAdd());
  await openForm();
  expect(field(DUE)).toHaveValue("");
  expect(button("紐づく予定: なし")).toBeInTheDocument();
});

test.each(["/todos", "/events/new"])(
  "%sのURLに残った予定は、次の追加に引き継がない",
  async (path) => {
    const { user } = renderAt(`${path}?event=trip`);
    if (path === "/events/new") {
      await heading("追加");
      await user.click(button("キャンセル"));
      await findHome();
    } else {
      await heading("Todo");
    }
    await user.click(await menuAdd());
    await heading("追加");
    await user.click(radio("Todo"));
    await openForm();
    expect(button("紐づく予定: なし")).toBeInTheDocument();
    expect(field(DUE)).toHaveValue("");
  },
);

test("削除された予定から追加を開いたら、紐づかないことを伝える", async () => {
  const { user, deleteEvent } = renderAt("/todos/new?event=trip");
  deleteEvent("trip");
  await openForm();

  expect(button("紐づく予定: なし")).toHaveAccessibleDescription(
    "紐づく予定が見つかりません。選び直してください",
  );
  const picker = await openPicker(user);
  await user.click(within(picker).getByText("ヨガ"));
  const row = await screen.findByRole("button", { name: "紐づく予定: ヨガ" });
  expect(row).not.toHaveAccessibleDescription();
});

test("繰り返しの予定から追加すると、次の回の開始日が締切日になる", async () => {
  renderAt("/todos/new?event=yoga");
  await openForm();

  expect(field(DUE)).toHaveValue("2027-01-19");
});

test("保存している間は入力できず、フォーカスは残り、失敗したら続きを入れられる", async () => {
  const { user, routes } = renderAt("/todos/new?event=trip");
  await openForm();
  await user.type(field("タイトル"), "本");
  routes[`POST ${TODOS}`] = () => apiError("internal_error", 500);
  const finish = hold(routes, `POST ${TODOS}`);
  // フォーカスを動かさずに保存する。
  act(() => save().click());
  await waitFor(() => expect(save()).toHaveAttribute("aria-disabled", "true"));

  await user.keyboard("を返す");
  expect(field("タイトル")).toHaveValue("本");
  expect(field("タイトル")).toHaveFocus();
  for (const name of ["タイトル", DUE, "メモ"]) {
    expect(field(name)).toHaveAttribute("readonly");
  }
  await user.click(radio("はなこ"));
  expect(radio("全員")).toBeChecked();
  await user.click(button("締切日を消す"));
  expect(field(DUE)).toHaveValue("2027-01-22");
  await user.click(button("紐づく予定: 温泉旅行"));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

  await finish();
  await screen.findByRole("alert");
  await user.type(field("タイトル"), "を返す");
  expect(field("タイトル")).toHaveValue("本を返す");
});

test("選んだ予定を相手が消していたら、そのそばに理由を出し、選び直せる", async () => {
  const { user, deleteEvent, todos } = renderAt("/todos/packing/edit");
  await user.type(await screen.findByLabelText("タイトル"), "（大）");
  deleteEvent("trip");
  await user.click(save());

  const row = button("紐づく予定: 温泉旅行");
  await waitFor(() =>
    expect(row).toHaveAccessibleDescription(
      "紐づく予定が見つかりません。選び直してください",
    ),
  );
  expect(row).toHaveFocus();
  expect(field("タイトル")).toHaveValue("荷造りをする（大）");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();

  await user.click(row);
  const picker = await findPicker();
  await waitFor(() => expect(pickerRows(picker)).toHaveLength(2));
  await user.click(within(picker).getByText("なし"));
  const cleared = await screen.findByRole("button", {
    name: "紐づく予定: なし",
  });
  expect(cleared).not.toHaveAccessibleDescription();
  await pickerClosed();
  await user.click(save());
  await heading("Todo");
  expect(todos.get("packing")).toMatchObject({
    title: "荷造りをする（大）",
    eventId: null,
  });
});

test("一覧の行から編集し、同じ一覧に戻る。編集中の完了は消えない", async () => {
  const { user, todos, sent } = renderAt("/todos");
  await screen.findByText("家賃");
  await user.click(radio("全体"));
  await user.click(await link(/荷造りをする/));
  const title = await screen.findByLabelText("タイトル");

  expect(await heading("Todoを編集")).toHaveFocus();
  expect(title).toHaveValue("荷造りをする");
  expect(field(DUE)).toHaveValue("2027-01-21");
  expect(field("メモ")).toHaveValue("着替え");
  expect(radio("全員")).toBeChecked();
  expect(screen.queryByRole("radio", { name: "予定" })).not.toBeInTheDocument();
  await user.type(title, "2");
  // 相手が完了にする。versionは増えない。
  const completedAt = "2027-01-14T01:00:00.000Z";
  todos.set("packing", { ...packing, completedAt });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
    window.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(1000);
  });
  expect(title).toHaveValue("荷造りをする2");
  await user.click(save());

  await heading("Todo");
  expect(sent("PUT")).toMatchObject([{ title: "荷造りをする2", version: 1 }]);
  expect(todos.get("packing")).toMatchObject({ completedAt, version: 2 });
  expect(screen.queryByText(/荷造りをする/)).not.toBeInTheDocument();
  await user.click(radio("完了済み"));
  expect(await screen.findByText("荷造りをする2")).toBeInTheDocument();

  // 完了済みの一覧から開いて戻ると、完了済みのまま。
  await user.click(await link(/荷造りをする2/));
  await screen.findByLabelText("タイトル");
  await user.click(button("キャンセル"));
  await heading("Todo");
  expect(radio("完了済み")).toBeChecked();
});

test("ほかの人が先に変更していたら、上書きせずに最新を読み込める", async () => {
  const { user, todos } = renderAt("/todos/packing/edit");
  await user.type(await screen.findByLabelText("タイトル"), "2");
  const theirs = { ...packing, title: "荷物を送る", version: 2 };
  todos.set("packing", theirs);
  await user.click(save());
  await screen.findByRole("alertdialog", {
    name: "この記録は、先に変更されています",
  });
  await user.click(button("編集に戻る"));
  await waitFor(() => expect(save()).toHaveFocus());
  expect(field("タイトル")).toHaveValue("荷造りをする2");
  await user.click(save());
  await screen.findByRole("alertdialog");
  expect(todos.get("packing")).toEqual(theirs);
  await user.click(button("最新を読み込む"));

  await waitFor(() => expect(field("タイトル")).toHaveValue("荷物を送る"));
});

test("確かめてから削除し、一覧に戻る", async () => {
  const { user, sent } = renderAt("/todos");
  await user.click(await link(/荷造りをする/));
  await user.click(await screen.findByRole("button", { name: "Todoを削除" }));
  const name = "「荷造りをする」を削除しますか？";
  await screen.findByRole("alertdialog", { name });
  await user.click(button("キャンセル"));
  await waitFor(() => expect(button("Todoを削除")).toHaveFocus());
  await user.click(button("Todoを削除"));
  const confirm = button("削除する");
  act(() => {
    confirm.click();
    confirm.click();
  });

  await heading("Todo");
  expect(screen.queryByText("荷造りをする")).not.toBeInTheDocument();
  expect(sent("DELETE")).toHaveLength(1);
});

test.each([
  ["開いたとき", []],
  ["保存するとき", ["保存"]],
  ["削除するとき", ["Todoを削除", "削除する"]],
])("相手が消したTodoは、%sにそう伝え、一覧に戻れる", async (_, presses) => {
  const { user, todos } = renderAt("/todos");
  const row = await link(/荷造りをする/);
  if (presses.length === 0) todos.delete("packing");
  await user.click(row);
  await heading("Todoを編集");
  if (presses.length > 0) {
    await user.type(await screen.findByLabelText("タイトル"), "2");
    todos.delete("packing");
  }
  for (const name of presses) await user.click(button(name));

  await screen.findByText("このTodoは削除されています");
  const title = await heading("Todoを編集");
  await waitFor(() => expect(title).toHaveFocus());
  await user.click(await link("Todoの一覧へ戻る"));
  await heading("Todo");
  await waitFor(() =>
    expect(screen.queryByText(/荷造りをする/)).not.toBeInTheDocument(),
  );
});

test("Todoを読み込めなければ、試し直せる", async () => {
  const { user, routes } = renderAt("/todos/packing/edit");
  const get = routes[`GET ${TODOS}/packing`] ?? offline;
  routes[`GET ${TODOS}/packing`] = offline;
  await heading("Todoを編集");
  await skipRetries();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Todoを読み込めませんでした",
  );
  routes[`GET ${TODOS}/packing`] = get;
  await user.click(button("もう一度試す"));
  expect(await screen.findByLabelText("タイトル")).toHaveValue("荷造りをする");
});

test("予定の画面で完了にでき、完了したものは薄くして後ろに出す", async () => {
  const { user, todos } = renderAt("/events/trip");
  await screen.findByText("荷造りをする");
  expect(linkedTodos()).toEqual([
    "荷造りをする1月21日(木)・全員",
    "宿を予約する1月10日(日)・たろう",
  ]);
  expect(screen.getByText("宿を予約する")).toHaveClass("text-ink/70");
  expect(screen.getByText("荷造りをする")).not.toHaveClass("text-ink/70");

  await user.click(checkbox("宿を予約する"));
  expect(checkbox("宿を予約する")).not.toBeChecked();
  expect(linkedTodos()[0]).toContain("宿を予約する");
  // 並びが変わっても、押したチェック欄に残る。
  expect(checkbox("宿を予約する")).toHaveFocus();
  await waitFor(() => expect(todos.get("booking")?.completedAt).toBeNull());

  await user.click(checkbox("宿を予約する"));
  expect(linkedTodos()[1]).toContain("宿を予約する");
  expect(checkbox("宿を予約する")).toHaveFocus();

  await user.click(await link(/荷造りをする/));
  await heading("Todoを編集");
  await screen.findByLabelText("タイトル");
  await user.click(button("キャンセル"));
  await heading("予定");
});

test("予定の画面では、答えを待たずにチェックが変わる", async () => {
  const { user, routes } = renderAt("/events/trip");
  await screen.findByText("荷造りをする");
  const finish = hold(routes, `PUT ${TODOS}/packing/completion`);
  await user.click(checkbox("荷造りをする"));

  expect(checkbox("荷造りをする")).toBeChecked();
  await finish();
  expect(checkbox("荷造りをする")).toBeChecked();
});

test("予定の画面で完了にできなければ、元に戻して伝える", async () => {
  const { user, routes } = renderAt("/events/trip");
  await screen.findByText("荷造りをする");
  routes[`PUT ${TODOS}/packing/completion`] = offline;
  await user.click(checkbox("荷造りをする"));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "「荷造りをする」を完了にできませんでした",
  );
  expect(checkbox("荷造りをする")).not.toBeChecked();
});

const second = sampleTodo({
  ...packing,
  id: "tickets",
  title: "切符を買う",
  dueDate: "2027-01-22",
});

test("予定の画面でも、ダブルタップの2回目では次のTodoを押さない", async () => {
  const { user, todos } = renderAt("/events/trip", {
    todos: [packing, second],
  });
  await screen.findByText("荷造りをする");
  const tap = (title: string) =>
    user.pointer([
      {
        keys: "[MouseLeft]",
        target: checkbox(title),
        coords: { clientX: 30, clientY: 200 },
      },
    ]);
  await tap("荷造りをする");
  await tap("切符を買う");

  expect(checkbox("切符を買う")).not.toBeChecked();
  await waitFor(() => expect(todos.get("packing")?.completedAt).toBeTruthy());
  expect(todos.get("tickets")?.completedAt).toBeNull();
});

test("予定の画面で押したTodoが削除されていたら、近い行に移る", async () => {
  const { user, todos } = renderAt("/events/trip", {
    todos: [packing, second],
  });
  await screen.findByText("荷造りをする");
  todos.delete("packing");
  await user.click(checkbox("荷造りをする"));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "「荷造りをする」は削除されています",
  );
  await waitFor(() => expect(checkbox("切符を買う")).toHaveFocus());
});

test("予定の画面で、読み直してフォーカスのある題名の行が消えても、見出しに移る", async () => {
  const { todos } = renderAt("/events/trip");
  (await link(/荷造りをする/)).focus();
  todos.delete("packing");
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
    window.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(1000);
  });
  await waitFor(() =>
    expect(screen.queryByText("荷造りをする")).not.toBeInTheDocument(),
  );

  expect(await heading("予定")).toHaveFocus();
});

test("予定の画面で、読み直して失敗の知らせが消えても、フォーカスを失わない", async () => {
  const { user, routes, todos } = renderAt("/events/trip");
  await screen.findByText("荷造りをする");
  routes[`PUT ${TODOS}/packing/completion`] = offline;
  await user.click(checkbox("荷造りをする"));
  await screen.findByRole("alert");
  button("知らせを閉じる").focus();

  // 答えを受け取れなかっただけで、済んでいた。
  todos.set("packing", {
    ...packing,
    completedAt: "2027-01-14T02:00:00.000Z",
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
    window.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(1000);
  });
  await waitFor(() =>
    expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
  );

  expect(await heading("予定")).toHaveFocus();
});

test("紐づくTodoを読み込めなくても予定は出て、Todoだけを試し直せる", async () => {
  const { user, routes } = renderAt("/events/trip");
  const get = routes[`GET ${EVENTS}/trip/todos`] ?? offline;
  routes[`GET ${EVENTS}/trip/todos`] = offline;
  await screen.findByRole("heading", { level: 2, name: "温泉旅行" });
  await skipRetries();
  const section = screen.getByRole("region", { name: "紐づくTodo" });
  await within(section).findByText("Todoを読み込めませんでした");

  await user.click(button("予定を削除"));
  expect(await screen.findByRole("alertdialog")).toHaveAccessibleDescription(
    "紐づくTodoは残り、紐づけだけが外れます。",
  );
  await user.click(button("キャンセル"));

  routes[`GET ${EVENTS}/trip/todos`] = get;
  await user.click(button("もう一度試す"));
  await screen.findByText("荷造りをする");
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { level: 3, name: "紐づくTodo" }),
    ).toHaveFocus(),
  );
});

test("予定の削除では、紐づくTodoが残ることを伝え、消すと紐づけが外れる", async () => {
  const { user } = renderAt("/todos");
  await user.click(await link(/荷造りをする/));
  await screen.findByRole("button", { name: "紐づく予定: 温泉旅行" });
  await user.click(button("キャンセル"));
  await heading("Todo");
  await user.click(await link("カレンダー"));
  await findHome();
  await user.click(
    document
      .querySelector('time[datetime="2027-01-22"]')
      ?.closest("button") as HTMLElement,
  );
  await user.click(await link(/温泉旅行/));
  await screen.findByText("荷造りをする");
  await user.click(button("予定を削除"));
  expect(await screen.findByRole("alertdialog")).toHaveAccessibleDescription(
    "紐づくTodo2件は残り、紐づけだけが外れます。",
  );
  await user.click(button("削除する"));
  // 1日の詳細に戻ってから閉じる。
  await screen.findByRole("dialog");
  await user.keyboard("{Escape}");
  await findHome();
  await user.click(await link("Todo"));
  await user.click(await link(/荷造りをする/));

  expect(
    await screen.findByRole("button", { name: "紐づく予定: なし" }),
  ).toBeInTheDocument();
});

test.each([
  ["yoga", "繰り返しの予定は、すべての回が消えます。"],
  ["lunch", ""],
])(
  "紐づくTodoのない予定%sの削除では、Todoのことを書かない",
  async (id, text) => {
    const { user } = renderAt(`/events/${id}`);
    await screen.findByText("Todoはありません");
    await user.click(button("予定を削除"));

    expect(await screen.findByRole("alertdialog")).toHaveAccessibleDescription(
      text,
    );
  },
);

test.each([
  ["追加", `POST ${TODOS}`, ["保存"], ["荷造りをする", "家賃", "2"]],
  ["編集", `PUT ${TODOS}/packing`, ["保存"], ["荷造りをする2", "家賃"]],
  ["削除", `DELETE ${TODOS}/packing`, ["Todoを削除", "削除する"], ["家賃"]],
])(
  "%sに失敗と伝わっても、済んでいることがあるので、一覧を読み直す",
  async (name, key, presses, titles) => {
    const { user, routes } = renderAt("/todos");
    const row = await link(/荷造りをする/);
    await user.click(name === "追加" ? await menuAdd() : row);
    await user.type(await screen.findByLabelText("タイトル"), "2");
    const save = routes[key] ?? offline;
    routes[key] = async (body, url) => {
      await save(body, url);
      throw new TypeError("Failed to fetch");
    };
    const finish = hold(routes, key);
    for (const press of presses) await user.click(button(press));
    // 答えを待たずに戻り、済む前の一覧を読み終えておく。
    await pressBack();
    await link(/荷造りをする/);
    await act(() => vi.advanceTimersByTimeAsync(1000));
    const shown = () =>
      screen
        .getAllByRole("listitem")
        .flatMap((item) => item.querySelector("a p")?.textContent ?? [])
        .sort();
    expect(shown()).toEqual(["家賃", "荷造りをする"]);

    await finish();

    await waitFor(() => expect(shown()).toEqual([...titles].sort()));
  },
);

test("予定の削除に失敗と伝わっても、済んでいることがあるので、Todoを読み直す", async () => {
  const { user, routes, deleteEvent } = renderAt("/events/trip");
  await screen.findByText("荷造りをする");
  routes[`DELETE ${EVENTS}/trip`] = () => {
    deleteEvent("trip");
    throw new TypeError("Failed to fetch");
  };
  await user.click(button("予定を削除"));
  await user.click(button("削除する"));
  await screen.findByText("削除できませんでした。もう一度お試しください");

  await waitFor(() =>
    expect(screen.queryByText("荷造りをする")).not.toBeInTheDocument(),
  );
});

test("予定の名前を変えると、Todoを読み直す", async () => {
  const { user, fetch } = renderAt("/events/trip");
  await screen.findByText("荷造りをする");
  await user.click(await link("編集"));
  await user.type(await screen.findByLabelText("予定名"), "2");
  await user.click(save());
  await heading("予定");
  await waitFor(() =>
    expect(
      fetch.mock.calls.filter(([path]) => path === `${EVENTS}/trip/todos`)
        .length,
    ).toBeGreaterThan(1),
  );
  await user.click(await link(/荷造りをする/));

  expect(
    await screen.findByRole("button", { name: "紐づく予定: 温泉旅行2" }),
  ).toBeInTheDocument();
});

test("予定の保存を待たずに戻っても、済んだらTodoを読み直す", async () => {
  const { user, routes, fetch } = renderAt("/events/trip");
  await screen.findByText("荷造りをする");
  await user.click(await link("編集"));
  await user.type(await screen.findByLabelText("予定名"), "2");
  const finish = hold(routes, `PUT ${EVENTS}/trip`);
  const reads = () =>
    fetch.mock.calls.filter(([path]) => path === `${EVENTS}/trip/todos`).length;
  await user.click(save());
  await pressBack();
  await heading("予定");
  await screen.findByText("荷造りをする");
  await act(() => vi.advanceTimersByTimeAsync(1000));
  const before = reads();

  await finish();

  await waitFor(() => expect(reads()).toBeGreaterThan(before));
});

test.each(["/todos/new", "/todos/packing/edit"])(
  "所属がなければ、%sは最初の画面に移る",
  async (path) => {
    window.history.pushState(null, "", path);
    stubSession("user1@example.com");
    render(<App />);

    expect(await heading("はじめの設定")).toBeVisible();
  },
);
