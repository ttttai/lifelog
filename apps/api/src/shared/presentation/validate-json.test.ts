import { Hono } from "hono";
import { expect, test } from "vitest";
import { z } from "zod";
import { handleError } from "./error-response";
import { validateJson } from "./validate-json";

const schema = z.object({
  displayName: z.string().max(20, "20文字以内で入力してください").optional(),
});

const app = new Hono()
  .patch("/", validateJson(schema), (c) => c.json(c.req.valid("json")))
  .onError(handleError);

const send = (body: string, contentType?: string) =>
  app.request("/", {
    method: "PATCH",
    // 文字列の本文には既定でtext/plainが付くので、バイト列で送る。
    body: new TextEncoder().encode(body),
    headers: contentType ? { "Content-Type": contentType } : {},
  });

const invalid = { error: { code: "validation_failed", fields: [] } };

test("正しい入力は検証した値を渡す", async () => {
  const res = await send(
    '{"displayName":"a","extra":1}',
    "application/json; charset=utf-8",
  );

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ displayName: "a" });
});

test("JSONでない本文はvalidation_failed", async () => {
  const res = await send("displayName=a", "application/json");

  expect(res.status).toBe(400);
  expect(await res.json()).toEqual(invalid);
});

test("入力の誤りは項目ごとの理由を返す", async () => {
  const res = await send(
    JSON.stringify({ displayName: "a".repeat(21) }),
    "application/json",
  );

  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({
    error: {
      code: "validation_failed",
      fields: [
        { path: "displayName", message: "20文字以内で入力してください" },
      ],
    },
  });
});

test("本文全体の誤りは項目を返さない", async () => {
  const res = await send("null", "application/json");

  expect(res.status).toBe(400);
  expect(await res.json()).toEqual(invalid);
});

test.each([["text/plain"], ["application/x-www-form-urlencoded"], [undefined]])(
  "Content-Typeがapplication/jsonでない更新は断る: %s",
  async (contentType) => {
    // 検証する側がすべて省略可能でも、空の入力として通さない。
    const res = await send('{"displayName":"a"}', contentType);

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual(invalid);
  },
);
