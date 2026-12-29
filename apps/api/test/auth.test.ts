import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import worker from "../src/index";

const LOCAL = "http://localhost:8787";
const COOKIE = "lifelog_local_user=user1%40example.com";

type Options = {
  method?: string;
  body?: unknown;
  cookie?: string;
  origin?: string;
  // nullは変数そのものがない状態。
  localLogin?: string | null;
};

function send(path: string, options: Options = {}) {
  const { method = "GET", body, cookie, origin = LOCAL } = options;
  const localLogin =
    options.localLogin === undefined ? "enabled" : options.localLogin;
  const headers = new Headers();
  if (body !== undefined) headers.set("Content-Type", "application/json");
  if (cookie) headers.set("Cookie", cookie);
  // index.tsの組み立てを含めて確かめるため、Workerの入口を直接呼ぶ。
  return worker.fetch(
    new Request(`${origin}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    }) as Request<unknown, IncomingRequestCfProperties>,
    localLogin === null ? env : { ...env, LOCAL_LOGIN: localLogin },
    createExecutionContext(),
  );
}

const login = (email: string) =>
  send("/api/local-login", { method: "POST", body: { email } });
const cookieOf = (res: Response) =>
  res.headers.get("Set-Cookie")?.split(";")[0] ?? "";
const countUsers = async () =>
  (await env.DB.prepare("SELECT count(*) AS n FROM users").first("n")) ?? 0;

beforeEach(async () => {
  await env.DB.prepare("DELETE FROM users").run();
});

test("仮ログインの候補は開発用の3人", async () => {
  const res = await send("/api/local-login/users");

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({
    users: [
      { email: "user1@example.com", label: "開発用1" },
      { email: "user2@example.com", label: "開発用2" },
      { email: "user3@example.com", label: "開発用3" },
    ],
  });
});

test.each([LOCAL, "http://127.0.0.1:8787"])(
  "仮ログインするとmeに自分が返る: %s",
  async (origin) => {
    const loggedIn = await send("/api/local-login", {
      method: "POST",
      body: { email: "user1@example.com" },
      origin,
    });
    expect(loggedIn.status).toBe(200);
    expect(loggedIn.headers.get("Set-Cookie")).toBe(
      `${COOKIE}; Path=/api; HttpOnly; SameSite=Lax`,
    );

    const me = await send("/api/me", { cookie: cookieOf(loggedIn), origin });
    expect(me.status).toBe(200);
    expect(await me.json()).toEqual({
      user: { id: expect.any(String), email: "user1@example.com" },
    });
  },
);

test("メールアドレスは小文字にそろえる", async () => {
  const res = await login("User1@Example.COM");

  expect(res.status).toBe(200);
  expect(cookieOf(res)).toBe(COOKIE);
  const stored = await env.DB.prepare(
    "SELECT email,created_at FROM users",
  ).all();
  expect(stored.results).toEqual([
    {
      email: "user1@example.com",
      created_at: expect.stringMatching(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
      ),
    },
  ]);
});

test("ログインしていなければmeは401", async () => {
  const res = await send("/api/me");

  expect(res.status).toBe(401);
  expect(await res.json()).toEqual({ error: { code: "unauthenticated" } });
});

test("候補にないメールアドレスではログインできない", async () => {
  const res = await login("someone@example.com");

  expect(res.status).toBe(400);
  expect(res.headers.get("Set-Cookie")).toBeNull();
  expect(await res.json()).toEqual({
    error: {
      code: "validation_failed",
      fields: [
        { path: "email", message: "開発用のメールアドレスを指定してください" },
      ],
    },
  });
  expect(await countUsers()).toBe(0);
});

test("メールアドレスがない入力は日本語の理由を返す", async () => {
  const res = await send("/api/local-login", { method: "POST", body: {} });

  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({
    error: {
      code: "validation_failed",
      fields: [{ path: "email", message: "メールアドレスを指定してください" }],
    },
  });
});

test.each(["someone%40example.com", "", "%E0%A4%A"])(
  "候補にないCookieは401: %s",
  async (value) => {
    const res = await send("/api/me", {
      cookie: `lifelog_local_user=${value}`,
    });

    expect(res.status).toBe(401);
    expect(await countUsers()).toBe(0);
  },
);

test("ログアウトすると401に戻る", async () => {
  await login("user1@example.com");

  const res = await send("/api/local-login", {
    method: "DELETE",
    cookie: COOKIE,
  });

  expect(res.status).toBe(204);
  expect(res.headers.get("Set-Cookie")).toBe(
    "lifelog_local_user=; Max-Age=0; Path=/api; HttpOnly; SameSite=Lax",
  );
  const me = await send("/api/me", { cookie: cookieOf(res) });
  expect(me.status).toBe(401);
});

describe.each([
  ["LOCAL_LOGINがない", { localLogin: null }],
  ["LOCAL_LOGINがenabledでない", { localLogin: "true" }],
  ["localhost以外", { origin: "http://lifelog.example.com" }],
  ["localhostで始まる別のホスト", { origin: "http://localhost.example.com" }],
])("仮ログインが使えないとき（%s）", (_, options) => {
  test.each([
    ["GET", "/api/local-login/users"],
    ["POST", "/api/local-login"],
    ["DELETE", "/api/local-login"],
  ])("%s %s は404", async (method, path) => {
    const res = await send(path, {
      ...options,
      method,
      body: method === "POST" ? { email: "user1@example.com" } : undefined,
    });

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: "not_found" } });
    expect(res.headers.get("Set-Cookie")).toBeNull();
    expect(await countUsers()).toBe(0);
  });

  test("正しいCookieがあってもmeは401", async () => {
    const res = await send("/api/me", { ...options, cookie: COOKIE });

    expect(res.status).toBe(401);
    expect(await countUsers()).toBe(0);
  });
});

test("同じ人が同時に2回来ても利用者は1件", async () => {
  const responses = await Promise.all([
    send("/api/me", { cookie: COOKIE }),
    send("/api/me", { cookie: COOKIE }),
  ]);

  const bodies = await Promise.all(responses.map((res) => res.json()));
  expect(responses.map((res) => res.status)).toEqual([200, 200]);
  expect(bodies[0]).toEqual(bodies[1]);
  expect(await countUsers()).toBe(1);
});

describe("利用者の問い合わせが失敗したとき", () => {
  const logged: unknown[] = [];

  beforeEach(async () => {
    logged.length = 0;
    vi.spyOn(console, "error").mockImplementation((...args) => {
      logged.push(...args);
    });
    await env.DB.prepare(
      "CREATE TRIGGER fail_users BEFORE INSERT ON users BEGIN SELECT RAISE(ABORT, 'test failure'); END",
    ).run();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await env.DB.prepare("DROP TRIGGER fail_users").run();
  });

  // messageやstack、causeは列挙されないので、自分でたどる。
  const textOf = (value: unknown): string =>
    value instanceof Error
      ? [
          value.message,
          value.stack,
          textOf(value.cause),
          JSON.stringify({ ...value }),
        ].join("\n")
      : String(value);

  test("メールアドレスをログにも応答にも出さない", async () => {
    const res = await login("user1@example.com");

    expect(res.status).toBe(500);
    expect(await res.text()).toBe('{"error":{"code":"internal_error"}}');
    const output = logged.map(textOf).join("\n");
    expect(output).toContain("利用者の読み書きに失敗しました");
    // 原因は調べられるように残す。
    expect(output).toContain("test failure");
    expect(output).not.toMatch(/user1|example\.com/);
  });
});
