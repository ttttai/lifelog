import { render, screen, within } from "@testing-library/react";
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

test("設定に移って戻っても、選んだメンバーと内容のまま", async () => {
  const { user } = renderAt("/?member=m2&view=account-book");
  await findHome();

  await user.click(menuLink("設定"));
  await screen.findByRole("heading", { name: "設定" });
  expect(window.location.search).toBe("?member=m2&view=account-book");
  await user.click(menuLink("カレンダー"));
  await findHome();

  expect(radio("はなこ")).toBeChecked();
  expect(radio("家計簿")).toBeChecked();
});
