import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  json,
  offline,
  sampleEvent,
  sampleGroup,
  stubSession,
} from "../test-api";
import { App } from "./app";

vi.mock("../features/calendar/observe-lanes", () => ({
  observeLanes: (onChange: (lanes: number) => void) => () => onChange(3),
}));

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

const FAILED = "サーバーにつながりません";
const skipRetries = () => act(() => vi.advanceTimersByTimeAsync(10_000));
const returnToTab = () =>
  act(() => {
    window.dispatchEvent(new Event("visibilitychange"));
  });

function renderAt(path: string) {
  window.history.pushState(null, "", path);
  const api = stubSession("user1@example.com", sampleGroup);
  const G = "GET /api/groups/g1";
  const event = sampleEvent({
    id: "trip",
    title: "温泉旅行",
    startDate: "2027-01-22",
    endDate: "2027-01-23",
  });
  api.routes[`${G}/events`] = () => json({ events: [event] });
  api.routes[`${G}/events/trip`] = () => json(event);
  api.routes[`${G}/events/trip/todos`] = () => json({ todos: [] });
  render(<App />);
  const online = { ...api.routes };
  return {
    user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }),
    disconnect: () => {
      for (const route of Object.keys(api.routes)) api.routes[route] = offline;
    },
    connect: () => Object.assign(api.routes, online),
  };
}

test.each([
  ["予定", "/events/trip", "温泉旅行"],
  ["設定", "/settings", "ふたりの家"],
  ["メンバーと招待", "/settings/members", "ふたりの家"],
])(
  "%sを出したまま読み直せなければ伝え、つながれば続けられる",
  async (title, path, content) => {
    const { user, disconnect, connect } = renderAt(path);
    await screen.findByText(content);
    await waitFor(() =>
      expect(screen.queryByText("読み込み中…")).not.toBeInTheDocument(),
    );

    disconnect();
    returnToTab();
    await skipRetries();

    expect(screen.getByRole("alert")).toHaveTextContent(FAILED);
    expect(screen.getByText(content)).toBeVisible();

    connect();
    await user.click(screen.getByRole("button", { name: "もう一度試す" }));

    await waitFor(() =>
      expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole("heading", { level: 1, name: title }),
    ).toHaveFocus();
  },
);

test("1日の詳細を出したまま読み直せなければ、シートの中で伝える", async () => {
  const { user, disconnect, connect } = renderAt("/?day=2027-01-22");
  const sheet = await screen.findByRole("dialog");
  await within(sheet).findByText("温泉旅行");
  await waitFor(() =>
    expect(within(sheet).queryByText("読み込み中…")).not.toBeInTheDocument(),
  );

  disconnect();
  returnToTab();
  await skipRetries();

  expect(within(sheet).getByRole("alert")).toHaveTextContent(FAILED);
  expect(within(sheet).getByText("温泉旅行")).toBeVisible();

  connect();
  await user.click(within(sheet).getByRole("button", { name: "もう一度試す" }));

  await waitFor(() =>
    expect(within(sheet).queryByRole("alert")).not.toBeInTheDocument(),
  );
  expect(sheet).toContainElement(document.activeElement as HTMLElement);
});
