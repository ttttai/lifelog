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

function renderAt(path: string) {
  window.history.replaceState(null, "", path);
  stubSession("user1@example.com", sampleGroup);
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
