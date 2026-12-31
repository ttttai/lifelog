import {
  createExecutionContext,
  createScheduledController,
} from "cloudflare:test";
import { env } from "cloudflare:workers";
import type { Group, LineCodeResponse } from "@lifelog/contract";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import worker from "../src/index";

const USER1 = "lifelog_local_user=user1%40example.com";
const USER2 = "lifelog_local_user=user2%40example.com";
const SECRET = "test-channel-secret";
const APP_URL = "http://localhost:8787";

// 2027-01-10は日曜。日本時間の21時。
const SUNDAY_NIGHT = "2027-01-10T12:00:00.000Z";
// 日本時間の1月12日（火）7時。
const TUESDAY_MORNING = "2027-01-11T22:00:00.000Z";

type Sent = { path: string; body: Record<string, unknown> };
let sent: Sent[];
let lineStatus: (body: Record<string, unknown>) => number;
let log: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  for (const table of [
    "line_links",
    "transaction_shares",
    "transactions",
    "todos",
    "categories",
    "memberships",
    "groups",
    "users",
  ]) {
    await env.DB.prepare(`DELETE FROM ${table}`).run();
  }
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(SUNDAY_NIGHT) });
  sent = [];
  lineStatus = () => 200;
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    expect(url.origin).toBe("https://api.line.me");
    const body = JSON.parse(String(init?.body));
    sent.push({ path: url.pathname, body });
    return new Response("{}", { status: lineStatus(body) });
  });
  log = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const lineEnv = {
  ...env,
  LOCAL_LOGIN: "enabled",
  LINE_CHANNEL_SECRET: SECRET,
  LINE_CHANNEL_ACCESS_TOKEN: "test-token",
};

const request = (path: string, init: RequestInit = {}, bindings = lineEnv) =>
  worker.fetch(
    new Request(`${APP_URL}${path}`, init) as Request<
      unknown,
      IncomingRequestCfProperties
    >,
    bindings,
    createExecutionContext(),
  );

const api = (
  method: string,
  path: string,
  { cookie = USER1, body }: { cookie?: string; body?: unknown } = {},
) =>
  request(path, {
    method,
    headers: {
      Cookie: cookie,
      ...(body !== undefined && { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const createGroup = async (cookie = USER1, displayName = "たろう") => {
  const res = await api("POST", "/api/groups", {
    cookie,
    body: { name: "家", displayName },
  });
  expect(res.status).toBe(201);
  return res.json<Group>();
};

const issueCode = async (group: Group, cookie = USER1) => {
  const res = await api("POST", `/api/groups/${group.id}/line/code`, {
    cookie,
    body: {},
  });
  expect(res.status).toBe(201);
  return (await res.json<LineCodeResponse>()).code;
};

const statusOf = async (group: Group, cookie = USER1) =>
  (await api("GET", `/api/groups/${group.id}/line`, { cookie })).json();

const sign = async (body: string, secret = SECRET) => {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const bytes = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(body),
  );
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
};

const webhook = async (events: unknown[]) => {
  const body = JSON.stringify({ destination: "bot", events });
  const res = await request("/api/line/webhook", {
    method: "POST",
    headers: { "x-line-signature": await sign(body) },
    body,
  });
  expect(res.status).toBe(200);
};

const say = (text: string, source: object = lineGroup("line-1")) =>
  webhook([
    {
      type: "message",
      replyToken: "reply-1",
      source,
      message: { type: "text", id: "1", text },
    },
  ]);
const lineGroup = (groupId: string) => ({ type: "group", groupId });

const connect = async (group: Group, lineGroupId = "line-1", cookie = USER1) =>
  say(await issueCode(group, cookie), lineGroup(lineGroupId));

const runCron = async (at: string) => {
  vi.setSystemTime(new Date(at));
  sent = [];
  await worker.scheduled(
    createScheduledController({ scheduledTime: new Date(at) }),
    lineEnv,
  );
};

const save = async (group: Group, path: string, body: object) => {
  const res = await api("POST", `/api/groups/${group.id}/${path}`, {
    body: { id: crypto.randomUUID(), ...body },
  });
  expect(res.status).toBe(201);
};

const saveTodo = (group: Group, title: string, dueDate: string) =>
  save(group, "todos", {
    title,
    dueDate,
    memberId: null,
    eventId: null,
    note: null,
  });

test("署名がないか違うリクエストは、401で断る", async () => {
  const group = await createGroup();
  const body = JSON.stringify({
    events: [
      {
        type: "message",
        replyToken: "r",
        source: lineGroup("line-1"),
        message: { type: "text", text: await issueCode(group) },
      },
    ],
  });
  const post = (signature?: string, bindings = lineEnv) =>
    request(
      "/api/line/webhook",
      {
        method: "POST",
        headers: signature ? { "x-line-signature": signature } : {},
        body,
      },
      bindings,
    );

  expect((await post()).status).toBe(401);
  expect((await post("not base64!")).status).toBe(401);
  expect((await post(await sign(`${body} `))).status).toBe(401);
  expect((await post(await sign(body, "ほかの鍵"))).status).toBe(401);
  // 鍵がないときに、空の鍵の署名を通さない。
  expect(
    (await post(await sign(body), { ...lineEnv, LINE_CHANNEL_SECRET: "" }))
      .status,
  ).toBe(401);
  expect(await statusOf(group)).toEqual({ status: "disconnected" });
});

test("受け口のほかは、ログインしていなければ断る", async () => {
  const group = await createGroup();
  const bindings = { ...lineEnv, LOCAL_LOGIN: "" };
  for (const path of [
    `/api/groups/${group.id}/line`,
    "/api/line",
    "/api/line/webhook/other",
  ]) {
    expect((await request(path, {}, bindings)).status, path).toBe(401);
  }
});

test("合言葉を送ったグループとつながり、返事をする", async () => {
  const group = await createGroup();
  expect(await statusOf(group)).toEqual({ status: "disconnected" });

  await say(`${await issueCode(group)}\n`);

  expect(await statusOf(group)).toEqual({ status: "connected" });
  expect(sent).toEqual([
    {
      path: "/v2/bot/message/reply",
      body: {
        replyToken: "reply-1",
        messages: [
          {
            type: "text",
            text: "LifeLogとつながりました。毎週日曜の21時と、毎朝7時にお知らせします。",
          },
        ],
      },
    },
  ]);
});

test("返事を送れなくても、つながりは残し、残りのイベントも受け取る", async () => {
  const group = await createGroup();
  await connect(group);
  const other = await createGroup(USER2, "はなこ");
  lineStatus = () => 500;

  await webhook([
    {
      type: "message",
      replyToken: "reply-1",
      source: lineGroup("line-2"),
      message: { type: "text", text: await issueCode(other, USER2) },
    },
    { type: "leave", source: lineGroup("line-1") },
  ]);

  expect(await statusOf(other, USER2)).toEqual({ status: "connected" });
  expect(await statusOf(group)).toEqual({ status: "disconnected" });
});

test("合言葉は10分で切れ、1回しか使えず、出し直すと前のものは使えない", async () => {
  const group = await createGroup();
  const old = await issueCode(group);
  const code = await issueCode(group);
  await say(old);
  expect(await statusOf(group)).toEqual({ status: "disconnected" });

  vi.setSystemTime(new Date("2027-01-10T12:10:00.000Z"));
  await say(code);
  expect(await statusOf(group)).toEqual({ status: "disconnected" });
  expect(JSON.stringify(sent.at(-1))).toContain("この合言葉は使えません");

  const next = await issueCode(group);
  await say(next);
  await say(next, lineGroup("line-2"));
  await runCron(SUNDAY_NIGHT);
  expect(sent.map(({ body }) => body.to)).toEqual(["line-1"]);
});

test("個人のトーク、ふつうの会話、知らないイベントには、何もしない", async () => {
  const group = await createGroup();
  await say(await issueCode(group), { type: "user", userId: "u1" });
  await say("今日の夕食どうする？");
  await webhook([]);
  await webhook([{ type: "join", source: lineGroup("line-1") }, null]);

  expect(sent).toEqual([]);
  expect(await statusOf(group)).toEqual({ status: "disconnected" });
});

test("LINEのグループは、後からつないだ方に替わる", async () => {
  const first = await createGroup();
  const second = await createGroup(USER2, "はなこ");
  await connect(first);
  await connect(second, "line-1", USER2);

  expect(await statusOf(first)).toEqual({ status: "disconnected" });
  expect(await statusOf(second, USER2)).toEqual({ status: "connected" });
});

test("つなぐのをやめるか、公式アカウントが外れると、送らない", async () => {
  const group = await createGroup();
  await connect(group);
  expect(
    (await api("DELETE", `/api/groups/${group.id}/line`, { body: {} })).status,
  ).toBe(204);
  await runCron(SUNDAY_NIGHT);
  expect(sent).toEqual([]);

  await connect(group);
  await webhook([{ type: "leave", source: lineGroup("line-1") }]);
  expect(await statusOf(group)).toEqual({ status: "disconnected" });
});

test("日曜の21時に、つながっているグループだけに毎週のカードを送る", async () => {
  const group = await createGroup();
  const { categories } = await (
    await api("GET", `/api/groups/${group.id}/categories?kind=expense`)
  ).json<{ categories: { id: string; name: string }[] }>();
  const expense = (amount: number, date: string) =>
    save(group, "transactions", {
      kind: "expense",
      amount,
      date,
      categoryId: categories[0]?.id,
      split: { method: "single", memberId: group.myMemberId },
      note: null,
    });
  await expense(1000, "2027-01-03");
  await expense(3000, "2027-01-04");
  await saveTodo(group, "来週の振込", "2027-01-17");
  await saveTodo(group, "再来週の振込", "2027-01-18");
  await connect(group);
  // つながっていないグループの記録は、どこにも送らない。
  await createGroup(USER2, "はなこ");

  await runCron(SUNDAY_NIGHT);

  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({
    path: "/v2/bot/message/push",
    body: {
      to: "line-1",
      messages: [{ type: "flex", altText: "今週の支出 ￥3,000（↑ ￥2,000）" }],
    },
  });
  const card = JSON.stringify(sent[0]);
  expect(card).toContain("来週の振込");
  expect(card).not.toContain("再来週の振込");
  expect(card).toContain(`${APP_URL}/?openExternalBrowser=1`);
});

test("毎朝7時に今日のカードを送り、載せるものがない日は送らない", async () => {
  const group = await createGroup();
  await saveTodo(group, "振込", "2027-01-12");
  await connect(group);

  await runCron(TUESDAY_MORNING);
  expect(sent.map(({ body }) => body.messages)).toEqual([
    [expect.objectContaining({ altText: "1月12日(火) 締切のTodo1件" })],
  ]);

  await runCron("2027-01-12T22:00:00.000Z");
  expect(sent).toEqual([]);
});

test("1つのグループで失敗しても、ほかのグループには送る", async () => {
  await connect(await createGroup());
  await connect(await createGroup(USER2, "はなこ"), "line-2", USER2);
  let count = 0;
  lineStatus = () => (++count === 1 ? 429 : 200);

  await runCron(SUNDAY_NIGHT);

  expect(sent.map(({ body }) => body.to).toSorted()).toEqual([
    "line-1",
    "line-2",
  ]);
  expect(log).toHaveBeenCalledWith("LINEに送れませんでした（HTTP 429）");
});

test("設定の画面から試しに送り、失敗したらわかる", async () => {
  const group = await createGroup();
  const send = (kind: string) =>
    api("POST", `/api/groups/${group.id}/line/reports`, { body: { kind } });
  expect((await send("weekly")).status).toBe(404);

  await connect(group);
  expect(await (await send("weekly")).json()).toEqual({ sent: true });
  expect(await (await send("daily")).json()).toEqual({ sent: false });

  lineStatus = () => 401;
  const failed = await send("weekly");
  expect(failed.status).toBe(502);
  expect(await failed.json()).toEqual({ error: { code: "line_failed" } });
});

test("LINEの設定がなければ、使えないと返し、何も送らない", async () => {
  const group = await createGroup();
  await connect(group);
  sent = [];
  const bindings = { ...lineEnv, LINE_CHANNEL_ACCESS_TOKEN: "" };

  const res = await request(
    `/api/groups/${group.id}/line`,
    { headers: { Cookie: USER1 } },
    bindings,
  );
  expect(await res.json()).toEqual({ status: "unavailable" });
  await worker.scheduled(createScheduledController(), bindings);
  expect(sent).toEqual([]);
});
