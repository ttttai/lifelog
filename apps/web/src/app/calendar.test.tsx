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
import { sampleGroup, stubSession } from "../test-api";
import { findHome } from "../test-home";
import { App } from "./app";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-29T03:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

function renderAt(path: string, group = sampleGroup) {
  window.history.replaceState(null, "", path);
  stubSession("user1@example.com", group);
  render(<App />);
  return { user: userEvent.setup() };
}

const menuLink = (name: string) =>
  within(screen.getByRole("navigation", { name: "メニュー" })).getByRole(
    "link",
    { name },
  );

test("monthがなければ当月を表示し、URLには何も足さない", async () => {
  renderAt("/");

  expect(await findHome()).toHaveTextContent("2026年12月");
  expect(window.location.search).toBe("");
});

test("開いたまま日付が変わると、今日の印と当月が移る", async () => {
  vi.setSystemTime(new Date("2026-12-31T14:59:00Z"));
  renderAt("/");
  expect(await findHome()).toHaveTextContent("2026年12月");
  const marked = () =>
    document
      .querySelector('[aria-current="date"] time')
      ?.getAttribute("datetime");
  expect(marked()).toBe("2026-12-31");

  vi.setSystemTime(new Date("2026-12-31T15:00:00Z"));
  act(() => {
    window.dispatchEvent(new Event("focus"));
  });

  await expectMonth("2027年1月");
  expect(marked()).toBe("2027-01-01");
  expect(window.location.search).toBe("");
});

test("URLのmonthの月を表示する", async () => {
  renderAt("/?month=2026-02");

  expect(await findHome()).toHaveTextContent("2026年2月");
});

test.each(["2026-13", "1999-12", "2100-01", "2026-2", "abc", "2026"])(
  "monthが正しくなければ当月を表示する: %s",
  async (month) => {
    renderAt(`/?month=${month}`);

    expect(await findHome()).toHaveTextContent("2026年12月");
    expect(menuLink("カレンダー")).toHaveAttribute("aria-current", "page");
  },
);

test("設定の下の画面まで移って戻っても、表示していた月のまま", async () => {
  const { user } = renderAt("/?month=2026-02");
  await findHome();

  await user.click(menuLink("設定"));
  await user.click(await screen.findByRole("link", { name: /表示名/ }));
  await user.click(await screen.findByRole("link", { name: "戻る" }));
  await screen.findByRole("heading", { name: "設定" });
  expect(window.location.search).toBe("?month=2026-02");
  await user.click(menuLink("カレンダー"));

  expect(await findHome()).toHaveTextContent("2026年2月");
  expect(menuLink("カレンダー")).toHaveAttribute("aria-current", "page");
});

test("monthがなければ、画面を移ってもURLには足さない", async () => {
  const { user } = renderAt("/");
  await findHome();

  await user.click(menuLink("設定"));
  await screen.findByRole("heading", { name: "設定" });
  expect(window.location.search).toBe("");
  await user.click(menuLink("カレンダー"));
  await findHome();
  expect(window.location.search).toBe("");
});

const radioNames = (group: string) =>
  within(screen.getByRole("group", { name: group }))
    .getAllByRole<HTMLInputElement>("radio")
    .map((radio) => radio.closest("label")?.textContent);
const radio = (name: string) => screen.getByRole("radio", { name });

test("自分が2人目でも、自分、相手の順に並ぶ", async () => {
  renderAt("/", { ...sampleGroup, myMemberId: "m2" });
  await findHome();

  expect(radioNames("表示するメンバー")).toEqual(["全体", "はなこ", "たろう"]);
  expect(radioNames("表示する内容")).toEqual(["予定", "家計簿"]);
  expect(radio("全体")).toBeChecked();
  expect(radio("予定")).toBeChecked();
});

test("相手がいなければ、全体と自分だけになる", async () => {
  renderAt("/", {
    ...sampleGroup,
    members: sampleGroup.members.slice(0, 1),
  });
  await findHome();

  expect(radioNames("表示するメンバー")).toEqual(["全体", "たろう"]);
});

test("知らないmemberは全体として扱う", async () => {
  renderAt("/?member=unknown&view=unknown");
  await findHome();

  expect(radio("全体")).toBeChecked();
  expect(radio("予定")).toBeChecked();
});

test("切り替えても表示中の月は変わらない", async () => {
  const { user } = renderAt("/?month=2026-02");
  await findHome();

  await user.click(radio("はなこ"));
  await user.click(radio("家計簿"));

  expect(await findHome()).toHaveTextContent("2026年2月");
  expect(radio("はなこ")).toBeChecked();
  expect(radio("家計簿")).toBeChecked();
  expect(window.location.search).toBe(
    "?month=2026-02&member=m2&view=account-book",
  );
  expect(screen.getByText("収支")).toBeInTheDocument();

  // 全体と予定は、URLから消す。
  await user.click(radio("全体"));
  await user.click(radio("予定"));
  expect(window.location.search).toBe("?month=2026-02");
  expect(radio("全体")).toBeChecked();
  expect(screen.getByText("未完了のTodo")).toBeInTheDocument();
});

test("切り替えは履歴に積まない", async () => {
  const { user } = renderAt("/");
  await findHome();
  const length = window.history.length;

  await user.click(radio("家計簿"));
  await user.click(radio("はなこ"));

  expect(window.location.search).toContain("member=m2");
  expect(window.history.length).toBe(length);
});

test("矢印キーで選べる", async () => {
  const { user } = renderAt("/");
  await findHome();

  radio("全体").focus();
  await user.keyboard("{ArrowRight}");

  expect(radio("たろう")).toBeChecked();
  expect(radio("たろう")).toHaveFocus();
});

test("設定に移って戻ると、選んだメンバーのまま「予定」に戻る", async () => {
  const { user } = renderAt("/?member=m2&view=account-book");
  await findHome();

  await user.click(menuLink("設定"));
  await screen.findByRole("heading", { name: "設定" });
  expect(window.location.search).toBe("?member=m2");
  await user.click(menuLink("カレンダー"));
  await findHome();

  expect(radio("はなこ")).toBeChecked();
  expect(radio("予定")).toBeChecked();
});

test("「カレンダー」をもう一度押すと、月とメンバーのまま「予定」に戻る", async () => {
  const { user } = renderAt("/?month=2027-02&member=m2&view=account-book");
  await findHome();
  await user.click(menuLink("カレンダー"));

  await waitFor(() => expect(radio("予定")).toBeChecked());
  expect(window.location.search).toBe("?month=2027-02&member=m2");
  // 「戻る」では、押す前の表示に戻る。
  act(() => window.history.back());
  await waitFor(() => expect(radio("家計簿")).toBeChecked());
});

const button = (name: string) => screen.getByRole("button", { name });
const heading = () => screen.getByRole("heading", { level: 1 });
const expectMonth = (label: string) =>
  waitFor(() => expect(heading()).toHaveTextContent(label));

test("矢印で1か月ずつ移動し、「今日」で当月に戻る", async () => {
  const { user } = renderAt("/");
  await findHome();
  const length = window.history.length;

  await user.click(button("前の月"));
  await expectMonth("2026年11月");
  expect(window.location.search).toBe("?month=2026-11");
  await user.click(button("前の月"));
  await expectMonth("2026年10月");
  await user.click(button("次の月"));
  await expectMonth("2026年11月");

  await user.click(button("今日"));
  await expectMonth("2026年12月");
  expect(window.location.search).toBe("");
  // 当月で押しても何も変わらない。
  await user.click(button("今日"));
  expect(heading()).toHaveTextContent("2026年12月");
  expect(window.location.search).toBe("");
  expect(window.history.length).toBe(length);
});

test("12月の次は翌年の1月になり、メンバーと種類は変わらない", async () => {
  const { user } = renderAt("/?member=m2&view=account-book");
  await findHome();

  await user.click(button("次の月"));

  await expectMonth("2027年1月");
  expect(window.location.search).toBe(
    "?member=m2&view=account-book&month=2027-01",
  );
  expect(radio("はなこ")).toBeChecked();
  expect(radio("家計簿")).toBeChecked();
});

test("描き直す前に2回押しても、2か月進む", async () => {
  renderAt("/");
  await findHome();

  fireEvent.click(button("次の月"));
  fireEvent.click(button("次の月"));

  await expectMonth("2027年2月");
});

test("矢印を押してもフォーカスは矢印に残り、新しい月は見出しで読み上げる", async () => {
  const { user } = renderAt("/");
  await findHome();
  expect(heading()).toHaveAttribute("aria-live", "polite");

  await user.click(button("次の月"));
  await expectMonth("2027年1月");

  expect(button("次の月")).toHaveFocus();
});

test.each([
  ["2000-01", "前の月", "次の月"],
  ["2099-12", "次の月", "前の月"],
])(
  "%sでは「%s」を押せないが、フォーカスは移せる",
  async (month, end, other) => {
    const { user } = renderAt(`/?month=${month}`);
    await findHome();

    expect(button(end)).toHaveAttribute("aria-disabled", "true");
    expect(button(end)).toBeEnabled();
    expect(button(other)).toHaveAttribute("aria-disabled", "false");
    await user.click(button(end));

    expect(button(end)).toHaveFocus();
    expect(window.location.search).toBe(`?month=${month}`);
  },
);

// 指の位置を画面の座標で作る。
const finger = (identifier: number, clientX: number, clientY = 300) => ({
  identifier,
  clientX,
  clientY,
});
const calendar = () => screen.getByRole("grid");

function swipe(from: number, to: number) {
  fireEvent.touchStart(calendar(), {
    touches: [finger(1, from)],
    changedTouches: [finger(1, from)],
  });
  fireEvent.touchEnd(calendar(), {
    touches: [],
    changedTouches: [finger(1, to)],
  });
}

test("左へのスワイプで翌月、右へのスワイプで前の月になる", async () => {
  renderAt("/");
  await findHome();

  swipe(300, 200);
  await expectMonth("2027年1月");
  swipe(100, 200);
  await expectMonth("2026年12月");
});

test("画面の左端から始めた指の動きは、ブラウザの「戻る」に任せる", async () => {
  renderAt("/");
  await findHome();

  swipe(10, 200);
  // 同じ向きのスワイプで1回だけ進むことで、左端の動きで移動していないとわかる。
  swipe(300, 400);
  await expectMonth("2026年11月");
});

// 前の指の動きが月を進めていたら、打ち消し合って2026年11月にならない。
async function expectUnmovedUntilNow() {
  swipe(300, 400);
  await expectMonth("2026年11月");
}

test("2本の指を同時に離しても、月が変わらない", async () => {
  renderAt("/");
  await findHome();
  const [first, second] = [finger(1, 300), finger(2, 320, 400)];

  fireEvent.touchStart(calendar(), {
    touches: [first],
    changedTouches: [first],
  });
  fireEvent.touchStart(calendar(), {
    touches: [first, second],
    changedTouches: [second],
  });
  fireEvent.touchEnd(calendar(), {
    touches: [],
    changedTouches: [finger(1, 200), finger(2, 220, 400)],
  });

  await expectUnmovedUntilNow();
});

test("カレンダーの外にも指があるまま離しても、月が変わらない", async () => {
  renderAt("/");
  await findHome();
  // 2本目は見出しなどに置かれたので、カレンダーにはtouchstartが届かない。
  const outside = finger(2, 320, 20);

  fireEvent.touchStart(calendar(), {
    touches: [finger(1, 300)],
    changedTouches: [finger(1, 300)],
  });
  fireEvent.touchEnd(calendar(), {
    touches: [outside],
    changedTouches: [finger(1, 200)],
  });

  await expectUnmovedUntilNow();
});

test("取り消された指の動きでは、月が変わらない", async () => {
  renderAt("/");
  await findHome();

  fireEvent.touchStart(calendar(), {
    touches: [finger(1, 300)],
    changedTouches: [finger(1, 300)],
  });
  fireEvent.touchCancel(calendar(), {
    touches: [],
    changedTouches: [finger(1, 200)],
  });
  fireEvent.touchEnd(calendar(), {
    touches: [],
    changedTouches: [finger(1, 200)],
  });

  await expectUnmovedUntilNow();
});

test.each([
  ["触れたとき", 2, 1],
  ["離したとき", 1, 2],
])("%sに画面を拡大していたら、月が変わらない", async (_, atStart, atEnd) => {
  const viewport = Object.assign(new EventTarget(), { scale: atStart });
  vi.stubGlobal("visualViewport", viewport);
  renderAt("/");
  await findHome();

  fireEvent.touchStart(calendar(), {
    touches: [finger(1, 300)],
    changedTouches: [finger(1, 300)],
  });
  viewport.scale = atEnd;
  fireEvent.touchEnd(calendar(), {
    touches: [],
    changedTouches: [finger(1, 200)],
  });
  // 1との差がわずかなら、拡大していないとみなす。
  viewport.scale = 1.001;

  await expectUnmovedUntilNow();
});

test.each([
  ["矢印", () => fireEvent.click(button("次の月"))],
  ["スワイプ", () => swipe(300, 200)],
])("%sで当月に戻ると、URLのmonthを消す", async (_, moveForward) => {
  renderAt("/?month=2026-11&member=m2");
  await findHome();

  moveForward();

  await expectMonth("2026年12月");
  expect(window.location.search).toBe("?member=m2");
});
