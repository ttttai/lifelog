import type { YearMonth } from "@lifelog/contract";
import { act, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { sampleGroup } from "../../test-api";
import { CalendarScreen } from "./calendar-screen";

const Screen = ({ month }: { month?: YearMonth }) => (
  <CalendarScreen
    month={month}
    group={sampleGroup}
    onMonthChange={() => {}}
    onMemberChange={() => {}}
    onViewChange={() => {}}
  />
);

beforeEach(() => {
  vi.useFakeTimers();
  // 日本時間の2026-12-29 12:00。
  vi.setSystemTime(new Date("2026-12-29T03:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

const heading = () => screen.getByRole("heading", { level: 1 });
const days = () => [...document.querySelectorAll("time")];
const day = (date: string) => {
  const element = document.querySelector(`time[datetime="${date}"]`);
  if (!element) throw new Error(`マスがありません: ${date}`);
  return element;
};
const marked = () =>
  [...document.querySelectorAll('[aria-current="date"]')].map((element) =>
    element.getAttribute("datetime"),
  );

test("曜日の見出しが日曜から並ぶ表を、月の名前を付けて出す", () => {
  render(<Screen month="2027-01" />);

  expect(heading()).toHaveTextContent("2027年1月");
  const table = screen.getByRole("table", { name: "2027年1月" });
  expect(
    within(table)
      .getAllByRole("columnheader")
      .map((header) => header.textContent),
  ).toEqual(["日", "月", "火", "水", "木", "金", "土"]);
  // 曜日の行と6週。
  expect(within(table).getAllByRole("row")).toHaveLength(7);
});

test("2026年2月も42日分を表示する", () => {
  render(<Screen month="2026-02" />);

  expect(days()).toHaveLength(42);
  expect(days()[0]).toHaveAttribute("datetime", "2026-02-01");
  expect(days()[41]).toHaveAttribute("datetime", "2026-03-14");
});

test("monthがなければ当月を表示する", () => {
  render(<Screen />);

  expect(heading()).toHaveTextContent("2026年12月");
});

test("祝日と日曜は赤、土曜は青、祝日の土曜は赤になる", () => {
  const view = render(<Screen month="2027-01" />);

  // 元日（金）、日曜、成人の日（月）。
  for (const date of ["2027-01-01", "2027-01-03", "2027-01-11"]) {
    expect(day(date)).toHaveClass("text-danger");
  }
  expect(day("2027-01-02")).toHaveClass("text-link");
  expect(day("2027-01-04")).not.toHaveClass("text-danger");
  expect(day("2027-01-04")).not.toHaveClass("text-link");
  // 2028年の元日は土曜。
  view.rerender(<Screen month="2028-01" />);
  expect(day("2028-01-01")).toHaveClass("text-danger");
  expect(day("2028-01-01")).not.toHaveClass("text-link");
});

test("祝日の名前は、読み上げとマスのtitleで伝える", () => {
  render(<Screen month="2027-01" />);

  const cell = day("2027-01-11").closest("td");
  expect(cell).toHaveAttribute("title", "成人の日");
  expect(cell).toHaveTextContent("成人の日");
  expect(day("2027-01-12").closest("td")).not.toHaveAttribute("title");
});

test("前後の月の日付は薄くする", () => {
  render(<Screen month="2027-01" />);

  expect(day("2026-12-31")).toHaveClass("opacity-35");
  expect(day("2027-02-01")).toHaveClass("opacity-35");
  expect(day("2027-01-31")).not.toHaveClass("opacity-35");
});

test("今日の日付にだけ印が付く", () => {
  render(<Screen />);

  expect(marked()).toEqual(["2026-12-29"]);
  expect(day("2026-12-29")).toHaveClass("bg-ink", "text-white");
  expect(day("2026-12-28")).not.toHaveClass("bg-ink");
});

test.each([
  ["タブの表示", () => document.dispatchEvent(new Event("visibilitychange"))],
  ["ウィンドウの選択", () => window.dispatchEvent(new Event("focus"))],
])("画面に戻ったとき、日付が変わっていれば印が移る: %s", (_, comeBack) => {
  render(<Screen />);

  // タイマーは進めずに、時計だけを進める。端末が眠っていた状態にあたる。
  vi.setSystemTime(new Date("2026-12-30T03:00:00Z"));
  expect(marked()).toEqual(["2026-12-29"]);
  act(() => {
    comeBack();
  });

  expect(marked()).toEqual(["2026-12-30"]);
});

test("開いたまま日本時間の0時を過ぎると、印と当月が移る", () => {
  vi.setSystemTime(new Date("2026-12-31T14:59:00Z"));
  render(<Screen />);
  expect(marked()).toEqual(["2026-12-31"]);

  act(() => {
    vi.advanceTimersByTime(60_000);
  });
  expect(marked()).toEqual(["2027-01-01"]);
  expect(heading()).toHaveTextContent("2027年1月");

  // 次の日の0時にも移る。
  act(() => {
    vi.advanceTimersByTime(24 * 60 * 60 * 1000);
  });
  expect(marked()).toEqual(["2027-01-02"]);
});

test("画面を閉じると、タイマーを残さない", () => {
  const view = render(<Screen />);
  view.unmount();

  expect(vi.getTimerCount()).toBe(0);
});
