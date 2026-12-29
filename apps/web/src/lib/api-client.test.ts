import { healthResponseSchema } from "@lifelog/contract";
import { expect, test, vi } from "vitest";
import { ApiError, fetchJson } from "./api-client";

function respondWith(body: string, status = 200) {
  vi.stubGlobal("fetch", async () => new Response(body, { status }));
}

const load = () => fetchJson("/api/health", healthResponseSchema);

test("形の合うJSONを返す", async () => {
  respondWith(JSON.stringify({ status: "ok", database: "ok" }));
  await expect(load()).resolves.toEqual({ status: "ok", database: "ok" });
});

test("2xx以外はApiErrorにする", async () => {
  respondWith(
    JSON.stringify({ status: "degraded", database: "unavailable" }),
    503,
  );
  await expect(load()).rejects.toThrow(ApiError);
});

test("JSONでない本文はApiErrorにする", async () => {
  respondWith("<!doctype html>");
  await expect(load()).rejects.toThrow(ApiError);
});

test("形の違う応答はApiErrorにする", async () => {
  respondWith(JSON.stringify({ status: "unknown" }));
  await expect(load()).rejects.toThrow(ApiError);
});

test("通信の失敗は原因を残してApiErrorにする", async () => {
  const cause = new TypeError("Failed to fetch");
  vi.stubGlobal("fetch", async () => {
    throw cause;
  });
  const error = await load().catch((thrown: unknown) => thrown);
  expect(error).toBeInstanceOf(ApiError);
  expect(error).toHaveProperty("cause", cause);
});
