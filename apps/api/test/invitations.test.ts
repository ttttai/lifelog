import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import type { Group } from "@lifelog/contract";
import { beforeEach, expect, test, vi } from "vitest";
import { createApp } from "../src/app";
import { createD1UserRepository } from "../src/modules/auth/infrastructure/d1-user-repository";
import { createD1GroupRepository } from "../src/modules/groups/infrastructure/d1-group-repository";
import { createD1InvitationRepository } from "../src/modules/groups/infrastructure/d1-invitation-repository";
import { invitationTokens } from "../src/modules/groups/infrastructure/invitation-token";
import { createD1MembershipLookup } from "../src/shared/infrastructure/d1-group-access";
import { randomIdGenerator } from "../src/shared/infrastructure/random-id-generator";
import { LOCAL, send } from "./send";

const USER1 = "lifelog_local_user=user1%40example.com";
const USER2 = "lifelog_local_user=user2%40example.com";
const USER3 = "lifelog_local_user=user3%40example.com";

const START = new Date("2026-12-29T10:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;
let now = START;
const clock = { now: () => now };

// 時刻を進められるように、時計だけを差し替えて組み立てる。
function request(
  path: string,
  cookie: string,
  body?: unknown,
  beforeJoin?: Promise<unknown>,
) {
  const deps = { clock, ids: randomIdGenerator };
  const invitations = createD1InvitationRepository(env.DB, deps);
  const app = createApp({
    database: { ping: async () => {} },
    users: createD1UserRepository(env.DB, deps),
    memberships: createD1MembershipLookup(env.DB),
    groups: createD1GroupRepository(env.DB, deps),
    invitations: {
      ...invitations,
      // 参加の書き込みを、ほかのリクエストの後まで待たせられるようにする。
      join: async (input) => {
        await beforeJoin;
        return invitations.join(input);
      },
    },
    invitationTokens,
    clock,
    localLoginEnabled: true,
  });
  return app.fetch(
    new Request(`${LOCAL}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    env,
    createExecutionContext(),
  );
}

async function createGroup(cookie: string, name = "ふたりの家") {
  const res = await request("/api/groups", cookie, {
    name,
    displayName: "たろう",
  });
  return res.json<Group>();
}
const issue = (cookie: string, groupId: string) =>
  request(`/api/groups/${groupId}/invitations`, cookie, {});
const tokenFor = async (cookie: string, groupId: string) =>
  (await (await issue(cookie, groupId)).json<{ token: string }>()).token;
const preview = (cookie: string, token: unknown) =>
  request("/api/invitations/preview", cookie, { token });
const accept = (
  cookie: string,
  token: string,
  displayName = "はなこ",
  beforeJoin?: Promise<unknown>,
) =>
  request(
    "/api/invitations/accept",
    cookie,
    { token, displayName },
    beforeJoin,
  );
const myGroup = async (cookie: string) =>
  (await (await request("/api/me", cookie)).json<{ group: Group | null }>())
    .group;
const codeOf = async (res: Response) => [
  res.status,
  (await res.json<{ error?: { code: string } }>()).error?.code,
];
const count = (table: "invitations" | "memberships") =>
  env.DB.prepare(`SELECT count(*) AS n FROM ${table}`).first("n");
const usedCount = () =>
  env.DB.prepare(
    "SELECT count(*) AS n FROM invitations WHERE used_at IS NOT NULL",
  ).first("n");

// 発行のAPIは前のリンクを無効にするので、残ったリンクはDBに直接足す。
async function addLink(groupId: string) {
  const { token, tokenHash } = await invitationTokens.issue();
  await env.DB.prepare(
    "INSERT INTO invitations (id, group_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)",
  )
    .bind(
      crypto.randomUUID(),
      groupId,
      tokenHash,
      new Date(START.getTime() + 7 * DAY).toISOString(),
      START.toISOString(),
    )
    .run();
  return token;
}

beforeEach(async () => {
  now = START;
  for (const table of ["invitations", "memberships", "groups", "users"]) {
    await env.DB.prepare(`DELETE FROM ${table}`).run();
  }
});

test("招待から参加すると2人になり、色が分かれる", async () => {
  const group = await createGroup(USER1);
  const issued = await issue(USER1, group.id);
  expect(issued.status).toBe(201);
  const { token, expiresAt } = await issued.json<{
    token: string;
    expiresAt: string;
  }>();
  expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(expiresAt).toBe("2027-01-05T10:00:00.000Z");

  const seen = await preview(USER2, token);
  expect(seen.status).toBe(200);
  expect(await seen.json()).toEqual({
    groupId: group.id,
    groupName: "ふたりの家",
    inviterName: "たろう",
  });

  // 参加した順に並ぶように、時刻を進める。
  now = new Date(START.getTime() + 1000);
  const joined = await accept(USER2, token, "　はなこ ");

  expect(joined.status).toBe(200);
  const body = await joined.json<Group>();
  expect(body).toEqual(await myGroup(USER2));
  expect(body.id).toBe(group.id);
  expect(body.members.map((m) => [m.displayName, m.color])).toEqual([
    ["たろう", "blue"],
    ["はなこ", "rose"],
  ]);
  expect(body.myMemberId).toBe(body.members[1]?.id);
  expect(await usedCount()).toBe(1);
});

test("使用済み、期限切れ、作り直し前、存在しないリンクは、それぞれのcodeで断る", async () => {
  const group = await createGroup(USER1);
  const revoked = await tokenFor(USER1, group.id);
  const expired = await tokenFor(USER1, group.id);
  const used = await addLink(group.id);
  await env.DB.prepare(
    "UPDATE invitations SET used_at = ? WHERE rowid = (SELECT max(rowid) FROM invitations)",
  )
    .bind(START.toISOString())
    .run();

  const cases = async () => {
    for (const [token, status, code] of [
      [used, 410, "invitation_used"],
      [revoked, 410, "invitation_revoked"],
      ["a".repeat(43), 404, "invitation_not_found"],
      ["short", 404, "invitation_not_found"],
      [`${"a".repeat(42)}+`, 404, "invitation_not_found"],
    ] as const) {
      for (const res of [
        await preview(USER2, token),
        await accept(USER2, token),
      ]) {
        const text = await res.clone().text();
        expect(await codeOf(res), token).toEqual([status, code]);
        expect(text).not.toContain("ふたりの家");
      }
    }
  };
  await cases();

  now = new Date(START.getTime() + 7 * DAY - 1);
  expect((await preview(USER2, expired)).status).toBe(200);
  now = new Date(START.getTime() + 7 * DAY);
  expect(await codeOf(await preview(USER2, expired))).toEqual([
    410,
    "invitation_expired",
  ]);
  expect(await codeOf(await accept(USER2, expired))).toEqual([
    410,
    "invitation_expired",
  ]);
  await cases();
  expect(await count("memberships")).toBe(1);
  expect(await usedCount()).toBe(1);
});

test("自分が作ったリンクでは参加できない", async () => {
  const group = await createGroup(USER1);
  const token = await tokenFor(USER1, group.id);

  for (const res of [await preview(USER1, token), await accept(USER1, token)]) {
    expect(await codeOf(res)).toEqual([409, "already_in_group"]);
  }
  expect(await count("memberships")).toBe(1);
  expect(await usedCount()).toBe(0);
});

test("2人いるグループは招待を作れず、残ったリンクでも参加できない", async () => {
  const group = await createGroup(USER1);
  await accept(USER2, await tokenFor(USER1, group.id));

  expect(await codeOf(await issue(USER1, group.id))).toEqual([
    409,
    "group_full",
  ]);
  expect(await codeOf(await issue(USER2, group.id))).toEqual([
    409,
    "group_full",
  ]);
  expect(await count("invitations")).toBe(1);

  const left = await addLink(group.id);
  // 発行を断るときは、残ったリンクを無効にもしない。
  await issue(USER1, group.id);
  expect(
    await env.DB.prepare(
      "SELECT count(*) AS n FROM invitations WHERE revoked_at IS NOT NULL",
    ).first("n"),
  ).toBe(0);
  for (const res of [await preview(USER3, left), await accept(USER3, left)]) {
    expect(await codeOf(res)).toEqual([409, "group_full"]);
  }
  // 理由の順は、所属が満員より先。
  expect(await codeOf(await preview(USER2, left))).toEqual([
    409,
    "already_in_group",
  ]);
  expect(await count("memberships")).toBe(2);
});

test("同じリンクを2人が同時に使っても、参加できるのは1人", async () => {
  const group = await createGroup(USER1);
  const token = await tokenFor(USER1, group.id);

  const results = await Promise.all(
    [accept(USER2, token), accept(USER3, token)].map(async (res) =>
      codeOf(await res),
    ),
  );

  expect(results.sort()).toEqual([
    [200, undefined],
    [410, "invitation_used"],
  ]);
  expect(await count("memberships")).toBe(2);
});

test("1人が2つのグループのリンクを同時に使っても、入るのは1つ", async () => {
  const first = await createGroup(USER1);
  const second = await createGroup(USER2, "別の家");
  const tokens = [
    await tokenFor(USER1, first.id),
    await tokenFor(USER2, second.id),
  ];

  const results = await Promise.all(
    tokens.map(async (token) => codeOf(await accept(USER3, token))),
  );

  expect(results.sort()).toEqual([
    [200, undefined],
    [409, "already_in_group"],
  ]);
  expect(await count("memberships")).toBe(3);
  expect(await usedCount()).toBe(1);
});

test("別々のリンクが残っていて、2人が同時に使っても、3人にはならない", async () => {
  const group = await createGroup(USER1);
  const tokens = [await tokenFor(USER1, group.id), await addLink(group.id)];
  const [first = "", second = ""] = tokens;

  const results = await Promise.all(
    [accept(USER2, first), accept(USER3, second)].map(async (res) =>
      codeOf(await res),
    ),
  );

  expect(results.sort()).toEqual([
    [200, undefined],
    [409, "group_full"],
  ]);
  expect(await count("memberships")).toBe(2);
  expect(await usedCount()).toBe(1);
});

// どちらが先に着いても崩れないことを、両方の順で確かめる。
test.each(["参加が先", "作成が先"])(
  "参加とグループの作成を同時にしても、入るのは1つ: %s",
  async (order) => {
    const group = await createGroup(USER1);
    const token = await tokenFor(USER1, group.id);
    const join = () => accept(USER2, token);
    const create = () =>
      request("/api/groups", USER2, { name: "別の家", displayName: "はなこ" });
    const runs = order === "参加が先" ? [join, create] : [create, join];

    const results = await Promise.all(
      runs.map(async (run) => codeOf(await run())),
    );

    expect(results.filter(([, code]) => code === undefined)).toHaveLength(1);
    expect(results).toContainEqual([409, "already_in_group"]);
    expect(await count("memberships")).toBe(2);
    const joined = (await myGroup(USER2))?.id === group.id;
    expect(await usedCount()).toBe(joined ? 1 : 0);
    expect(
      await env.DB.prepare("SELECT count(*) AS n FROM groups").first("n"),
    ).toBe(joined ? 1 : 2);
  },
);

test.each(["参加が先", "作り直しが先"])(
  "参加と作り直しを同時にしても、片方だけが成功する: %s",
  async (order) => {
    const group = await createGroup(USER1);
    const token = await tokenFor(USER1, group.id);
    const reissued = Promise.resolve(issue(USER1, group.id));
    // そのまま同時に送ると参加が先に書くので、逆の順は参加の書き込みを待たせて作る。
    const joining = accept(
      USER2,
      token,
      "はなこ",
      order === "作り直しが先" ? reissued : undefined,
    );

    const results = await Promise.all(
      [reissued, joining].map(async (res) => codeOf(await res)),
    );

    const joined = (await myGroup(USER2)) !== null;
    expect(joined).toBe(order === "参加が先");
    expect(results.sort()).toEqual(
      joined
        ? [
            [200, undefined],
            [409, "group_full"],
          ]
        : [
            [201, undefined],
            [410, "invitation_revoked"],
          ],
    );
    expect(await count("memberships")).toBe(joined ? 2 : 1);
    expect(await count("invitations")).toBe(joined ? 1 : 2);
    expect(await usedCount()).toBe(joined ? 1 : 0);
  },
);

test("DBにtokenそのものが残らない", async () => {
  const group = await createGroup(USER1);
  const token = await tokenFor(USER1, group.id);
  await accept(USER2, token);

  const { results } = await env.DB.prepare("SELECT * FROM invitations").all();

  expect(JSON.stringify(results)).not.toContain(token);
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  expect(results[0]?.token_hash).toBe(
    [...new Uint8Array(digest)]
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join(""),
  );
});

test("作り直すと、同じグループの未使用のリンクだけが無効になる", async () => {
  const first = await createGroup(USER1);
  const second = await createGroup(USER2, "別の家");
  const other = await tokenFor(USER2, second.id);
  const old = await tokenFor(USER1, first.id);

  const fresh = await tokenFor(USER1, first.id);

  expect(fresh).not.toBe(old);
  expect(await codeOf(await preview(USER3, old))).toEqual([
    410,
    "invitation_revoked",
  ]);
  expect((await preview(USER3, fresh)).status).toBe(200);
  expect((await preview(USER3, other)).status).toBe(200);
});

test("別のグループの招待は作れない", async () => {
  const other = await createGroup(USER1);
  await createGroup(USER2, "別の家");

  expect(await codeOf(await issue(USER2, other.id))).toEqual([
    404,
    "not_found",
  ]);
  expect(await count("invitations")).toBe(0);
});

test.each([
  ["/api/invitations/preview", { token: "a".repeat(43) }],
  ["/api/invitations/accept", { token: "a".repeat(43), displayName: "あ" }],
])("ログインしていなければ401: %s", async (path, body) => {
  const res = await send(path, { method: "POST", body });

  expect(await codeOf(res)).toEqual([401, "unauthenticated"]);
});

test("表示名が空白だけなら参加せず、項目の理由を返す", async () => {
  const group = await createGroup(USER1);
  const token = await tokenFor(USER1, group.id);

  const res = await accept(USER2, token, " 　 ");

  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({
    error: {
      code: "validation_failed",
      fields: [{ path: "displayName", message: "表示名を入力してください" }],
    },
  });
  expect(await count("memberships")).toBe(1);
});

test("JSONでない本文では、招待を作れない", async () => {
  const group = await createGroup(USER1);

  const res = await send(`/api/groups/${group.id}/invitations`, {
    method: "POST",
    cookie: USER1,
  });

  expect(res.status).toBe(400);
  expect(await count("invitations")).toBe(0);
});

test.each([
  ["確認", (token: string) => preview(USER2, token)],
  ["参加", (token: string) => accept(USER2, token)],
])(
  "DBで失敗しても、tokenのハッシュやメールアドレスをログに出さない: %s",
  async (_, run) => {
    await createGroup(USER1);
    const { token, tokenHash } = await invitationTokens.issue();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await env.DB.prepare("ALTER TABLE invitations RENAME TO broken").run();
    try {
      const res = await run(token);

      expect(res.status).toBe(500);
      const logged = log.mock.calls
        .flat()
        .map((value) =>
          value instanceof Error
            ? `${value.message} ${value.stack} ${JSON.stringify(value)} ${String(value.cause)}`
            : JSON.stringify(value),
        )
        .join("\n");
      expect(logged).toContain("招待の読み書きに失敗しました");
      for (const secret of [token, tokenHash, "example.com", "はなこ"]) {
        expect(logged).not.toContain(secret);
      }
    } finally {
      await env.DB.prepare("ALTER TABLE broken RENAME TO invitations").run();
      log.mockRestore();
    }
  },
);
