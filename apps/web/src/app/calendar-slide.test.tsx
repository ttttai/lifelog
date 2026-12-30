import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  json,
  sampleEntry,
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

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-14T03:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

// 2月の表だけに出る日と、1月の表だけに出る日の予定。
const events = [
  sampleEvent({
    id: "e1",
    title: "二月の旅行",
    startDate: "2027-02-17",
    endDate: "2027-02-17",
    memberId: "m1",
  }),
  sampleEvent({
    id: "e2",
    title: "一月の会議",
    startDate: "2027-01-13",
    endDate: "2027-01-13",
    memberId: "m1",
  }),
];

const entries = [
  sampleEntry({ date: "2027-01-13", amount: 1200 }),
  sampleEntry({
    source: { type: "transaction", id: "february" },
    date: "2027-02-17",
    amount: 3400,
  }),
];

async function openAt(path: string) {
  window.history.replaceState(null, "", path);
  const api = stubSession("user1@example.com", sampleGroup);
  api.routes["GET /api/groups/g1/events"] = () => json({ events });
  api.routes["GET /api/groups/g1/account-book"] = (_, url) => {
    const [from = "", to = ""] = ["from", "to"].map((key) =>
      url.searchParams.get(key),
    ) as string[];
    return json({
      entries: entries.filter(({ date }) => date >= from && date <= to),
    });
  };
  render(<App />);
  await findHome();
  return api;
}

const grid = () => screen.getByRole("grid");
const touch = (
  type: "touchStart" | "touchMove" | "touchEnd",
  clientX: number,
  clientY = 300,
) => {
  const fingers = [{ identifier: 1, clientX, clientY }];
  return fireEvent[type](grid(), {
    touches: type === "touchEnd" ? [] : fingers,
    changedTouches: fingers,
  });
};
const month = () => screen.getByRole("heading", { level: 1 }).textContent;
// 指に付いて動く、今の月と前後の月の表を囲む要素。
const track = () => grid().parentElement?.parentElement as HTMLElement;
const neighbors = () =>
  [...track().querySelectorAll("[inert] caption")].map(
    (caption) => caption.textContent,
  );
// jsdomにはアニメーションがないので、終わったことを知らせる。
const finish = () =>
  fireEvent(track(), new Event("webkitAnimationEnd", { bubbles: true }));
const bars = () =>
  screen.queryAllByTestId("calendar-bar").map((bar) => bar.textContent);

test("横に動かすと表が指に付いて動き、隣の月の予定が見える", async () => {
  await openAt("/");
  await waitFor(() => expect(bars()).toEqual(["一月の会議"]));
  expect(neighbors()).toEqual([]);

  touch("touchStart", 300);
  touch("touchMove", 290);
  touch("touchMove", 210);

  expect(track().style.transform).toBe("translateX(calc(0% - 80px))");
  expect(neighbors()).toEqual(["2026年12月", "2027年2月"]);
  expect(bars()).toEqual(["一月の会議", "二月の旅行"]);
  // 離すまでは、月を変えない。
  expect(month()).toBe("2027年1月");

  // 日付を開かないように、clickを起こさせない。
  expect(touch("touchEnd", 210)).toBe(false);
  await waitFor(() => expect(month()).toBe("2027年2月"));
  // 隣にあった位置から動き始める。
  expect(track().style.getPropertyValue("--slide-from")).toBe(
    "translateX(calc(100% + -80px))",
  );
  finish();
  expect(track().style.transform).toBe("");
  expect(neighbors()).toEqual([]);
});

test("隣の月の予定も、選んだメンバーで絞る", async () => {
  await openAt("/?member=m2");

  touch("touchStart", 300);
  touch("touchMove", 210);

  expect(neighbors()).toHaveLength(2);
  expect(bars()).toEqual([]);
});

test("家計簿では、隣の月の金額が見え、予定は見えない", async () => {
  await openAt("/?view=account-book");
  const amounts = () =>
    screen
      .queryAllByTestId("calendar-amount")
      .map(({ textContent }) => textContent);
  await waitFor(() => expect(amounts()).toEqual(["1,200"]));

  touch("touchStart", 300);
  touch("touchMove", 210);

  await waitFor(() => expect(amounts()).toEqual(["1,200", "3,400"]));
  expect(bars()).toEqual([]);
});

test("予定の表示で触れた後に切り替えても、隣の月の金額が見える", async () => {
  await openAt("/");
  touch("touchStart", 300);
  touch("touchEnd", 300);

  fireEvent.click(screen.getByRole("radio", { name: "家計簿" }));
  touch("touchStart", 300);
  touch("touchMove", 210);

  await waitFor(() =>
    expect(
      screen
        .queryAllByTestId("calendar-amount")
        .map(({ textContent }) => textContent),
    ).toEqual(["1,200", "3,400"]),
  );
});

test("先に読んだ隣の月は、触れても読み直さない", async () => {
  const api = await openAt("/");
  await waitFor(() => expect(bars()).toEqual(["一月の会議"]));
  const count = api.fetch.mock.calls.length;

  touch("touchStart", 300);
  touch("touchMove", 210);
  await waitFor(() => expect(bars()).toContain("二月の旅行"));

  expect(api.fetch).toHaveBeenCalledTimes(count);
});

test("動いている間に元の月へ戻しても、表がずれたまま残らない", async () => {
  await openAt("/");
  touch("touchStart", 300);
  touch("touchMove", 210);
  touch("touchEnd", 210);
  await waitFor(() => expect(month()).toBe("2027年2月"));

  fireEvent.click(screen.getByRole("button", { name: "前の月" }));
  await waitFor(() => expect(month()).toBe("2027年1月"));

  expect(track()).toHaveClass("animate-slide-back");
  finish();
  expect(track().style.transform).toBe("");
});

test("最初に大きく動いても、見えている向きの月へ移る", async () => {
  await openAt("/");
  touch("touchStart", 300);
  touch("touchMove", 200);
  expect(track().style.transform).toBe("translateX(calc(0% - 90px))");

  touch("touchMove", 240);
  expect(track().style.transform).toBe("translateX(calc(0% - 50px))");
  touch("touchEnd", 240);
  await waitFor(() => expect(month()).toBe("2027年2月"));
});

test("動かした距離が足りなければ、元の月に戻る", async () => {
  await openAt("/");

  touch("touchStart", 300);
  touch("touchMove", 290);
  touch("touchMove", 260);
  expect(touch("touchEnd", 260)).toBe(false);

  expect(track()).toHaveClass("animate-slide-back");
  expect(track().style.getPropertyValue("--slide-from")).toBe(
    "translateX(calc(0% + -30px))",
  );
  finish();
  expect(track().style.transform).toBe("");
  expect(month()).toBe("2027年1月");
});

test("ずれている間にclickが届いても、日付を開かない", async () => {
  await openAt("/");
  const press = () =>
    fireEvent.click(screen.getByRole("button", { name: /^1月14日/ }));

  touch("touchStart", 300);
  touch("touchMove", 290);
  touch("touchMove", 260);
  press();
  touch("touchEnd", 260);
  press();
  expect(window.location.search).toBe("");

  finish();
  press();
  expect(await screen.findByRole("dialog")).toBeInTheDocument();
});

test("縦に動き始めたら、その後に横へ動かしても付いて動かない", async () => {
  await openAt("/");

  touch("touchStart", 300);
  touch("touchMove", 300, 320);
  touch("touchMove", 200, 320);

  expect(track().style.transform).toBe("");
  touch("touchEnd", 200, 320);
  expect(neighbors()).toEqual([]);
  expect(month()).toBe("2027年1月");
});

test("タップでは動かず、clickも止めない", async () => {
  await openAt("/");

  touch("touchStart", 300);
  touch("touchMove", 304);
  expect(touch("touchEnd", 304)).toBe(true);

  expect(track().style.transform).toBe("");
  expect(neighbors()).toEqual([]);
});

test("表示できる端の月では、その先へ動かない", async () => {
  await openAt("/?month=2099-12");

  touch("touchStart", 300);
  touch("touchMove", 290);
  touch("touchMove", 150);

  expect(neighbors()).toEqual(["2099年11月"]);
  expect(track().style.transform).toBe("translateX(calc(0% + 0px))");
  touch("touchEnd", 150);
  expect(month()).toBe("2099年12月");
});
