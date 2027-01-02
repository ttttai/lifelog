import {
  createExecutionContext,
  createScheduledController,
} from "cloudflare:test";
import { env } from "cloudflare:workers";
import type { Group } from "@lifelog/contract";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import worker from "../src/index";

const USER1 = "lifelog_local_user=user1%40example.com";
const USER2 = "lifelog_local_user=user2%40example.com";
const APP_URL = "https://lifelog.example.com";

// 2027-01-10は日曜。日本時間の21時。
const SUNDAY_NIGHT = "2027-01-10T12:00:00.000Z";
// 日本時間の1月12日（火）7時。
const TUESDAY_MORNING = "2027-01-11T22:00:00.000Z";

type Sent = {
  path: string;
  token: string | null;
  body: Record<string, unknown>;
};
let sent: Sent[];
let lineStatus: number;
let log: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  for (const table of [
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
  lineStatus = 200;
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    expect(url.origin).toBe("https://api.line.me");
    sent.push({
      path: url.pathname,
      token: new Headers(init?.headers).get("Authorization"),
      body: JSON.parse(String(init?.body)),
    });
    return new Response("{}", { status: lineStatus });
  });
  log = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const request = (path: string, init: RequestInit) =>
  worker.fetch(
    new Request(`http://localhost:8787${path}`, init) as Request<
      unknown,
      IncomingRequestCfProperties
    >,
    { ...env, LOCAL_LOGIN: "enabled" },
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

const lineEnvOf = (group: Group) => ({
  ...env,
  APP_URL,
  LIFELOG_GROUP_ID: group.id,
  LINE_CHANNEL_ACCESS_TOKEN: "test-token",
  LINE_GROUP_ID: "line-1",
});

const runCron = async (at: string, bindings: object) => {
  vi.setSystemTime(new Date(at));
  await worker.scheduled(
    createScheduledController({ scheduledTime: new Date(at) }),
    bindings as typeof env,
  );
};

const save = async (
  group: Group,
  path: string,
  body: object,
  cookie = USER1,
) => {
  const res = await api("POST", `/api/groups/${group.id}/${path}`, {
    cookie,
    body: { id: crypto.randomUUID(), ...body },
  });
  expect(res.status).toBe(201);
};

const saveTodo = (
  group: Group,
  title: string,
  dueDate: string,
  cookie = USER1,
) =>
  save(
    group,
    "todos",
    {
      title,
      dueDate,
      memberId: null,
      eventId: null,
      note: null,
    },
    cookie,
  );

test("日曜の21時に、決めたグループの毎週のカードを、決めたLINEのグループに送る", async () => {
  const group = await createGroup();
  const { categories } = await (
    await api("GET", `/api/groups/${group.id}/categories?kind=expense`)
  ).json<{ categories: { id: string }[] }>();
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
  const other = await createGroup(USER2, "はなこ");
  await saveTodo(other, "ほかのグループの振込", "2027-01-17", USER2);

  await runCron(SUNDAY_NIGHT, lineEnvOf(group));

  expect(sent).toEqual([
    {
      path: "/v2/bot/message/push",
      token: "Bearer test-token",
      body: {
        to: "line-1",
        messages: [
          expect.objectContaining({
            type: "flex",
            altText: "今週の支出 ￥3,000（↑ ￥2,000）",
          }),
        ],
      },
    },
  ]);
  const card = JSON.stringify(sent[0]);
  expect(card).toContain("来週の振込");
  expect(card).not.toContain("再来週の振込");
  expect(card).not.toContain("ほかのグループの振込");
  expect(card).toContain(`${APP_URL}/?openExternalBrowser=1`);
});

test("毎朝7時に今日のカードを送り、載せるものがない日は送らない", async () => {
  const group = await createGroup();
  await saveTodo(group, "振込", "2027-01-15");

  // 締切の4日前と、締切の次の日。
  await runCron("2027-01-10T22:00:00.000Z", lineEnvOf(group));
  await runCron("2027-01-15T22:00:00.000Z", lineEnvOf(group));
  expect(sent).toEqual([]);

  await runCron(TUESDAY_MORNING, lineEnvOf(group));
  expect(sent.map(({ body }) => body.messages)).toEqual([
    [expect.objectContaining({ altText: "1月12日(火) 締切が近いTodo1件" })],
  ]);
});

test.each([
  "APP_URL",
  "LIFELOG_GROUP_ID",
  "LINE_CHANNEL_ACCESS_TOKEN",
  "LINE_GROUP_ID",
])("%sを登録するまでは、何も送らない", async (name) => {
  const group = await createGroup();
  await runCron(SUNDAY_NIGHT, { ...lineEnvOf(group), [name]: undefined });
  expect(sent).toEqual([]);
});

test("グループが見つからなければ送らず、ログに残す", async () => {
  const group = await createGroup();
  await runCron(SUNDAY_NIGHT, {
    ...lineEnvOf(group),
    LIFELOG_GROUP_ID: "unknown",
  });
  expect(sent).toEqual([]);
  expect(log).toHaveBeenCalledWith(
    "LINEへの通知に失敗しました",
    expect.any(Error),
  );
});

test("LINEに断られたら、番号だけをログに残す", async () => {
  lineStatus = 429;
  await runCron(SUNDAY_NIGHT, lineEnvOf(await createGroup()));
  expect(sent).toHaveLength(1);
  expect(log.mock.calls).toEqual([
    ["LINEへの通知に失敗しました", new Error("HTTP 429")],
  ]);
});
