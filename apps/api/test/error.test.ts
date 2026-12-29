import { expect, test } from "vitest";
import { AppError } from "../src/shared/application/app-error";
import { createTestApp } from "./create-test-app";

test("アプリで起きたエラーは決めた形で返る", async () => {
  const app = createTestApp();
  app.get("/api/failing", () => {
    throw new AppError("group_full");
  });

  const res = await app.request("/api/failing");

  expect(res.status).toBe(409);
  expect(await res.json()).toEqual({ error: { code: "group_full" } });
});
