import { expect, test, vi } from "vitest";
import { z } from "zod";
import { createApi } from "../../src/lifelog/api";
import { ApiError, LoginRefused, Unreachable } from "../../src/lifelog/errors";
import { apiError, fakeLifelog, GROUP_ID } from "../fake-api";

const url = new URL("https://lifelog.test");
const login = { headers: async () => ({ "cf-access-token": "secret-token" }) };
const anything = z.unknown();

const apiReplying = (reply: () => Response) => {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => reply());
  return { fetch, api: createApi(url, login, fetch) };
};

test("証明を付け、転送に従わずに送る", async () => {
  const { api, fetch } = apiReplying(() => Response.json({ a: 1 }));
  expect(
    await api.send("POST", "/api/x", { b: 2 }, z.object({ a: z.number() })),
  ).toEqual({ a: 1 });
  const [input, init] = fetch.mock.calls[0] ?? [];
  expect(String(input)).toBe("https://lifelog.test/api/x");
  expect(init).toMatchObject({
    method: "POST",
    redirect: "manual",
    body: '{"b":2}',
    headers: {
      "cf-access-token": "secret-token",
      "Content-Type": "application/json",
    },
  });
});

test.each([
  () =>
    new Response("<html>", {
      status: 302,
      headers: { Location: "https://evil.test/" },
    }),
  () => apiError(401, "unauthenticated"),
  () => new Response("<html>", { status: 403 }),
])("証明を断られたら、追いかけずに知らせる", async (reply) => {
  const { api, fetch } = apiReplying(reply);
  await expect(api.get("/api/x", anything)).rejects.toThrow(LoginRefused);
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("項目ごとの誤りを受け取る", async () => {
  const fields = [{ path: "title", message: "予定名を入力してください" }];
  const { api } = apiReplying(() => apiError(400, "validation_failed", fields));
  const error = await api.get("/api/x", anything).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({ code: "validation_failed", fields });
});

test("つながらないときの文に、URLと証明を入れない", async () => {
  const api = createApi(url, login, async () => {
    throw new TypeError("fetch failed https://lifelog.test secret-token");
  });
  const error = await api.get("/api/x", anything).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(Unreachable);
  expect(String(error)).not.toMatch(/lifelog\.test|secret-token/);
});

test.each([
  () => new Response("<html>"),
  () => Response.json({ a: "文字" }),
  () => new Response("error", { status: 500 }),
])("読めない応答は、中身を出さずに知らせる", async (reply) => {
  const { api } = apiReplying(reply);
  const error = await api
    .get("/api/x", z.object({ a: z.number() }))
    .catch((e: unknown) => e);
  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({ code: "internal_error" });
});

test("削除は、本文のない応答を受け取る", async () => {
  const { api } = apiReplying(() => new Response(null, { status: 204 }));
  await expect(api.delete("/api/x")).resolves.toBeUndefined();
});

test("グループのパスは、1回だけ調べる", async () => {
  const fake = fakeLifelog();
  const api = createApi(url, login, fake.fetch);
  expect(await api.groupPath("events")).toBe(`/api/groups/${GROUP_ID}/events`);
  await api.groupPath("todos");
  expect(fake.sent).toHaveLength(1);
});

test("グループに入っていなければ、知らせる", async () => {
  const fake = fakeLifelog({
    "GET /api/me": { user: { id: "u", email: "me@example.com" }, group: null },
  });
  const api = createApi(url, login, fake.fetch);
  await expect(api.groupPath("events")).rejects.toMatchObject({
    code: "no_group",
  });
});
