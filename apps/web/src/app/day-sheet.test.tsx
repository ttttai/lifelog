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

const EVENTS = "GET /api/groups/g1/events";

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["Date", "setTimeout", "clearTimeout"],
    shouldAdvanceTime: true,
    advanceTimeDelta: 20,
  });
  vi.setSystemTime(new Date("2027-01-14T03:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

const trip = sampleEvent({
  title: "温泉旅行",
  startDate: "2027-01-22",
  endDate: "2027-01-24",
});
const dentist = sampleEvent({
  title: "歯医者",
  memberId: "m1",
  startDate: "2027-01-23",
  startTime: "10:00",
  endTime: "11:00",
});
const yoga = sampleEvent({
  title: "ヨガ",
  memberId: "m2",
  startDate: "2027-01-23",
});

function renderAt(path: string, events = [trip, dentist, yoga]) {
  // 前のテストの履歴の状態を残さない。
  window.history.pushState(null, "", path);
  const api = stubSession("user1@example.com", sampleGroup);
  api.routes[EVENTS] = () => json({ events });
  render(<App />);
  return {
    ...api,
    user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }),
  };
}

// 開いている間は、後ろのカレンダーは読み上げの対象から外れる。
const dayButton = (date: string) => {
  const button = document
    .querySelector(`time[datetime="${date}"]`)
    ?.closest("button");
  if (!button) throw new Error(`マスがありません: ${date}`);
  return button;
};
const sheet = () => screen.queryByRole("dialog");
const findSheet = (name: string) => screen.findByRole("dialog", { name });
const entries = () =>
  within(screen.getByRole("dialog"))
    .queryAllByRole("listitem")
    .map((item) => [...item.querySelectorAll("p")].map((p) => p.textContent));
const expectClosed = () =>
  waitFor(() => expect(sheet()).not.toBeInTheDocument());
const monthHeading = () => document.querySelector("h1")?.textContent;

test("日付を押すと、その日の予定が開き、URLに日付が入る", async () => {
  const { user, fetch } = renderAt("/?month=2027-01");
  await screen.findByRole("button", { name: "1月23日 土曜日、予定3件" });
  const requested = () => fetch.mock.calls.map(([path]) => path);
  const before = requested();

  await user.click(dayButton("2027-01-23"));

  expect(await findSheet("1月23日(土)")).toHaveFocus();
  expect(entries()).toEqual([
    ["ヨガ", "終日・はなこ"],
    ["温泉旅行", "22日〜24日・全員"],
    ["歯医者", "10:00〜11:00・たろう"],
  ]);
  expect(window.location.search).toBe("?month=2027-01&day=2027-01-23");
  // 予定の表示では、家計簿だけは開いてから読む。
  expect(requested().slice(before.length)).toEqual([
    expect.stringContaining("/account-book?"),
  ]);
});

test("マスの名前は日付と曜日と祝日と件数で、予定名は説明で読める", async () => {
  renderAt("/", [
    sampleEvent({ title: "映画", startDate: "2027-01-11" }),
    sampleEvent({ title: "昼食", startDate: "2027-01-11" }),
  ]);

  expect(
    await screen.findByRole("button", {
      name: "1月11日 月曜日、成人の日、予定2件",
    }),
  ).toHaveAccessibleDescription("映画、昼食");
  expect(dayButton("2027-01-12")).toHaveAccessibleName("1月12日 火曜日");
});

test("選んでいるメンバーで絞り込む", async () => {
  renderAt("/?member=m1&day=2027-01-23");

  await findSheet("1月23日(土)");
  await waitFor(() =>
    expect(entries().map(([title]) => title)).toEqual(["温泉旅行", "歯医者"]),
  );
});

test("家計簿から開いても、予定を出す", async () => {
  renderAt("/?view=account-book&day=2027-01-22");

  await findSheet("1月22日(金)");
  await waitFor(() => expect(entries()).toHaveLength(1));
});

test("予定のない日は、そう伝える", async () => {
  renderAt("/?day=2027-01-12");

  await findSheet("1月12日(火)");
  expect(
    await screen.findByText("予定もTodoも家計簿の記録もありません"),
  ).toBeInTheDocument();
});

test("読み込み中と失敗のときは、予定がないとは伝えない", async () => {
  window.history.pushState(null, "", "/?day=2027-01-12");
  const { routes } = stubSession("user1@example.com", sampleGroup);
  routes[EVENTS] = offline;
  render(<App />);

  const dialog = await findSheet("1月12日(火)");
  expect(within(dialog).getByRole("status")).toHaveTextContent("読み込み中…");
  await act(() => vi.advanceTimersByTimeAsync(10_000));
  await waitFor(() =>
    expect(within(dialog).getByRole("status")).toHaveTextContent(
      "予定を読み込めませんでした",
    ),
  );
  expect(
    screen.queryByText("予定もTodoも家計簿の記録もありません"),
  ).not.toBeInTheDocument();
});

test.each(["/?day=2027-01-12", "/?view=account-book&day=2027-01-12"])(
  "読み込みに失敗したら、シートの中でもう一度試せる: %s",
  async (path) => {
    window.history.pushState(null, "", path);
    const { routes } = stubSession("user1@example.com", sampleGroup);
    routes[EVENTS] = offline;
    render(<App />);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const dialog = await findSheet("1月12日(火)");
    const status = within(dialog).getByRole("status");
    const skipRetries = () => act(() => vi.advanceTimersByTimeAsync(10_000));
    await skipRetries();
    const retry = await within(dialog).findByRole("button", {
      name: "もう一度試す",
    });

    // もう一度失敗しても、押したボタンは消えない。
    await user.click(retry);
    expect(status).toHaveTextContent("もう一度読み込んでいます");
    expect(retry).toHaveAttribute("aria-disabled", "true");
    await skipRetries();
    await waitFor(() =>
      expect(status).toHaveTextContent("予定を読み込めませんでした"),
    );
    expect(retry).toHaveFocus();

    routes[EVENTS] = () => json({ events: [] });
    await user.click(retry);
    await waitFor(() =>
      expect(status).toHaveTextContent("予定もTodoも家計簿の記録もありません"),
    );
    expect(retry).not.toBeInTheDocument();
    // ボタンが消えても、フォーカスはシートの中に残る。
    await waitFor(() => expect(dialog).toHaveFocus());
  },
);

test.each([
  [
    "Escape",
    (user: ReturnType<typeof userEvent.setup>) => user.keyboard("{Escape}"),
  ],
  [
    "閉じるボタン",
    (user: ReturnType<typeof userEvent.setup>) =>
      user.click(screen.getByRole("button", { name: "閉じる" })),
  ],
])(
  "%sで閉じると履歴を1つ戻り、押した日付にフォーカスが戻る",
  async (_, close) => {
    const { user } = renderAt("/?month=2027-01");
    await findHome();
    const length = window.history.length;

    for (const date of ["2027-01-22", "2027-01-23", "2027-01-22"]) {
      await user.click(dayButton(date));
      await waitFor(() => expect(sheet()).toBeInTheDocument());
      await close(user);
      await expectClosed();
      await waitFor(() => expect(dayButton(date)).toHaveFocus());
      expect(window.location.search).toBe("?month=2027-01");
      // jsdomではどこを押しても同じ場所になるので、ダブルタップにならないように間を空ける。
      await act(() => vi.advanceTimersByTimeAsync(450));
    }

    // 戻った先に積み直すので、何度開いても1つしか増えない。
    expect(window.history.length).toBe(length + 1);
  },
);

test("ブラウザの「戻る」で閉じ、「進む」でまた開き、また閉じられる", async () => {
  const { user } = renderAt("/");
  await findHome();
  await user.click(dayButton("2027-01-22"));
  await findSheet("1月22日(金)");

  act(() => window.history.back());
  await expectClosed();
  await waitFor(() => expect(dayButton("2027-01-22")).toHaveFocus());
  act(() => window.history.forward());
  await findSheet("1月22日(金)");
  await user.keyboard("{Escape}");
  await expectClosed();
  expect(window.location.search).toBe("");
});

test("続けて閉じても、履歴は1つしか戻らない", async () => {
  const { user } = renderAt("/?month=2027-01");
  await findHome();
  await user.click(dayButton("2027-01-22"));
  await findSheet("1月22日(金)");
  const back = vi.spyOn(window.history, "back");
  const go = vi.spyOn(window.history, "go");

  fireEvent.keyDown(document, { key: "Escape" });
  fireEvent.keyDown(document, { key: "Escape" });
  fireEvent.click(screen.getByRole("button", { name: "閉じる" }));

  await expectClosed();
  expect(back.mock.calls.length + go.mock.calls.length).toBe(1);
  expect(window.location.search).toBe("?month=2027-01");
  back.mockRestore();
  go.mockRestore();
});

test("描き直す前に2つの日付を押しても、1つだけ開く", async () => {
  renderAt("/");
  await findHome();
  const length = window.history.length;

  fireEvent.click(dayButton("2027-01-22"));
  fireEvent.click(dayButton("2027-01-23"));

  await findSheet("1月22日(金)");
  expect(window.history.length).toBe(length + 1);
});

test("dayの付いたURLから開いたときは、閉じても履歴を戻らない", async () => {
  const { user } = renderAt("/?month=2027-01&day=2027-01-22");
  await findSheet("1月22日(金)");
  const length = window.history.length;
  const back = vi.spyOn(window.history, "back");

  await user.keyboard("{Escape}");

  await expectClosed();
  await waitFor(() => expect(window.location.search).toBe(""));
  expect(back).not.toHaveBeenCalled();
  expect(window.history.length).toBe(length);
  await waitFor(() => expect(dayButton("2027-01-22")).toHaveFocus());
  back.mockRestore();
});

test("前後の月の日付を押しても、表示中の月は変わらない", async () => {
  const { user } = renderAt("/");
  await findHome();

  await user.click(dayButton("2027-02-03"));

  await findSheet("2月3日(水)");
  expect(monthHeading()).toBe("2027年1月");
  await user.keyboard("{Escape}");
  await expectClosed();
  expect(monthHeading()).toBe("2027年1月");
});

test("表にない日のURLでは、その日の月を出し、閉じても変わらない", async () => {
  const { user } = renderAt("/?month=2027-01&day=2027-06-15");

  await findSheet("6月15日(火)");
  expect(monthHeading()).toBe("2027年6月");
  await user.keyboard("{Escape}");
  await expectClosed();
  expect(monthHeading()).toBe("2027年6月");
  expect(window.location.search).toBe("?month=2027-06");
});

test.each([
  ["1999-12-26", "2000年1月"],
  ["2100-01-09", "2099年12月"],
])("端の月の表に出る%sも開ける", async (day, month) => {
  renderAt(`/?day=${day}`);

  await waitFor(() => expect(sheet()).toBeInTheDocument());
  expect(monthHeading()).toBe(month);
});

test.each([
  "1999-12-25",
  "2100-01-10",
  "2027-02-29",
  "2027-1-2",
  "abc",
  "2027",
])("dayが正しくなければ開かない: %s", async (day) => {
  renderAt(`/?day=${day}`);

  expect(await findHome()).toHaveTextContent("2027年1月");
  expect(sheet()).not.toBeInTheDocument();
});

test("開いている間も、メニューの選択は変わらず、設定にはdayを引き継がない", async () => {
  renderAt("/?month=2027-01&day=2027-01-22");
  await findSheet("1月22日(金)");

  const link = screen.getByRole("link", { name: "設定", hidden: true });
  expect(link).toHaveAttribute("href", "/settings?month=2027-01");
  // 詳細を開いても、メニューはカレンダーを選んだまま。
  expect(
    screen.getByRole("link", { name: "カレンダー", hidden: true }),
  ).toHaveAttribute("aria-current", "page");
});

const finger = (identifier: number, clientX: number) => ({
  identifier,
  clientX,
  clientY: 300,
});

test("スワイプとピンチの後は、clickを起こさせない", async () => {
  renderAt("/");
  await findHome();
  // 戻り値は、preventDefaultが呼ばれるとfalseになる。
  const drag = (ids: number[], to: number) => {
    const cell = dayButton("2027-01-13");
    fireEvent.touchStart(cell, {
      touches: ids.map((id) => finger(id, 300)),
      changedTouches: ids.map((id) => finger(id, 300)),
    });
    return fireEvent.touchEnd(cell, {
      touches: [],
      changedTouches: ids.map((id) => finger(id, to)),
    });
  };

  expect(drag([1], 302)).toBe(true);
  expect(drag([1, 2], 302)).toBe(false);
  expect(drag([1], 240)).toBe(false);
  await waitFor(() => expect(monthHeading()).toBe("2027年2月"));
  expect(sheet()).not.toBeInTheDocument();
});
