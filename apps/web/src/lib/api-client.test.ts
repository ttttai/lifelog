import { healthResponseSchema } from "@lifelog/contract";
import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";
import { ApiError, requestJson } from "./api-client";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function respondWith(body: string | null, status = 200) {
  const fetch = vi.fn<typeof globalThis.fetch>(
    async () => new Response(body, { status }),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const load = () => requestJson("/api/health", { schema: healthResponseSchema });

const failure = () =>
  load().then(
    () => expect.unreachable(),
    (error: unknown) => error as ApiError,
  );

test("形の合うJSONを返す", async () => {
  respondWith(JSON.stringify({ status: "ok", database: "ok" }));
  await expect(load()).resolves.toEqual({ status: "ok", database: "ok" });
});

test("2xx以外はApiErrorにする", async () => {
  respondWith(
    JSON.stringify({ status: "degraded", database: "unavailable" }),
    503,
  );
  const error = await failure();
  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({ status: 503, code: undefined, fields: [] });
});

test("エラーの応答からcodeとfieldsを取り出す", async () => {
  const fields = [{ path: "displayName", message: "入力してください" }];
  respondWith(
    JSON.stringify({ error: { code: "validation_failed", fields } }),
    400,
  );
  expect(await failure()).toMatchObject({
    status: 400,
    code: "validation_failed",
    fields,
  });
});

test("知らないcodeでもApiErrorになる", async () => {
  respondWith(JSON.stringify({ error: { code: "brand_new" } }), 418);
  const error = await failure();
  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({ status: 418, code: "brand_new", fields: [] });
});

test("JSONでないエラーの応答は状態コードを残す", async () => {
  respondWith("<!doctype html>", 502);
  expect(await failure()).toMatchObject({ status: 502, code: undefined });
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
  const error = await failure();
  expect(error).toBeInstanceOf(ApiError);
  expect(error).toHaveProperty("cause", cause);
});

// AbortSignal.timeoutは偽の時計で進められないので、打ち切りはテストから起こす。
function stubTimeout() {
  const controller = new AbortController();
  const timeout = vi
    .spyOn(AbortSignal, "timeout")
    .mockReturnValue(controller.signal);
  const expire = () =>
    controller.abort(new DOMException("timed out", "TimeoutError"));
  return { timeout, expire, signal: controller.signal };
}

const rejectOnAbort = (signal: AbortSignal) =>
  new Promise<never>((_, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    signal.addEventListener("abort", () => reject(signal.reason));
  });

test("10秒応答がなければ打ち切ってApiErrorになる", async () => {
  const { timeout, expire, signal } = stubTimeout();
  vi.stubGlobal("fetch", (_: string, init: RequestInit) =>
    rejectOnAbort(init.signal as AbortSignal),
  );

  const pending = failure();
  expire();

  const error = await pending;
  expect(timeout).toHaveBeenCalledExactlyOnceWith(10_000);
  expect(error).toBeInstanceOf(ApiError);
  expect(error).toHaveProperty("cause", signal.reason);
});

test("本文が10秒で届き終わらなくても打ち切る", async () => {
  const { expire, signal } = stubTimeout();
  vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
    const response = new Response("");
    response.text = () => rejectOnAbort(init.signal as AbortSignal);
    return response;
  });

  const pending = failure();
  await Promise.resolve();
  expire();

  const error = await pending;
  expect(error).toBeInstanceOf(ApiError);
  expect(error).toHaveProperty("cause", signal.reason);
});

test("bodyがあればJSONで送る", async () => {
  const fetch = respondWith(JSON.stringify({ status: "ok", database: "ok" }));

  await requestJson("/api/groups", {
    schema: healthResponseSchema,
    method: "POST",
    body: { name: "a" },
  });

  expect(fetch).toHaveBeenCalledExactlyOnceWith("/api/groups", {
    method: "POST",
    headers: {
      "X-Requested-With": "XMLHttpRequest",
      "Content-Type": "application/json",
    },
    redirect: "manual",
    body: '{"name":"a"}',
    signal: expect.any(AbortSignal),
  });
});

test("本文がなくても、期限切れを401で受け取るためのヘッダーを付け、転送は追わない", async () => {
  const fetch = respondWith(JSON.stringify({ status: "ok", database: "ok" }));

  await load();

  expect(fetch).toHaveBeenCalledExactlyOnceWith("/api/health", {
    method: "GET",
    headers: { "X-Requested-With": "XMLHttpRequest" },
    redirect: "manual",
    signal: expect.any(AbortSignal),
  });
});

test("ほかのサイトへの転送は、ログイン切れとみなす", async () => {
  // Responseでは作れないので、ブラウザが返す形を真似る。
  vi.stubGlobal("fetch", async () => ({
    type: "opaqueredirect",
    ok: false,
    status: 0,
    text: async () => "",
  }));

  const error = await failure();

  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({ status: 401 });
});

test("204は本文を読まない", async () => {
  const response = new Response(null, { status: 204 });
  const text = vi.spyOn(response, "text");
  vi.stubGlobal("fetch", async () => response);

  await expect(
    requestJson("/api/local-login", {
      schema: z.undefined(),
      method: "DELETE",
    }),
  ).resolves.toBeUndefined();
  expect(text).not.toHaveBeenCalled();
});
