import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { json, sampleGroup, stubSession } from "../test-api";
import { findHome } from "../test-home";
import { App } from "./app";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-14T03:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

async function openAt(path: string) {
  // 前のテストの履歴の状態を残さない。
  window.history.pushState(null, "", path);
  const api = stubSession("user1@example.com", sampleGroup);
  render(<App />);
  await findHome();
  return { ...api, user: userEvent.setup() };
}

const dateOf = (element: Element | null) =>
  element?.querySelector("time")?.getAttribute("datetime");
const focused = () => dateOf(document.activeElement);
const tabStops = () =>
  [...document.querySelectorAll('[role="grid"] button')]
    .filter((button) => (button as HTMLButtonElement).tabIndex === 0)
    .map(dateOf);
const day = (date: string) => {
  const button = document
    .querySelector(`time[datetime="${date}"]`)
    ?.closest("button");
  if (!button) throw new Error(`マスがありません: ${date}`);
  return button;
};
const month = () => document.querySelector("h1")?.textContent;
const expectAt = async (date: string, label: string) => {
  await waitFor(() => expect(month()).toBe(label));
  expect(focused()).toBe(date);
  expect(tabStops()).toEqual([date]);
};

test.each([
  ["当月では今日", "/", "2027-01-14"],
  ["ほかの月では1日", "/?month=2027-05", "2027-05-01"],
])("Tabで止まるマスは1つだけ: %s", async (_, path, date) => {
  await openAt(path);

  expect(tabStops()).toEqual([date]);
});

test("今日が前後の月の日として表に出ているだけなら、その月の1日で止まる", async () => {
  vi.setSystemTime(new Date("2027-01-01T03:00:00Z"));
  await openAt("/?month=2026-12");
  expect(day("2027-01-01")).toHaveAttribute("aria-current", "date");

  expect(tabStops()).toEqual(["2026-12-01"]);
});

test("最後に選んだ日があれば、その日で止まり、表に出ていない間は1日になる", async () => {
  const { user } = await openAt("/");

  await user.click(day("2027-01-20"));
  await screen.findByRole("dialog");
  await user.keyboard("{Escape}");
  await waitFor(() => expect(focused()).toBe("2027-01-20"));
  expect(tabStops()).toEqual(["2027-01-20"]);

  await user.click(screen.getByRole("button", { name: "次の月" }));
  await waitFor(() => expect(month()).toBe("2027年2月"));
  expect(tabStops()).toEqual(["2027-02-01"]);
  await user.click(screen.getByRole("button", { name: "前の月" }));
  await waitFor(() => expect(month()).toBe("2027年1月"));
  expect(tabStops()).toEqual(["2027-01-20"]);
});

test("表の中では、月を変えずに移る", async () => {
  const { user } = await openAt("/");
  day("2027-01-14").focus();

  for (const [key, date] of [
    ["ArrowRight", "2027-01-15"],
    ["ArrowDown", "2027-01-22"],
    ["ArrowLeft", "2027-01-21"],
    ["End", "2027-01-23"],
    ["ArrowDown", "2027-01-30"],
    // 前後の月の日も、表に出ていれば月は変えない。
    ["ArrowDown", "2027-02-06"],
    ["Home", "2027-01-31"],
    ["ArrowUp", "2027-01-24"],
  ] as const) {
    await user.keyboard(`{${key}}`);
    await expectAt(date, "2027年1月");
  }
  expect(window.location.search).toBe("");
});

test("表の外に出る日へ移ると、その月になり、フォーカスも移る", async () => {
  const { user } = await openAt("/?member=m2");
  day("2027-02-06").focus();

  await user.keyboard("{ArrowRight}");
  await expectAt("2027-02-07", "2027年2月");
  expect(window.location.search).toBe("?member=m2&month=2027-02");

  day("2027-01-31").focus();
  await user.keyboard("{ArrowUp}");
  await expectAt("2027-01-24", "2027年1月");
  // 当月は、URLに書かない。
  expect(window.location.search).toBe("?member=m2");
});

test("PageUpとPageDownでは、いつもその日の月になる", async () => {
  const { user } = await openAt("/");
  day("2027-01-31").focus();

  await user.keyboard("{PageDown}");
  await expectAt("2027-02-28", "2027年2月");
  await user.keyboard("{PageUp}");
  await expectAt("2027-01-28", "2027年1月");
  // 2月3日は1月の表にも出ている。
  day("2027-01-03").focus();
  await user.keyboard("{PageDown}");
  await expectAt("2027-02-03", "2027年2月");
});

test("描き直す前に続けて押しても、押した分だけ移る", async () => {
  await openAt("/");
  day("2027-01-14").focus();
  const press = (key: string) =>
    fireEvent.keyDown(document.activeElement ?? document.body, { key });

  for (let count = 0; count < 5; count++) press("PageDown");
  await expectAt("2027-06-14", "2027年6月");
  for (let count = 0; count < 20; count++) press("ArrowDown");
  await expectAt("2027-11-01", "2027年11月");
});

test.each([
  ["Enter", "Enter"],
  ["Space", " "],
])("月が変わる前に%sを押すと、移る先の日が開く", async (_, opener) => {
  await openAt("/");
  day("2027-01-14").focus();
  const press = (key: string) => {
    const target = document.activeElement ?? document.body;
    // ブラウザと同じく、止めなければボタンを押したことになる。
    if (fireEvent.keyDown(target, { key }) && key === opener) {
      fireEvent.click(target);
    }
  };

  press("PageDown");
  press(opener);

  expect(
    await screen.findByRole("dialog", { name: "2月14日(日)" }),
  ).toBeInTheDocument();
});

test.each([
  ["2000-01", "2000-01-01", "2000年1月", ["ArrowLeft", "ArrowUp", "PageUp"]],
  ["2099-12", "2099-12-31", "2099年12月", ["ArrowRight", "End", "PageDown"]],
])("%sの端の日で止まる", async (path, date, label, keys) => {
  const { user } = await openAt(`/?month=${path}`);
  day(date).focus();

  for (const key of keys) await user.keyboard(`{${key}}`);

  await expectAt(date, label);
  expect(window.location.search).toBe(`?month=${path}`);
});

test("ブラウザのショートカットは使えるままにする", async () => {
  await openAt("/");
  day("2027-01-14").focus();

  for (const modifier of ["altKey", "ctrlKey", "metaKey", "shiftKey"]) {
    // 止めたときだけfalseになる。
    expect(
      fireEvent.keyDown(day("2027-01-14"), {
        key: "ArrowLeft",
        [modifier]: true,
      }),
    ).toBe(true);
  }
  expect(focused()).toBe("2027-01-14");
});

test("Enterで開き、閉じると同じマスに戻る。月をまたいだ後も同じ", async () => {
  const { user } = await openAt("/");
  day("2027-01-14").focus();

  await user.keyboard("{PageDown}");
  await expectAt("2027-02-14", "2027年2月");
  await user.keyboard("{Enter}");
  await screen.findByRole("dialog", { name: "2月14日(日)" });
  await user.keyboard("{Escape}");

  await waitFor(() => expect(focused()).toBe("2027-02-14"));
  expect(tabStops()).toEqual(["2027-02-14"]);
});

function swipe(from: number, to: number) {
  const finger = (clientX: number) => [
    { identifier: 1, clientX, clientY: 300 },
  ];
  const grid = screen.getByRole("grid");
  fireEvent.touchStart(grid, {
    touches: finger(from),
    changedTouches: finger(from),
  });
  fireEvent.touchEnd(grid, { touches: [], changedTouches: finger(to) });
}

test("スワイプで月が変わってもフォーカスを失わず、戻ると最後に選んだ日で止まる", async () => {
  await openAt("/");
  day("2027-01-20").focus();

  swipe(300, 200);
  await expectAt("2027-02-01", "2027年2月");
  swipe(200, 300);
  await expectAt("2027-01-20", "2027年1月");
});

test("前後の月の日を選んだ後に表の外へ出ると、当月では今日で止まる", async () => {
  const { user } = await openAt("/");
  const today = screen.getByRole("button", { name: "今日" });
  act(() => day("2027-02-03").focus());
  expect(tabStops()).toEqual(["2027-02-03"]);

  act(() => today.focus());
  expect(tabStops()).toEqual(["2027-01-14"]);

  // 2月に移って選んだ日も、「今日」で戻ると前後の月の日になる。
  await user.click(screen.getByRole("button", { name: "次の月" }));
  await waitFor(() => expect(month()).toBe("2027年2月"));
  expect(tabStops()).toEqual(["2027-02-03"]);
  await user.click(today);
  await waitFor(() => expect(month()).toBe("2027年1月"));
  expect(tabStops()).toEqual(["2027-01-14"]);
});

test("ほかのウインドウに移っても、フォーカスのあるマスは変わらない", async () => {
  await openAt("/");
  act(() => day("2027-02-03").focus());

  // ウインドウを移ったときは、activeElementが変わらずにblurだけが届く。
  fireEvent.blur(day("2027-02-03"));

  expect(focused()).toBe("2027-02-03");
  expect(tabStops()).toEqual(["2027-02-03"]);
});

test("月が変わる前にほかの場所へ移ったら、フォーカスを奪わない", async () => {
  await openAt("/");
  day("2027-01-14").focus();
  const today = screen.getByRole("button", { name: "今日" });

  fireEvent.keyDown(day("2027-01-14"), { key: "PageDown" });
  today.focus();

  await waitFor(() => expect(month()).toBe("2027年2月"));
  expect(today).toHaveFocus();
  expect(tabStops()).toEqual(["2027-02-14"]);
});

test("次の月を読み終わらなくても移れて、読み終わってもフォーカスは動かない", async () => {
  const { user, routes } = await openAt("/");
  const waiting: (() => void)[] = [];
  routes["GET /api/groups/g1/events"] = () =>
    new Promise<Response>((resolve) =>
      waiting.push(() => resolve(json({ events: [] }))),
    );
  day("2027-01-14").focus();

  await user.keyboard("{PageDown}{PageDown}{PageDown}");
  await expectAt("2027-04-14", "2027年4月");
  expect(screen.getByTestId("month-summary")).toHaveTextContent("予定–件");
  for (const finish of waiting) finish();
  await waitFor(() =>
    expect(screen.getByTestId("month-summary")).toHaveTextContent("予定0件"),
  );
  expect(focused()).toBe("2027-04-14");
});
