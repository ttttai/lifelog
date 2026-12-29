import { expect, test, vi } from "vitest";
import { createTestApp } from "./create-test-app";
import { send } from "./send";

const COOKIE = "lifelog_local_user=user1%40example.com";

test.each([
  ["成功", 200, () => send("/api/me", { cookie: COOKIE })],
  ["本文のない成功", 204, () => send("/api/local-login", { method: "DELETE" })],
  ["入力の誤り", 400, () => send("/api/local-login", { method: "POST" })],
  ["未ログイン", 401, () => send("/api/me")],
  ["知らないパス", 404, () => send("/api/unknown")],
  ["/api そのもの", 404, () => send("/api")],
  [
    "所属していないグループ",
    404,
    () => send("/api/groups/unknown", { cookie: COOKIE }),
  ],
])("APIの応答は端末に保存させない: %s", async (_, status, request) => {
  const res = await request();

  expect(res.status).toBe(status);
  expect(res.headers.get("Cache-Control")).toBe("no-store");
});

test("失敗した応答も端末に保存させない", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const app = createTestApp({ localLoginEnabled: true });

  const res = await app.request("http://localhost/api/me", {
    headers: { Cookie: COOKIE },
  });
  log.mockRestore();

  expect(res.status).toBe(500);
  expect(res.headers.get("Cache-Control")).toBe("no-store");
});
