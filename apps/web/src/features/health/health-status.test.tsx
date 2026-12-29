import type { HealthResponse } from "@lifelog/contract";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { HealthStatus } from "./health-status";

afterEach(() => {
  onlineManager.setOnline(true);
});

// retryはあえて既定のままにし、HealthStatus側の設定で待たされないことを確かめる。
function renderStatus(load: () => Promise<HealthResponse>) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <HealthStatus load={load} />
    </QueryClientProvider>,
  );
}

const offline = async (): Promise<HealthResponse> => {
  throw new Error("offline");
};

test("つながったことを表示する", async () => {
  renderStatus(async () => ({ status: "ok", database: "ok" }));
  expect(
    await screen.findByText("APIとデータベースにつながりました"),
  ).toBeVisible();
});

test("つながらないことを表示する", async () => {
  renderStatus(offline);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "サーバーにつながりません",
  );
});

test("確認している間は確認中と表示する", () => {
  renderStatus(() => new Promise(() => {}));
  expect(screen.getByText("接続を確認しています…")).toBeVisible();
});

test("degradedが返ったときは成功の表示を出さず、つながらないと表示する", async () => {
  renderStatus(async () => ({ status: "degraded", database: "unavailable" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "サーバーにつながりません",
  );
  expect(
    screen.queryByText("APIとデータベースにつながりました"),
  ).not.toBeInTheDocument();
});

test("端末がオフラインでも確認中のままにしない", async () => {
  onlineManager.setOnline(false);
  renderStatus(offline);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "サーバーにつながりません",
  );
});
