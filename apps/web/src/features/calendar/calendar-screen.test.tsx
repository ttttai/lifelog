import type { YearMonth } from "@lifelog/contract";
import {
  createRootRoute,
  createRouter,
  RouterContextProvider,
} from "@tanstack/react-router";
import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { sampleGroup } from "../../test-api";
import { CalendarScreen } from "./calendar-screen";

const router = createRouter({ routeTree: createRootRoute() });

const Screen = ({ month = "2026-12" }: { month?: YearMonth }) => (
  // 見出しの行に、検索へのリンクがある。
  <RouterContextProvider router={router}>
    <CalendarScreen
      month={month}
      today="2026-12-29"
      items={[]}
      events={0}
      group={sampleGroup}
      onMonthChange={() => {}}
      onDayPress={() => {}}
      onMemberChange={() => {}}
      onViewChange={() => {}}
    />
  </RouterContextProvider>
);

const heading = () => screen.getByRole("heading", { level: 1 });
const days = () => [...document.querySelectorAll("time")];
const day = (date: string) => {
  const element = document.querySelector(`time[datetime="${date}"]`);
  if (!element) throw new Error(`マスがありません: ${date}`);
  return element;
};
const marked = () =>
  [...document.querySelectorAll('[aria-current="date"]')].map((element) =>
    element.querySelector("time")?.getAttribute("datetime"),
  );

test("曜日の見出しが日曜から並ぶ表を、月の名前を付けて出す", () => {
  render(<Screen month="2027-01" />);

  expect(heading()).toHaveTextContent("2027年1月");
  const table = screen.getByRole("grid", { name: "2027年1月" });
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
  expect(
    within(cell as HTMLElement).getByRole("button", {
      name: "1月11日 月曜日、成人の日",
    }),
  ).toBeInTheDocument();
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
