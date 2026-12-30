import { env } from "cloudflare:workers";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  type Claims,
  mockAccessCerts,
  sendPublic,
  signToken,
} from "./access-token";
import { LOCAL, send } from "./send";

const UNAUTHENTICATED = { error: { code: "unauthenticated" } };
const countUsers = () =>
  env.DB.prepare("SELECT count(*) AS n FROM users").first("n");

beforeEach(async () => {
  await env.DB.prepare("DELETE FROM users").run();
  mockAccessCerts();
});

afterEach(() => {
  vi.restoreAllMocks();
});

test("Accessの署名のメールアドレスで利用者になる", async () => {
  const token = await signToken({ email: "Someone@Example.com" });

  const res = await sendPublic("/api/me", { access: { token } });

  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({
    user: { email: "someone@example.com" },
  });
  expect(await countUsers()).toBe(1);
});

test.each<[string, Claims]>([
  ["別の鍵の署名", { otherKey: true }],
  ["発行元が違う", { iss: "https://other.cloudflareaccess.com" }],
  ["AUDが違う", { aud: ["other"] }],
  ["AUDがない", { aud: [] }],
  ["期限切れ", { expiresIn: -3600 }],
  ["メールアドレスがない", { email: undefined }],
  ["メールアドレスが空", { email: "" }],
  ["メールアドレスが文字列でない", { email: ["user1@example.com"] }],
])("断る: %s", async (_, claims) => {
  const token = await signToken(claims);

  const res = await sendPublic("/api/me", { access: { token } });

  expect(res.status).toBe(401);
  expect(await res.json()).toEqual(UNAUTHENTICATED);
  expect(res.headers.get("Cache-Control")).toBe("no-store");
  expect(await countUsers()).toBe(0);
});

test.each([undefined, "", "a.b.c", "でたらめ"])(
  "署名として読めなければ断る: %s",
  async (token) => {
    const res = await sendPublic("/api/me", {
      access: { token: token && encodeURIComponent(token) },
    });

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(UNAUTHENTICATED);
  },
);

test.each([
  ["チーム名がない", { teamName: undefined }],
  ["チーム名が空", { teamName: "" }],
  ["チーム名が空白", { teamName: " " }],
  ["チーム名に使えない文字がある", { teamName: "team.cloudflareaccess.com" }],
  ["AUDがない", { aud: undefined }],
  ["AUDが空", { aud: "" }],
  ["AUDが空白", { aud: " \n" }],
])(
  "設定が正しくなければ、正しい署名でもAPIをすべて断る: %s",
  async (_, access) => {
    for (const path of [
      "/api",
      "/api/health",
      "/api/me",
      "/api/local-login/users",
      "/api/groups/x/events",
      "/api/none",
    ]) {
      const res = await sendPublic(path, { access });
      expect(res.status, path).toBe(401);
      expect(await res.json()).toEqual(UNAUTHENTICATED);
    }
  },
);

test("設定の前後の空白と改行は無視する", async () => {
  const res = await sendPublic("/api/me", {
    access: { teamName: " team\n", aud: "test-aud\n" },
  });

  expect(res.status).toBe(200);
});

test("公開した環境でLOCAL_LOGINがあっても、仮ログインは使えない", async () => {
  const cookie = "lifelog_local_user=user1%40example.com";
  const options = { localLogin: "enabled", cookie };

  const unsigned = await sendPublic("/api/me", {
    ...options,
    access: { token: undefined },
  });
  expect(unsigned.status).toBe(401);

  // 署名があれば、Cookieではなく署名の利用者になる。
  const token = await signToken({ email: "user2@example.com" });
  const signed = await sendPublic("/api/me", { ...options, access: { token } });
  expect(await signed.json()).toMatchObject({
    user: { email: "user2@example.com" },
  });

  const login = await sendPublic("/api/local-login", {
    ...options,
    method: "POST",
    body: { email: "user1@example.com" },
  });
  expect(login.status).toBe(404);
  expect(login.headers.get("Set-Cookie")).toBeNull();
});

test("ローカルの仮ログインでは、Accessの署名を見ない", async () => {
  const token = await signToken({ email: "user2@example.com" });

  const res = await send("/api/me", {
    origin: LOCAL,
    cookie: "lifelog_local_user=user1%40example.com",
    access: { teamName: "team", aud: "test-aud", token },
  });

  expect(await res.json()).toMatchObject({
    user: { email: "user1@example.com" },
  });
});

test("鍵の取得は、リクエストのたびには行わない", async () => {
  vi.restoreAllMocks();
  const certs = mockAccessCerts();
  const access = {
    teamName: "team-for-count",
    token: await signToken({
      iss: "https://team-for-count.cloudflareaccess.com",
    }),
  };

  expect((await sendPublic("/api/me", { access })).status).toBe(200);
  expect((await sendPublic("/api/me", { access })).status).toBe(200);

  expect(certs).toHaveBeenCalledTimes(1);
});

test("鍵を取得できなければ、通さずに500を返す", async () => {
  vi.restoreAllMocks();
  mockAccessCerts(503);
  vi.spyOn(console, "error").mockImplementation(() => {});

  const res = await sendPublic("/api/me", {
    access: {
      teamName: "team-without-keys",
      token: await signToken({
        iss: "https://team-without-keys.cloudflareaccess.com",
      }),
    },
  });

  expect(res.status).toBe(500);
  expect(await res.json()).toEqual({ error: { code: "internal_error" } });
  expect(await countUsers()).toBe(0);
});
