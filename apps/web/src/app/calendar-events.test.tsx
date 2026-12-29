import { focusManager, onlineManager } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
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

// jsdomは大きさを計算しないので、入る段の数を決めておく。
vi.mock("../features/calendar/observe-lanes", () => ({
  observeLanes: (onChange: (lanes: number) => void) => () => onChange(3),
}));

const EVENTS = "GET /api/groups/g1/events";

beforeEach(() => {
  // 失敗したときの再試行を待たずに進める。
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

function renderAt(path: string, events = [sampleEvent()]) {
  window.history.replaceState(null, "", path);
  const api = stubSession("user1@example.com", sampleGroup);
  api.routes[EVENTS] = () => json({ events });
  render(<App />);
  return {
    ...api,
    user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }),
  };
}

const bars = () =>
  screen.queryAllByTestId("calendar-bar").map((bar) => bar.textContent);
const summary = () => screen.getByTestId("month-summary").textContent;
const cell = (date: string) => {
  const element = document
    .querySelector(`time[datetime="${date}"]`)
    ?.closest("td");
  if (!element) throw new Error(`マスがありません: ${date}`);
  return element;
};
const radio = (name: string) => screen.getByRole("radio", { name });
const button = (name: string) => screen.getByRole("button", { name });
const skipRetries = () => act(() => vi.advanceTimersByTimeAsync(10_000));

const mixed = [
  sampleEvent({ title: "打合せ", memberId: "m1" }),
  sampleEvent({ title: "ヨガ", memberId: "m2" }),
  sampleEvent({
    title: "温泉旅行",
    startDate: "2027-01-21",
    endDate: "2027-01-23",
  }),
];

test("3日間の予定は1件と数え、帯も1つにする", async () => {
  renderAt("/", [
    sampleEvent({
      title: "温泉旅行",
      startDate: "2027-01-21",
      endDate: "2027-01-23",
    }),
  ]);

  await waitFor(() => expect(bars()).toEqual(["温泉旅行"]));
  expect(summary()).toContain("予定1件");
});

test("4回ある毎週の予定は4件と数える", async () => {
  renderAt("/", [
    sampleEvent({
      title: "ヨガ",
      startDate: "2026-06-02",
      recurrence: "weekly",
    }),
  ]);

  await waitFor(() => expect(summary()).toContain("予定4件"));
  // 前後の月の日付にも1回ずつ出る。
  expect(bars()).toHaveLength(6);
});

test("メンバーを選ぶと、その人と全員の予定と件数になる", async () => {
  const { user } = renderAt("/", mixed);
  await waitFor(() => expect(bars()).toHaveLength(3));
  expect(summary()).toContain("予定3件");

  await user.click(radio("たろう"));
  expect(bars()).toEqual(["打合せ", "温泉旅行"]);
  expect(summary()).toContain("予定2件");

  await user.click(radio("はなこ"));
  expect(bars()).toEqual(["ヨガ", "温泉旅行"]);

  await user.click(radio("全体"));
  expect(bars()).toHaveLength(3);
});

test("URLのメンバーが知らない番号なら、全体の予定を出す", async () => {
  renderAt("/?member=unknown", mixed);

  await waitFor(() => expect(bars()).toHaveLength(3));
});

test("家計簿には予定を出さない", async () => {
  const { user } = renderAt("/", mixed);
  await waitFor(() => expect(bars()).toHaveLength(3));

  await user.click(radio("家計簿"));

  expect(bars()).toEqual([]);
  expect(cell("2027-01-12")).not.toHaveTextContent("打合せ");
  expect(summary()).not.toContain("予定");
});

test("段に入らない日は件数を出し、読み上げにはすべての名前を入れる", async () => {
  renderAt(
    "/",
    ["a", "b", "c", "d"].map((title) => sampleEvent({ title })),
  );

  await waitFor(() => expect(bars()).toEqual(["a", "b"]));
  expect(screen.getByText("+2")).toBeInTheDocument();
  const names = within(cell("2027-01-12")).getByText("a、b、c、d");
  expect(names).toHaveClass("sr-only");
  // 帯は目で見る人のためのもので、読み上げない。
  expect(
    screen.getAllByTestId("calendar-bar")[0]?.closest('[aria-hidden="true"]'),
  ).toBeInTheDocument();
});

test("その週の日がすべて前後の月にある帯だけを薄くする", async () => {
  renderAt("/", [
    sampleEvent({
      title: "年越し",
      startDate: "2026-12-31",
      endDate: "2027-01-01",
    }),
    sampleEvent({
      title: "連休",
      startDate: "2027-01-31",
      endDate: "2027-02-01",
    }),
    sampleEvent({ title: "大掃除", startDate: "2026-12-30" }),
    sampleEvent({ title: "節分", startDate: "2027-02-03" }),
  ]);
  await waitFor(() => expect(bars()).toHaveLength(4));

  const faded = screen
    .getAllByTestId("calendar-bar")
    .filter((bar) => bar.classList.contains("opacity-70"))
    .map((bar) => bar.textContent);
  expect(faded).toEqual(["大掃除", "節分"]);
});

test("表の42日を読み、前後の月も先に読んでおく", async () => {
  const { fetch } = renderAt("/");
  await waitFor(() => expect(bars()).toHaveLength(1));

  const ranges = fetch.mock.calls
    .map(([path]) => path)
    .filter((path) => path.startsWith("/api/groups/g1/events"));
  expect(ranges.sort()).toEqual([
    "/api/groups/g1/events?from=2026-11-29&to=2027-01-09",
    "/api/groups/g1/events?from=2026-12-27&to=2027-02-06",
    "/api/groups/g1/events?from=2027-01-31&to=2027-03-13",
  ]);
});

test.each([
  ["2000-01", "from=1999-12-26&to=2000-02-05", "1999-12-31"],
  ["2099-12", "from=2099-11-29&to=2100-01-09", "2100-01-01"],
])(
  "表示できる端の月でも、表の全部の日を読む: %s",
  async (month, range, date) => {
    const { fetch } = renderAt(`/?month=${month}`, [
      sampleEvent({ startDate: date }),
    ]);

    await waitFor(() => expect(bars()).toHaveLength(1));
    const paths = fetch.mock.calls.map(([path]) => path);
    expect(paths).toContain(`/api/groups/g1/events?${range}`);
    // 表示できない月は読まない。
    expect(paths.filter((path) => path.includes("/events"))).toHaveLength(2);
  },
);

test("月を移ると、読み終わるまで前の月の予定も件数も出さない", async () => {
  const { user, routes } = renderAt("/");
  routes[EVENTS] = (_, url) =>
    url.searchParams.get("from") === "2026-12-27"
      ? json({
          events: [
            sampleEvent({ startDate: "2026-01-05", recurrence: "weekly" }),
          ],
        })
      : new Promise(() => {});
  await waitFor(() => expect(summary()).toContain("予定4件"));

  await user.click(button("次の月"));

  expect(await findHome()).toHaveTextContent("2027年2月");
  expect(bars()).toEqual([]);
  expect(summary()).toContain("予定–件");
});

test("読み込み中の月は、空の表と「–件」を出す", async () => {
  window.history.replaceState(null, "", "/");
  const { routes } = stubSession("user1@example.com", sampleGroup);
  let answer: (response: Response) => void = () => {};
  routes[EVENTS] = (_, url) =>
    url.searchParams.get("from") === "2026-12-27"
      ? new Promise((resolve) => {
          answer = resolve;
        })
      : json({ events: [] });
  render(<App />);
  await findHome();

  expect(summary()).toContain("予定–件");
  expect(screen.getAllByRole("cell")).toHaveLength(42);

  answer(json({ events: [sampleEvent()] }));
  await waitFor(() => expect(summary()).toContain("予定1件"));
});

test("読み込みに失敗してもカレンダーは残り、もう一度試せる", async () => {
  window.history.replaceState(null, "", "/");
  const { routes } = stubSession("user1@example.com", sampleGroup);
  routes[EVENTS] = offline;
  render(<App />);
  await findHome();
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  await skipRetries();

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "サーバーにつながりません",
  );
  expect(screen.getAllByRole("cell")).toHaveLength(42);
  expect(summary()).toContain("予定–件");

  // もう一度失敗しても、押したボタンは消えない。
  await user.click(button("もう一度試す"));
  expect(button("もう一度試す")).toHaveFocus();
  expect(button("もう一度試す")).toHaveAttribute("aria-disabled", "true");
  // 文が変わらないと、もう一度失敗したことが読み上げられない。
  expect(screen.getByRole("alert")).toHaveTextContent(
    "もう一度読み込んでいます",
  );
  await skipRetries();
  await waitFor(() =>
    expect(button("もう一度試す")).toHaveAttribute("aria-disabled", "false"),
  );
  expect(screen.getByRole("alert")).toHaveTextContent(
    "サーバーにつながりません",
  );

  routes[EVENTS] = () => json({ events: [sampleEvent()] });
  await user.click(button("もう一度試す"));
  await waitFor(() => expect(bars()).toEqual(["予定"]));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

const comeBack = () =>
  act(async () => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });

test("画面に戻ると読み直し、失敗しても前の予定は残る", async () => {
  const { routes } = renderAt("/");
  await waitFor(() => expect(bars()).toEqual(["予定"]));

  routes[EVENTS] = () =>
    json({ events: [sampleEvent(), sampleEvent({ title: "追加" })] });
  await comeBack();
  await waitFor(() => expect(bars()).toHaveLength(2));

  routes[EVENTS] = offline;
  await comeBack();
  await skipRetries();
  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(bars()).toHaveLength(2);
  expect(summary()).toContain("予定2件");
});

test.each([
  ["画面に戻る", comeBack],
  [
    "通信が戻る",
    () =>
      act(async () => {
        onlineManager.setOnline(false);
        onlineManager.setOnline(true);
      }),
  ],
])("最初の読み込みに失敗した月も、%sと読み直す", async (_, recover) => {
  const { routes } = renderAt("/");
  routes[EVENTS] = offline;
  await findHome();
  await skipRetries();
  expect(await screen.findByRole("alert")).toBeInTheDocument();

  routes[EVENTS] = () => json({ events: [sampleEvent()] });
  await recover();

  await waitFor(() => expect(bars()).toEqual(["予定"]));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("先読みに失敗した月を開いても、読み込んでいる間は失敗と言わない", async () => {
  const { user, routes } = renderAt("/");
  routes[EVENTS] = (_, url) => {
    if (url.searchParams.get("from") === "2027-01-31") {
      throw new TypeError("Failed to fetch");
    }
    return json({ events: [] });
  };
  await waitFor(() => expect(summary()).toContain("予定0件"));
  await skipRetries();

  let answer: (response: Response) => void = () => {};
  routes[EVENTS] = () =>
    new Promise((resolve) => {
      answer = resolve;
    });
  const alerts = vi.fn();
  const observer = new MutationObserver(() => {
    if (screen.queryByRole("alert")) alerts();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  await user.click(button("次の月"));
  await waitFor(() => expect(summary()).toContain("予定–件"));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await act(async () => answer(json({ events: [] })));
  await waitFor(() => expect(summary()).toContain("予定0件"));
  observer.disconnect();

  expect(alerts).not.toHaveBeenCalled();
});

test("ログインが切れていたら、ログイン画面になる", async () => {
  const { session, routes } = renderAt("/");
  await waitFor(() => expect(bars()).toHaveLength(1));

  session.email = undefined;
  routes[EVENTS] = () => apiError("unauthenticated", 401);
  await comeBack();

  expect(
    await screen.findByRole("button", { name: /user1@example\.com/ }),
  ).toBeInTheDocument();
});

test("グループから外れていたら、はじめの設定になる", async () => {
  const { session, routes } = renderAt("/");
  await waitFor(() => expect(bars()).toHaveLength(1));

  routes[EVENTS] = () => {
    session.group = null;
    return apiError("not_found", 404);
  };
  await userEvent
    .setup({ advanceTimers: vi.advanceTimersByTime })
    .click(button("次の月"));

  await waitFor(() =>
    expect(screen.queryByRole("table")).not.toBeInTheDocument(),
  );
  expect(screen.getByRole("button", { name: /グループ/ })).toBeInTheDocument();
});
