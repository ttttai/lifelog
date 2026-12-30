import { expect, test, vi } from "vitest";
import { type ExportApi, findExport, startExport } from "./export-database";

const SIGNED_URL =
  "https://dump.example.com/file.sql?signature=secret-signature";

function api(respond: () => Response | Promise<Response>) {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => respond());
  const value: ExportApi = {
    accountId: "test-account",
    databaseId: "test-database",
    token: "secret-token",
    fetch,
  };
  return { value, fetch };
}

function sentRequest(fetch: ReturnType<typeof api>["fetch"]) {
  const [url, init] = fetch.mock.calls[0] ?? [];
  return {
    url,
    method: init?.method,
    authorization: new Headers(init?.headers).get("Authorization"),
    body: JSON.parse(String(init?.body)),
  };
}

async function errorText(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    // Workflowsの管理画面には、messageだけでなくcauseも残ることがある。
    return `${error} ${(error as Error).stack} ${String((error as Error).cause)}`;
  }
  throw new Error("例外を投げませんでした");
}

test("書き出しを始め、ブックマークを返す", async () => {
  const { value, fetch } = api(() =>
    Response.json({ success: true, result: { at_bookmark: "bookmark-1" } }),
  );
  expect(await startExport(value)).toBe("bookmark-1");
  expect(sentRequest(fetch)).toEqual({
    url: "https://api.cloudflare.com/client/v4/accounts/test-account/d1/database/test-database/export",
    method: "POST",
    authorization: "Bearer secret-token",
    body: { output_format: "polling" },
  });
});

test("ブックマークで、書き出したファイルのURLを調べる", async () => {
  const { value, fetch } = api(() =>
    Response.json({
      success: true,
      result: { status: "complete", result: { signed_url: SIGNED_URL } },
    }),
  );
  expect(await findExport(value, "bookmark-1")).toEqual({ url: SIGNED_URL });
  expect(sentRequest(fetch).body).toEqual({
    output_format: "polling",
    current_bookmark: "bookmark-1",
  });
});

test("URLがresultの直下にある応答も読める", async () => {
  const { value } = api(() =>
    Response.json({ success: true, result: { signed_url: SIGNED_URL } }),
  );
  expect(await findExport(value, "bookmark-1")).toEqual({ url: SIGNED_URL });
});

test.each([
  ["ブックマークがない", () => Response.json({ success: true, result: {} })],
  ["resultがない", () => Response.json({ success: false })],
  ["権限がない", () => Response.json({ success: false }, { status: 403 })],
  ["JSONではない", () => new Response("<html>", { status: 502 })],
])("始められなければ例外を投げる: %s", async (_, respond) => {
  await expect(startExport(api(respond).value)).rejects.toThrow();
});

test("書き出しが終わっていなければ、やり直せるように例外を投げる", async () => {
  const { value } = api(() =>
    Response.json({ success: true, result: { status: "active" } }),
  );
  await expect(findExport(value, "bookmark-1")).rejects.toThrow(
    "書き出しが終わっていません",
  );
});

test("書き出しに失敗したことが、終わっていないときと区別できる", async () => {
  const { value } = api(() =>
    Response.json({ success: true, result: { status: "error" } }),
  );
  await expect(findExport(value, "bookmark-1")).rejects.toThrow(
    "書き出しに失敗しました",
  );
});

test("失敗したときの状態コードを残す", async () => {
  const { value } = api(() => Response.json({}, { status: 403 }));
  expect(await errorText(startExport(value))).toContain("403");
});

test.each([
  ["通信の失敗", () => Promise.reject(new Error(`secret-token ${SIGNED_URL}`))],
  [
    "APIのエラーの文",
    () =>
      Response.json(
        { errors: [{ message: `secret-token ${SIGNED_URL}` }] },
        { status: 400 },
      ),
  ],
])("例外に、トークンとファイルのURLを含めない: %s", async (_, respond) => {
  for (const run of [
    startExport(api(respond).value),
    findExport(api(respond).value, "bookmark-1"),
  ]) {
    expect(await errorText(run)).not.toContain("secret");
  }
});
