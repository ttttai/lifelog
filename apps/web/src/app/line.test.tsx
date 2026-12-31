import type { LineStatusResponse } from "@lifelog/contract";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { apiError, json, sampleGroup, stubSession } from "../test-api";
import { App } from "./app";

const CODE = "LifeLog-ABCDE12345";

afterEach(() => {
  vi.useRealTimers();
});

function renderAt(path: string, status: LineStatusResponse["status"]) {
  window.history.replaceState(null, "", path);
  const line = { status };
  const api = stubSession("user1@example.com", sampleGroup);
  api.routes["GET /api/groups/g1/line"] = () => json(line);
  render(<App />);
  return { ...api, line, user: userEvent.setup() };
}

const button = (name: string) => screen.findByRole("button", { name });

test("サーバーにLINEの設定がなければ、設定に出さない", async () => {
  const { fetch } = renderAt("/settings", "unavailable");
  await screen.findByRole("heading", { name: "設定" });
  await waitFor(() =>
    expect(fetch).toHaveBeenCalledWith(
      "/api/groups/g1/line",
      expect.anything(),
    ),
  );
  expect(screen.queryByText("LINE通知")).not.toBeInTheDocument();
});

test("合言葉を出してコピーし、LINEに送るとつながった画面に替わる", async () => {
  vi.useFakeTimers({
    toFake: ["Date"],
    now: new Date("2027-01-10T12:00:00.000Z"),
  });
  const { fetch, routes, line, user } = renderAt("/settings", "disconnected");
  const statusCalls = () =>
    fetch.mock.calls.filter(([path]) => path === "/api/groups/g1/line").length;
  routes["POST /api/groups/g1/line/code"] = () =>
    json({ code: CODE, expiresAt: "2027-01-10T12:10:00.000Z" }, 201);

  const row = await screen.findByRole("link", { name: /LINE通知/ });
  expect(row).toHaveTextContent("つながっていません");
  await user.click(row);
  await user.click(await button("つなぐ"));

  expect(await screen.findByText(CODE)).toBeVisible();
  expect(screen.getByText("21:10まで")).toBeVisible();
  await user.click(await button("合言葉を送る"));
  expect(await navigator.clipboard.readText()).toBe(CODE);
  expect(screen.getByText("コピーしました")).toBeVisible();

  line.status = "connected";
  expect(
    await screen.findByText(
      "LINEのグループとつながっています",
      {},
      { timeout: 5000 },
    ),
  ).toBeVisible();

  // つながった後は、確かめ続けない。
  const calls = statusCalls();
  await new Promise((resolve) => setTimeout(resolve, 3500));
  expect(statusCalls()).toBe(calls);
}, 15_000);

test("合言葉の期限が切れたら、つながったかを確かめるのをやめる", async () => {
  vi.useFakeTimers({
    toFake: ["Date"],
    now: new Date("2027-01-10T12:00:00.000Z"),
  });
  const { fetch, routes, user } = renderAt("/settings/line", "disconnected");
  routes["POST /api/groups/g1/line/code"] = () =>
    json({ code: CODE, expiresAt: "2027-01-10T12:10:00.000Z" }, 201);
  await user.click(await button("つなぐ"));
  await screen.findByText(CODE);

  vi.setSystemTime(new Date("2027-01-10T12:10:00.000Z"));
  // すでに予約された1回が終わるまで待つ。
  await new Promise((resolve) => setTimeout(resolve, 3500));
  const calls = fetch.mock.calls.length;
  await new Promise((resolve) => setTimeout(resolve, 3500));
  expect(fetch.mock.calls.length).toBe(calls);
}, 15_000);

test("カードを試しに送り、送らなかったときと失敗したときは知らせる", async () => {
  const { routes, user } = renderAt("/settings/line", "connected");
  const path = "POST /api/groups/g1/line/reports";
  routes[path] = (body) =>
    json({ sent: (body as { kind: string }).kind === "weekly" });

  await user.click(await button("毎週のカードを送る"));
  expect(await screen.findByText("送りました")).toBeVisible();
  await user.click(await button("毎朝のカードを送る"));
  expect(
    await screen.findByText(/今日の予定も締切のTodoもないので/),
  ).toBeVisible();

  routes[path] = () => apiError("line_failed", 502);
  await user.click(await button("毎週のカードを送る"));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "LINEに送れませんでした",
  );
  expect(screen.queryByText("送りました")).not.toBeInTheDocument();
});

test("確かめてから、つなぐのをやめる。状態を取り直せなくても画面が替わる", async () => {
  const { routes, user } = renderAt("/settings/line", "connected");
  routes["DELETE /api/groups/g1/line"] = () => {
    routes["GET /api/groups/g1/line"] = () => apiError("internal", 500);
    return new Response(null, { status: 204 });
  };

  await user.click(await button("つなぐのをやめる"));
  await user.click(await button("やめる"));

  expect(await button("つなぐ")).toBeVisible();
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});
