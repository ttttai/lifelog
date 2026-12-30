import type { Event, EventDraft } from "@lifelog/contract";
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
  stubSession,
} from "../test-api";
import { findHome } from "../test-home";
import { App } from "./app";

vi.mock("../features/calendar/observe-lanes", () => ({
  observeLanes: (onChange: (lanes: number) => void) => () => onChange(3),
}));

const EVENTS = "/api/groups/g1/events";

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
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

const trip = sampleEvent({
  id: "trip",
  title: "温泉旅行",
  startDate: "2027-01-22",
  endDate: "2027-01-23",
  location: "箱根",
  note: "15時にチェックイン\n夕食は18時",
});
const yoga = sampleEvent({
  id: "yoga",
  title: "ヨガ",
  memberId: "m2",
  startDate: "2026-06-02",
  startTime: "19:30",
  endTime: "20:30",
  recurrence: "weekly",
  recurrenceUntil: "2027-03-31",
});

// 保存した内容を覚えて返す、小さなサーバー。
function renderAt(path: string, initial: Event[] = [trip, yoga]) {
  window.history.pushState(null, "", path);
  const api = stubSession("user1@example.com", sampleGroup);
  const events = new Map(initial.map((event) => [event.id, event]));
  api.routes[`GET ${EVENTS}`] = () => json({ events: [...events.values()] });
  api.routes[`POST ${EVENTS}`] = (body) => {
    const event = sampleEvent({ ...(body as EventDraft), id: "new" });
    events.set(event.id, event);
    api.routes[`GET ${EVENTS}/new`] = () => json(event);
    return json(event, 201);
  };
  for (const { id } of initial) {
    const current = () => events.get(id);
    api.routes[`GET ${EVENTS}/${id}/todos`] = () => json({ todos: [] });
    api.routes[`GET ${EVENTS}/${id}`] = () =>
      current() ? json(current()) : apiError("not_found", 404);
    api.routes[`PUT ${EVENTS}/${id}`] = (body) => {
      const input = body as Event;
      const version = current()?.version;
      if (version === undefined) return apiError("not_found", 404);
      if (version !== input.version) return apiError("version_conflict", 409);
      const event = sampleEvent({ ...input, id, version: version + 1 });
      events.set(id, event);
      return json(event);
    };
    api.routes[`DELETE ${EVENTS}/${id}`] = () =>
      events.delete(id)
        ? new Response(null, { status: 204 })
        : apiError("not_found", 404);
  }
  render(<App />);
  return {
    ...api,
    events,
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
const button = (name: string) => screen.getByRole("button", { name });
const save = () => button("保存");
const link = (name: string | RegExp) => screen.findByRole("link", { name });
// メニューには、幅ごとに片方だけを見せる2つがある。
const addLink = async () =>
  (await screen.findAllByRole("link", { name: "追加" }))[0] as HTMLElement;
const change = (name: string, value: string) =>
  fireEvent.change(field(name), { target: { value } });
const findSheet = (name: string) => screen.findByRole("dialog", { name });
const sheet = () => screen.queryByRole("dialog");
const bars = () =>
  screen.queryAllByTestId("calendar-bar").map((bar) => bar.textContent);
const dayButton = (date: string) => {
  const found = document
    .querySelector(`time[datetime="${date}"]`)
    ?.closest("button");
  if (!found) throw new Error(`マスがありません: ${date}`);
  return found;
};
const skipRetries = () => act(() => vi.advanceTimersByTimeAsync(10_000));

test("メニューの「追加」では、今日の次の正時から1時間、カレンダーで選んでいる人の予定になる", async () => {
  const { user } = renderAt("/?month=2027-03&member=m2");
  await findHome();

  await user.click(await addLink());

  await heading("追加");
  expect(field("予定名")).toHaveValue("");
  expect(field("終日")).not.toBeChecked();
  expect(field("開始日")).toHaveValue("2027-01-14");
  expect(field("開始時刻")).toHaveValue("12:00");
  expect(field("終了日")).toHaveValue("2027-01-14");
  expect(field("終了時刻")).toHaveValue("13:00");
  expect(
    within(screen.getByRole("group", { name: "誰の予定" }))
      .getAllByRole("radio")
      .map((radio) => [
        radio.closest("label")?.textContent,
        (radio as HTMLInputElement).checked,
      ]),
  ).toEqual([
    ["たろう", false],
    ["はなこ", true],
    ["全員", false],
  ]);
  expect(field("繰り返し")).toHaveDisplayValue("なし");
  expect(screen.queryByLabelText("繰り返しの終了日")).not.toBeInTheDocument();
});

test("端末が別の時間帯でも、日付と時刻は日本時間から決める", async () => {
  vi.stubEnv("TZ", "America/New_York");
  // 日本時間では15日の8時。
  vi.setSystemTime(new Date("2027-01-14T23:00:00Z"));
  expect(new Date().getHours()).toBe(18);
  renderAt("/events/new");
  await heading("追加");

  expect(field("開始日")).toHaveValue("2027-01-15");
  expect(field("開始時刻")).toHaveValue("09:00");
  expect(field("終了時刻")).toHaveValue("10:00");
});

test("23時台は終日にし、「全体」なら全員の予定にする", async () => {
  vi.setSystemTime(new Date("2027-01-14T14:00:00Z"));
  renderAt("/events/new?day=2027-01-22");
  await heading("追加");

  expect(field("終日")).toBeChecked();
  expect(field("開始日")).toHaveValue("2027-01-22");
  expect(screen.queryByLabelText("開始時刻")).not.toBeInTheDocument();
  expect(screen.getByRole("radio", { name: "全員" })).toBeChecked();
});

test("詳細を開いた日に追加し、保存すると同じ詳細に戻って予定が出る", async () => {
  const { user, sent } = renderAt("/?month=2027-01&member=m1");
  await findHome();
  await user.click(dayButton("2027-01-24"));
  await findSheet("1月24日(日)");
  const length = window.history.length;
  // メニューの「追加」も、開いている日になる。
  for (const add of screen.getAllByRole("link", {
    name: "追加",
    hidden: true,
  })) {
    expect(add).toHaveAttribute(
      "href",
      "/events/new?day=2027-01-24&month=2027-01&member=m1",
    );
  }

  await user.click(await link("＋ この日に追加"));
  await heading("追加");
  await user.type(field("予定名"), " 友人とランチ ");
  await user.type(field("場所"), "駅前");
  await user.click(save());

  const dialog = await findSheet("1月24日(日)");
  expect(within(dialog).getByText("友人とランチ")).toBeInTheDocument();
  expect(within(dialog).getByText("12:00〜13:00・たろう")).toBeInTheDocument();
  expect(sent("POST")).toEqual([
    {
      id: expect.any(String),
      title: "友人とランチ",
      memberId: "m1",
      categoryId: null,
      startDate: "2027-01-24",
      endDate: "2027-01-24",
      startTime: "12:00",
      endTime: "13:00",
      location: "駅前",
      note: null,
      recurrence: "none",
      recurrenceUntil: null,
    },
  ]);
  expect(window.location.search).toBe(
    "?month=2027-01&member=m1&day=2027-01-24",
  );
  // 追加の画面の分だけ進んで戻った。閉じると、押す前のカレンダーに戻る。
  expect(window.history.length).toBe(length + 1);
  await user.keyboard("{Escape}");
  await waitFor(() => expect(sheet()).not.toBeInTheDocument());
  expect(window.location.search).toBe("?month=2027-01&member=m1");
  await waitFor(() => expect(dayButton("2027-01-24")).toHaveFocus());
});

test("URLを直接開いて保存すると、その予定の月のカレンダーに置き換わる", async () => {
  const { user } = renderAt("/events/new");
  await heading("追加");
  const length = window.history.length;
  change("開始日", "2027-03-31");
  await user.type(field("予定名"), "月またぎ");
  change("終了日", "2027-04-02");
  await user.click(save());

  expect(await findHome()).toHaveTextContent("2027年3月");
  expect(window.location.search).toBe("?month=2027-03");
  expect(window.history.length).toBe(length);
  await waitFor(() => expect(bars()).toContain("月またぎ"));
});

test("キャンセルすると、何も送らずに戻る", async () => {
  const { user, sent } = renderAt("/?month=2027-02");
  await findHome();
  await user.click(await addLink());
  await heading("追加");

  await user.click(button("キャンセル"));

  expect(await findHome()).toHaveTextContent("2027年2月");
  expect(sent("POST")).toEqual([]);
});

test("URLを直接開いてキャンセルすると、カレンダーに移る", async () => {
  const { user } = renderAt("/events/new?month=2027-02");
  await heading("追加");
  await user.click(button("キャンセル"));

  expect(await findHome()).toHaveTextContent("2027年2月");
});

test("続けて2回キャンセルしても、1つ前の画面までしか戻らない", async () => {
  const { user } = renderAt("/?month=2027-01");
  await findHome();
  await user.click(dayButton("2027-01-24"));
  await user.click(await link("＋ この日に追加"));
  await heading("追加");

  const back = vi.spyOn(window.history, "back");
  const go = vi.spyOn(window.history, "go");
  const cancel = button("キャンセル");
  act(() => {
    cancel.click();
    cancel.click();
  });

  await findSheet("1月24日(日)");
  expect(back.mock.calls.length + go.mock.calls.length).toBe(1);
  expect(window.location.search).toBe("?month=2027-01&day=2027-01-24");
});

test("保存した予定は、カレンダーを読み直す前から出る", async () => {
  const { user, routes } = renderAt("/?month=2027-01");
  await waitFor(() => expect(bars()).toContain("温泉旅行"));
  await user.click(await addLink());
  await user.type(await screen.findByLabelText("予定名"), "ランチ");
  routes[`GET ${EVENTS}`] = () => new Promise(() => {});
  await user.click(save());

  await findHome();
  expect(bars()).toContain("ランチ");
});

test("保存する前に始まった読み込みが後から終わっても、保存した予定は消えない", async () => {
  const { user, routes, events } = renderAt("/?month=2027-01");
  const latest = routes[`GET ${EVENTS}`] ?? offline;
  const finish: (() => void)[] = [];
  routes[`GET ${EVENTS}`] = () =>
    new Promise((resolve) => {
      finish.push(() => resolve(json({ events: [trip] })));
    });
  await findHome();
  await user.click(await addLink());
  await user.type(await screen.findByLabelText("予定名"), "ランチ");
  routes[`GET ${EVENTS}`] = latest;
  await user.click(save());
  await findHome();
  expect(events.has("new")).toBe(true);
  expect(finish.length).toBeGreaterThan(0);

  await act(async () => {
    for (const each of finish) each();
  });

  await waitFor(() => expect(bars()).toContain("ランチ"));
});

test("終日を切り替えても、入れた時刻は残る", async () => {
  const { user } = renderAt("/events/new");
  await heading("追加");
  change("開始時刻", "15:30");
  expect(field("終了時刻")).toHaveValue("16:30");

  await user.click(field("終日"));
  expect(screen.queryByLabelText("終了時刻")).not.toBeInTheDocument();
  await user.click(field("終日"));

  expect(field("開始時刻")).toHaveValue("15:30");
  expect(field("終了時刻")).toHaveValue("16:30");
});

test("正しくない項目の近くに理由を出し、最初の項目に移る", async () => {
  const { user, sent } = renderAt("/events/new");
  await heading("追加");
  change("開始日", "");
  change("終了時刻", "");
  change("メモ", "あ".repeat(2001));

  await user.click(save());

  expect(field("予定名")).toHaveFocus();
  expect(field("予定名")).toHaveAccessibleDescription(
    "予定名を入力してください",
  );
  expect(field("開始日")).toBeInvalid();
  expect(field("開始日")).toHaveAccessibleDescription(
    "開始日を正しく入力してください",
  );
  expect(field("終了時刻")).toHaveAccessibleDescription(
    "終了時刻を正しく入力してください",
  );
  expect(field("メモ")).toHaveAccessibleDescription(
    "メモは2000文字以内で入力してください",
  );
  expect(field("終了日")).toBeValid();
  expect(save()).toBeEnabled();
  expect(sent("POST")).toEqual([]);

  // 直した項目の理由だけが消える。
  await user.type(field("予定名"), "a");
  expect(field("予定名")).toBeValid();
  expect(field("メモ")).toBeInvalid();
});

test("繰り返しを選ぶと終了日が出て、開始日より前なら理由を出す", async () => {
  const { user, sent } = renderAt("/events/new");
  await heading("追加");
  await user.type(field("予定名"), "家賃");
  await user.selectOptions(field("繰り返し"), "毎月");
  change("繰り返しの終了日", "2027-01-13");
  await user.click(save());

  expect(field("繰り返しの終了日")).toHaveFocus();
  expect(field("繰り返しの終了日")).toHaveAccessibleDescription(
    "繰り返しの終了日は開始日以降にしてください",
  );

  change("繰り返しの終了日", "2027-12-31");
  await user.click(save());
  await findHome();
  expect(sent("POST")).toMatchObject([
    { recurrence: "monthly", recurrenceUntil: "2027-12-31" },
  ]);
});

test("サーバーが返した理由も、項目の近くに出す", async () => {
  const { user, routes } = renderAt("/events/new");
  routes[`POST ${EVENTS}`] = () =>
    json(
      {
        error: {
          code: "validation_failed",
          fields: [
            {
              path: "memberId",
              message: "グループのメンバーを選んでください",
            },
          ],
        },
      },
      400,
    );
  await heading("追加");
  await user.type(field("予定名"), "a");
  await user.click(save());

  const owner = screen.getByRole("group", { name: "誰の予定" });
  await waitFor(() =>
    expect(owner).toHaveAccessibleDescription(
      "グループのメンバーを選んでください",
    ),
  );
  expect(within(owner).getByRole("radio", { name: "全員" })).toHaveFocus();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("保存に失敗しても入力は残り、もう一度試せる", async () => {
  const { user, routes, sent } = renderAt("/events/new");
  await heading("追加");
  const create = routes[`POST ${EVENTS}`] ?? offline;
  routes[`POST ${EVENTS}`] = offline;
  await user.type(field("予定名"), "ランチ");
  await user.click(save());

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "保存できませんでした。もう一度お試しください",
  );
  expect(field("予定名")).toHaveValue("ランチ");

  routes[`POST ${EVENTS}`] = create;
  await user.click(save());
  await findHome();
  expect(sent("POST")).toHaveLength(2);
});

test("保存している間は入力できず、失敗したら続きを入れられる", async () => {
  const { user, routes } = renderAt("/events/new?day=2027-01-24");
  await heading("追加");
  await user.type(field("予定名"), "歯医者");
  let fail = () => {};
  routes[`POST ${EVENTS}`] = () =>
    new Promise((resolve) => {
      fail = () => resolve(apiError("internal_error", 500));
    });
  await user.click(save());
  await waitFor(() => expect(save()).toHaveAttribute("aria-disabled", "true"));

  await user.type(field("予定名"), "へ");
  expect(field("予定名")).toHaveValue("歯医者");
  for (const name of ["予定名", "開始日", "終了日", "場所", "メモ"]) {
    expect(field(name)).toHaveAttribute("readonly");
  }
  const allDay = field("終日");
  const wasChecked = allDay.getAttribute("aria-checked");
  await user.click(allDay);
  expect(allDay).toHaveAttribute("aria-checked", wasChecked);
  await user.selectOptions(field("繰り返し"), "毎週");
  expect(field("繰り返し")).toHaveDisplayValue("なし");

  await act(async () => fail());
  await screen.findByRole("alert");
  await user.type(field("予定名"), "へ");
  expect(field("予定名")).toHaveValue("歯医者へ");
});

test("保存している間に続けて押しても、1回しか送らない", async () => {
  const { user, routes, sent } = renderAt("/events/new");
  await heading("追加");
  let finish = () => {};
  const create = routes[`POST ${EVENTS}`] ?? offline;
  routes[`POST ${EVENTS}`] = (body, url) =>
    new Promise((resolve) => {
      finish = () => resolve(create(body, url));
    });
  await user.type(field("予定名"), "ランチ");

  // 1回目を画面に反映する前に、2回目が届く。
  act(() => {
    save().click();
    save().click();
  });
  await user.type(field("予定名"), "{Enter}");

  expect(save()).toHaveAttribute("aria-disabled", "true");
  expect(sent("POST")).toHaveLength(1);
  await act(async () => finish());
  await findHome();
  expect(sent("POST")).toHaveLength(1);
});

test("追加の画面でメニューの「追加」を押しても、入力も履歴も変わらない", async () => {
  const { user } = renderAt("/?month=2027-02");
  await findHome();
  await user.click(await addLink());
  await heading("追加");
  await user.type(field("予定名"), "ランチ");

  await user.click(await addLink());

  expect(field("予定名")).toHaveValue("ランチ");
  await user.click(button("キャンセル"));
  expect(await findHome()).toHaveTextContent("2027年2月");
});

test("詳細から予定を開き、戻ると詳細に戻る", async () => {
  const { user } = renderAt("/?month=2027-01");
  await findHome();
  await user.click(dayButton("2027-01-22"));
  await findSheet("1月22日(金)");

  await user.click(await link(/温泉旅行/));

  expect(await heading("予定")).toHaveFocus();
  expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(
    "温泉旅行",
  );
  expect(screen.getByText("1月22日(金)〜23日(土)・終日")).toBeInTheDocument();
  const rows = screen
    .getAllByRole("term")
    .map((term) => [term.textContent, term.nextElementSibling?.textContent]);
  expect(rows).toEqual([
    ["誰の予定", "全員"],
    ["カテゴリ", "なし"],
    ["繰り返し", "なし"],
    ["場所", "箱根"],
    ["メモ", "15時にチェックイン\n夕食は18時"],
  ]);

  await user.click(button("戻る"));
  expect(await findSheet("1月22日(金)")).toHaveFocus();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(sheet()).not.toBeInTheDocument());
  expect(window.location.search).toBe("?month=2027-01");
});

test("繰り返しの予定は、最初の日付と、繰り返しと最後の日を出す", async () => {
  const { user } = renderAt("/?day=2027-01-19");
  await findSheet("1月19日(火)");
  await user.click(await link(/ヨガ/));

  await heading("予定");
  expect(screen.getByText("2026年6月2日(火) 19:30〜20:30")).toBeInTheDocument();
  expect(screen.getByText("毎週・2027年3月31日まで")).toBeInTheDocument();
  // 書いていない場所とメモは出さない。
  expect(screen.queryByText("メモ")).not.toBeInTheDocument();
});

test("読み込みが終わるまで、カレンダーで読んだ予定を出す", async () => {
  const { user, routes } = renderAt("/?day=2027-01-22");
  routes[`GET ${EVENTS}/trip`] = () => new Promise(() => {});
  await findSheet("1月22日(金)");
  await user.click(await link(/温泉旅行/));

  await heading("予定");
  expect(screen.getByText("箱根")).toBeInTheDocument();
});

test("直接開いた予定を読み込めなければ伝え、試し直している間もそう伝える", async () => {
  const { user, routes } = renderAt("/events/trip");
  routes[`GET ${EVENTS}/trip`] = offline;
  await heading("予定");
  await skipRetries();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "予定を読み込めませんでした",
  );

  // 試し直している間も、押したボタンを残す。
  routes[`GET ${EVENTS}/trip`] = () => new Promise(() => {});
  const retry = button("もう一度試す");
  await user.click(retry);
  expect(screen.getByRole("alert")).toHaveTextContent(
    "もう一度読み込んでいます",
  );
  expect(retry).toHaveFocus();
  expect(retry).toHaveAttribute("aria-disabled", "true");
});

test("読み込みを試し直すと、予定が出る", async () => {
  const { user, routes } = renderAt("/events/trip");
  const get = routes[`GET ${EVENTS}/trip`] ?? offline;
  routes[`GET ${EVENTS}/trip`] = offline;
  await heading("予定");
  await skipRetries();
  routes[`GET ${EVENTS}/trip`] = get;
  await user.click(await screen.findByRole("button", { name: "もう一度試す" }));

  expect(await screen.findByText("温泉旅行")).toBeInTheDocument();
  // 押したボタンが消えるので、見出しに移る。
  const title = await heading("予定");
  await waitFor(() => expect(title).toHaveFocus());
  // 直接開いたので、戻るとその予定の月のカレンダーになる。
  await user.click(button("戻る"));
  expect(await findHome()).toHaveTextContent("2027年1月");
});

test("編集して保存すると予定に戻り、カレンダーにも出る", async () => {
  const { user, sent } = renderAt("/?month=2027-01");
  await findHome();
  await user.click(dayButton("2027-01-22"));
  await user.click(await link(/温泉旅行/));
  await user.click(await link("編集"));
  await heading("予定を編集");
  await waitFor(() => expect(field("予定名")).toHaveValue("温泉旅行"));
  expect(field("終日")).toBeChecked();
  expect(field("メモ")).toHaveValue("15時にチェックイン\n夕食は18時");

  await user.clear(field("予定名"));
  await user.type(field("予定名"), "スキー");
  change("開始日", "2027-01-23");
  await user.click(save());

  await heading("予定");
  expect(screen.getByText("スキー")).toBeInTheDocument();
  expect(screen.getByText("1月23日(土)〜24日(日)・終日")).toBeInTheDocument();
  expect(sent("PUT")).toMatchObject([{ title: "スキー", version: 1 }]);
  await user.click(button("戻る"));
  await findSheet("1月22日(金)");
  await user.keyboard("{Escape}");
  await waitFor(() => expect(bars()).toContain("スキー"));
  expect(bars()).not.toContain("温泉旅行");
});

test("編集で読み直せないときも、試し直していることを伝える", async () => {
  const { user, routes } = renderAt("/?day=2027-01-22");
  await user.click(await link(/温泉旅行/));
  await heading("予定");
  routes[`GET ${EVENTS}/trip`] = offline;
  await user.click(await link("編集"));
  await skipRetries();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "予定を読み込めませんでした",
  );

  await user.click(button("もう一度試す"));

  expect(screen.getByRole("alert")).toHaveTextContent(
    "もう一度読み込んでいます",
  );
});

test("編集で試し直して入力欄が出ると、見出しに移る", async () => {
  const { user, routes } = renderAt("/events/trip/edit");
  const get = routes[`GET ${EVENTS}/trip`] ?? offline;
  routes[`GET ${EVENTS}/trip`] = offline;
  await heading("予定を編集");
  await skipRetries();
  routes[`GET ${EVENTS}/trip`] = get;
  await user.click(await screen.findByRole("button", { name: "もう一度試す" }));

  expect(await screen.findByLabelText("予定名")).toHaveValue("温泉旅行");
  const title = await heading("予定を編集");
  await waitFor(() => expect(title).toHaveFocus());
});

test("試し直している間にほかへ移したフォーカスは、動かさない", async () => {
  const { user, routes } = renderAt("/events/trip");
  const get = routes[`GET ${EVENTS}/trip`] ?? offline;
  routes[`GET ${EVENTS}/trip`] = offline;
  await heading("予定");
  await skipRetries();
  let finish = () => {};
  routes[`GET ${EVENTS}/trip`] = (body, url) =>
    new Promise((resolve) => {
      finish = () => resolve(get(body, url));
    });
  await user.click(await screen.findByRole("button", { name: "もう一度試す" }));
  act(() => button("戻る").focus());
  await act(async () => finish());

  expect(await screen.findByText("温泉旅行")).toBeInTheDocument();
  expect(button("戻る")).toHaveFocus();
});

test.each([
  ["1999-12-31", "2000-01"],
  ["2100-01-01", "2099-12"],
])(
  "予定に使えない%sの詳細からは追加できず、「追加」は今日になる",
  async (day, month) => {
    const { user } = renderAt(`/?month=${month}&day=${day}`);
    const dialog = await screen.findByRole("dialog");
    expect(
      await within(dialog).findByText("予定もTodoも家計簿の記録もありません"),
    ).toBeVisible();
    expect(
      screen.queryByRole("link", { name: "＋ この日に追加" }),
    ).not.toBeInTheDocument();

    // シートの外は押せないので、メニューの「追加」の行き先を直接開く。
    const [add] = screen.getAllByRole("link", { name: "追加", hidden: true });
    await act(async () => add?.click());

    await heading("追加");
    expect(field("開始日")).toHaveValue("2027-01-14");
    await user.click(button("キャンセル"));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  },
);

test("編集を開くと、入力欄が出た後も見出しにフォーカスが残る", async () => {
  const { user } = renderAt("/events/trip");
  await user.click(await link("編集"));

  await screen.findByLabelText("予定名");
  expect(await heading("予定を編集")).toHaveFocus();
});

test("編集中に裏で削除がわかっても入力は残り、保存すると見出しに移って伝える", async () => {
  const { user, events, fetch } = renderAt("/events/trip/edit");
  await user.type(await screen.findByLabelText("予定名"), "2");
  events.delete("trip");
  const count = fetch.mock.calls.length;
  // 画面に戻ったときの読み直し。
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
    window.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(1000);
  });
  expect(fetch.mock.calls.length).toBeGreaterThan(count);
  expect(field("予定名")).toHaveValue("温泉旅行2");

  await user.click(save());

  await screen.findByText("この予定は削除されています");
  expect(await heading("予定を編集")).toHaveFocus();
});

test("最新を読み込んで削除がわかると、見出しに移って伝える", async () => {
  const { user, events } = renderAt("/events/trip/edit");
  await user.type(await screen.findByLabelText("予定名"), "2");
  events.set("trip", { ...trip, version: 2 });
  await user.click(save());
  await screen.findByRole("alertdialog");
  events.delete("trip");
  await user.click(button("最新を読み込む"));

  await screen.findByText("この予定は削除されています");
  const title = await heading("予定を編集");
  await waitFor(() => expect(title).toHaveFocus());
});

test("最新を読み込んでいる間も編集に戻れ、後から届いた内容で入力を消さない", async () => {
  const { user, events, routes } = renderAt("/events/trip/edit");
  await user.type(await screen.findByLabelText("予定名"), "2");
  events.set("trip", { ...trip, title: "日帰り旅行", version: 2 });
  await user.click(save());
  await screen.findByRole("alertdialog");
  const get = routes[`GET ${EVENTS}/trip`] ?? offline;
  let finish = () => {};
  routes[`GET ${EVENTS}/trip`] = (body, url) =>
    new Promise((resolve) => {
      finish = () => resolve(get(body, url));
    });
  await user.click(button("最新を読み込む"));

  await user.click(button("編集に戻る"));
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
  );
  await act(async () => {
    finish();
    await vi.advanceTimersByTimeAsync(100);
  });

  expect(field("予定名")).toHaveValue("温泉旅行2");
  // 読み込みをやめたので、保存しても上書きしない。
  await user.click(save());
  expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
  expect(events.get("trip")).toMatchObject({ title: "日帰り旅行" });
});

test("編集は、前に読んだ内容ではなく、読み直した内容から始める", async () => {
  const { user, events } = renderAt("/?day=2027-01-22");
  await user.click(await link(/温泉旅行/));
  await heading("予定");
  events.set("trip", { ...trip, title: "箱根旅行", version: 2 });

  await user.click(await link("編集"));

  expect(await screen.findByLabelText("予定名")).toHaveValue("箱根旅行");
});

test("ほかの人が先に変更していたら保存せず、編集に戻るか、最新を読み込むかを選べる", async () => {
  const { user, events } = renderAt("/events/trip/edit");
  await user.type(await screen.findByLabelText("予定名"), "（予約済み）");
  const theirs = { ...trip, title: "日帰り旅行", version: 2 };
  events.set("trip", theirs);
  await user.click(save());

  const name = "この記録は、先に変更されています";
  const dialog = await screen.findByRole("alertdialog", { name });
  expect(dialog).toHaveAccessibleDescription(
    "保存せずに止めました。最新の内容を読み込むと、いま入力した内容は消えます。",
  );
  expect(button("編集に戻る")).toHaveFocus();
  await user.click(button("編集に戻る"));
  await waitFor(() => expect(save()).toHaveFocus());
  expect(field("予定名")).toHaveValue("温泉旅行（予約済み）");

  // 読み込まずに保存しても、上書きしない。
  await user.click(save());
  await screen.findByRole("alertdialog", { name });
  expect(events.get("trip")).toEqual(theirs);
  await user.click(button("最新を読み込む"));

  await waitFor(() => expect(field("予定名")).toHaveValue("日帰り旅行"));
  await waitFor(() => expect(save()).toHaveFocus());
  await user.type(field("予定名"), "2");
  await user.click(save());
  await findHome();
  expect(events.get("trip")).toMatchObject({
    title: "日帰り旅行2",
    version: 3,
  });
});

test("最新を読み込めなければ、入力を残したまま伝える", async () => {
  const { user, events, routes } = renderAt("/events/trip/edit");
  await user.type(await screen.findByLabelText("予定名"), "2");
  events.set("trip", { ...trip, version: 2 });
  await user.click(save());
  const dialog = await screen.findByRole("alertdialog");
  routes[`GET ${EVENTS}/trip`] = offline;
  await user.click(button("最新を読み込む"));
  await skipRetries();

  expect(await within(dialog).findByRole("alert")).toHaveTextContent(
    "読み込めませんでした。もう一度お試しください",
  );
  await user.click(button("編集に戻る"));
  expect(field("予定名")).toHaveValue("温泉旅行2");
});

test("削除を確かめてから消し、詳細に戻る", async () => {
  const { user, sent } = renderAt("/?month=2027-01");
  await findHome();
  await user.click(dayButton("2027-01-22"));
  await user.click(await link(/温泉旅行/));
  await user.click(await screen.findByRole("button", { name: "予定を削除" }));

  const name = "「温泉旅行」を削除しますか？";
  expect(await screen.findByRole("alertdialog", { name })).toBeInTheDocument();
  expect(button("キャンセル")).toHaveFocus();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(button("予定を削除")).toHaveFocus());
  expect(sent("DELETE")).toEqual([]);

  await user.click(button("予定を削除"));
  const confirm = button("削除する");
  act(() => {
    confirm.click();
    confirm.click();
  });

  await findSheet("1月22日(金)");
  expect(
    await screen.findByText("予定もTodoも家計簿の記録もありません"),
  ).toBeInTheDocument();
  expect(sent("DELETE")).toHaveLength(1);
  await user.keyboard("{Escape}");
  await waitFor(() => expect(bars()).not.toContain("温泉旅行"));
});

test("繰り返しの予定の削除では、すべての回が消えると伝える", async () => {
  const { user } = renderAt("/events/yoga");
  await user.click(await screen.findByRole("button", { name: "予定を削除" }));

  expect(await screen.findByRole("alertdialog")).toHaveAccessibleDescription(
    "繰り返しの予定は、すべての回が消えます。",
  );
});

test("削除に失敗したら伝え、もう一度試せる", async () => {
  const { user, routes } = renderAt("/events/trip");
  const remove = routes[`DELETE ${EVENTS}/trip`] ?? offline;
  routes[`DELETE ${EVENTS}/trip`] = offline;
  await user.click(await screen.findByRole("button", { name: "予定を削除" }));
  await user.click(button("削除する"));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "削除できませんでした。もう一度お試しください",
  );
  routes[`DELETE ${EVENTS}/trip`] = remove;
  await user.click(button("削除する"));
  await findHome();
  expect(bars()).not.toContain("温泉旅行");
});

test.each([
  ["開いたとき", []],
  ["削除するとき", ["予定を削除", "削除する"]],
  ["保存するとき", ["編集", "保存"]],
])(
  "相手が消した予定は、%sにそう伝え、カレンダーに戻れる",
  async (_, presses) => {
    const { user, events } = renderAt("/?month=2027-01&day=2027-01-22");
    const entry = await link(/温泉旅行/);
    const last = presses.at(-1);
    if (!last) events.delete("trip");
    await user.click(entry);
    await heading("予定");
    for (const name of presses) {
      const target = await screen.findByText(name);
      if (name === last) events.delete("trip");
      await user.click(target);
    }

    expect(
      await screen.findByText("この予定は削除されています"),
    ).toBeInTheDocument();
    const title = screen.getByRole("heading", { level: 1 });
    await waitFor(() => expect(title).toHaveFocus());
    await user.click(await link("カレンダーへ戻る"));
    expect(await findHome()).toHaveTextContent("2027年1月");
    expect(bars()).not.toContain("温泉旅行");
  },
);

test.each(["/events/new", "/events/trip", "/events/trip/edit"])(
  "所属がなければ、%sは最初の画面に移る",
  async (path) => {
    window.history.pushState(null, "", path);
    stubSession("user1@example.com");
    render(<App />);

    expect(await heading("はじめの設定")).toBeVisible();
    expect(window.location.pathname).toBe("/");
  },
);
