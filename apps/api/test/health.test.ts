import { exports } from "cloudflare:workers";
import { expect, test } from "vitest";
import { createTestApp } from "./create-test-app";

test("GET /api/health は200とokを返す", async () => {
  const res = await exports.default.fetch("http://localhost/api/health");

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ status: "ok", database: "ok" });
});

test("存在しないAPIはJSONの404を返す", async () => {
  const res = await exports.default.fetch("http://localhost/api/unknown");

  expect(res.status).toBe(404);
  expect(await res.json()).toEqual({ error: { code: "not_found" } });
});

test("DBにつながらなければ503とdegradedを返す", async () => {
  const app = createTestApp({
    database: {
      ping: async () => {
        throw new Error("down");
      },
    },
  });

  const res = await app.request("/api/health");

  expect(res.status).toBe(503);
  expect(await res.json()).toEqual({
    status: "degraded",
    database: "unavailable",
  });
});
