import { env } from "cloudflare:workers";
import type { CategoriesResponse, Group } from "@lifelog/contract";
import { CATEGORY_KINDS, DEFAULT_CATEGORIES } from "@lifelog/domain";
import { beforeEach, expect, test, vi } from "vitest";
import { send } from "./send";

const USER1 = "lifelog_local_user=user1%40example.com";
const USER2 = "lifelog_local_user=user2%40example.com";

const create = (cookie: string | undefined, body: unknown) =>
  send("/api/groups", { method: "POST", cookie, body });
const valid = { name: "ふたりの家", displayName: "たろう" };
const createGroup = async (cookie: string, body: unknown = valid) =>
  (await create(cookie, body)).json<Group>();
const me = async (cookie: string) =>
  (await send("/api/me", { cookie })).json<{
    user: { id: string };
    group: Group | null;
  }>();
const count = (table: "groups" | "memberships" | "categories") =>
  env.DB.prepare(`SELECT count(*) AS n FROM ${table}`).first("n");

beforeEach(async () => {
  for (const table of [
    "events",
    "categories",
    "memberships",
    "groups",
    "users",
  ]) {
    await env.DB.prepare(`DELETE FROM ${table}`).run();
  }
});

test("所属がなければmeのgroupはnull", async () => {
  expect((await me(USER1)).group).toBeNull();
});

test("グループを作ると、自分だけが入ったグループが返る", async () => {
  const res = await create(USER1, {
    name: "　ふたりの家 ",
    displayName: " たろう　",
  });

  expect(res.status).toBe(201);
  const group = await res.json<Group>();
  expect(group).toEqual({
    id: expect.any(String),
    name: "ふたりの家",
    myMemberId: expect.any(String),
    members: [{ id: group.myMemberId, displayName: "たろう", color: "blue" }],
  });
  const stored = await env.DB.prepare(
    "SELECT g.name, g.created_at AS group_at, m.display_name, m.created_at AS joined_at FROM groups g JOIN memberships m ON m.group_id = g.id",
  ).all();
  const at = expect.stringMatching(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
  );
  expect(stored.results).toEqual([
    {
      name: "ふたりの家",
      group_at: at,
      display_name: "たろう",
      joined_at: at,
    },
  ]);
});

test("作ったグループは、meとグループの取得で同じ内容が返る", async () => {
  const created = await createGroup(USER1);

  const fetched = await send(`/api/groups/${created.id}`, { cookie: USER1 });

  expect(fetched.status).toBe(200);
  expect(await fetched.json()).toEqual(created);
  expect((await me(USER1)).group).toEqual(created);
});

test("グループを作ると、支出と収入のカテゴリが決めた順と色で入り、予定は空", async () => {
  // ほかのグループの分と混ざらない。
  await createGroup(USER2);
  const group = await createGroup(USER1);

  const ids: string[] = [];
  for (const kind of CATEGORY_KINDS) {
    const res = await send(`/api/groups/${group.id}/categories?kind=${kind}`, {
      cookie: USER1,
    });
    const { categories } = await res.json<CategoriesResponse>();
    expect(categories).toEqual(
      DEFAULT_CATEGORIES.filter((each) => each.kind === kind).map((each) => ({
        ...each,
        id: expect.any(String),
        hidden: false,
      })),
    );
    ids.push(...categories.map(({ id }) => id));
  }
  expect(new Set(ids).size).toBe(11);
  expect(await count("categories")).toBe(22);
});

test("カテゴリを入れられなければ、グループも所属も残らず、もう一度作れる", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  await env.DB.prepare(
    "CREATE TRIGGER refuse_salary BEFORE INSERT ON categories WHEN NEW.name = '給与' BEGIN SELECT RAISE(ABORT, 'refused'); END",
  ).run();
  try {
    expect((await create(USER1, valid)).status).toBe(500);
  } finally {
    await env.DB.prepare("DROP TRIGGER refuse_salary").run();
    log.mockRestore();
  }

  expect(await count("groups")).toBe(0);
  expect(await count("memberships")).toBe(0);
  expect(await count("categories")).toBe(0);
  expect((await create(USER1, valid)).status).toBe(201);
});

test("メンバーは参加した順に並び、自分の番号は人ごとに違う", async () => {
  const created = await createGroup(USER1);
  const { user } = await me(USER2);
  await env.DB.prepare(
    "INSERT INTO memberships (id, group_id, user_id, display_name, color, created_at) VALUES ('0-second', ?, ?, 'はなこ', 'rose', '2999-01-01T00:00:00.000Z')",
  )
    .bind(created.id, user.id)
    .run();

  const group = (await me(USER2)).group;

  expect(group?.myMemberId).toBe("0-second");
  expect(group?.members.map((m) => [m.displayName, m.color])).toEqual([
    ["たろう", "blue"],
    ["はなこ", "rose"],
  ]);
});

test("すでに入っている人は作れない", async () => {
  await create(USER1, valid);

  const res = await create(USER1, { name: "別の家", displayName: "じろう" });

  expect(res.status).toBe(409);
  expect(await res.json()).toEqual({ error: { code: "already_in_group" } });
  expect(await count("groups")).toBe(1);
  expect(await count("memberships")).toBe(1);
  expect(await count("categories")).toBe(11);
});

test("同時に2回作っても、グループも所属も1つ", async () => {
  await me(USER1);

  const responses = await Promise.all([
    create(USER1, valid),
    create(USER1, valid),
  ]);

  expect(responses.map((res) => res.status).sort()).toEqual([201, 409]);
  expect(await count("groups")).toBe(1);
  expect(await count("memberships")).toBe(1);
  expect(await count("categories")).toBe(11);
});

test("別の人は自分のグループを作れて、meには自分のものだけが出る", async () => {
  const first = await createGroup(USER1);
  const second = await createGroup(USER2, {
    name: "別の家",
    displayName: "はなこ",
  });

  expect((await me(USER1)).group?.id).toBe(first.id);
  expect((await me(USER2)).group?.id).toBe(second.id);
});

test("表示名が空白だけなら、項目の理由を返す", async () => {
  const res = await create(USER1, { name: "家", displayName: " 　 " });

  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({
    error: {
      code: "validation_failed",
      fields: [{ path: "displayName", message: "表示名を入力してください" }],
    },
  });
  expect(await count("groups")).toBe(0);
});

test.each([
  [
    { name: "あ".repeat(31), displayName: "あ".repeat(21) },
    "グループ名は30文字以内で入力してください",
    "表示名は20文字以内で入力してください",
  ],
  [{}, "グループ名を入力してください", "表示名を入力してください"],
  [
    { name: "　", displayName: 1 },
    "グループ名を入力してください",
    "表示名を入力してください",
  ],
])("誤った項目をすべて返す: %j", async (body, name, displayName) => {
  const res = await create(USER1, body);

  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({
    error: {
      code: "validation_failed",
      fields: [
        { path: "name", message: name },
        { path: "displayName", message: displayName },
      ],
    },
  });
  expect(await count("groups")).toBe(0);
});

test("別のグループの番号を指定すると404で、中身も存在も返さない", async () => {
  const other = await createGroup(USER1);
  await createGroup(USER2, { name: "別の家", displayName: "はなこ" });

  const existing = await send(`/api/groups/${other.id}`, { cookie: USER2 });
  const missing = await send("/api/groups/no-such-group", { cookie: USER2 });

  expect(existing.status).toBe(404);
  expect(missing.status).toBe(404);
  const body = await existing.text();
  expect(body).toBe(await missing.text());
  expect(JSON.parse(body)).toEqual({ error: { code: "not_found" } });
});

test.each([
  ["POST", "/api/groups"],
  ["GET", "/api/groups/any"],
])("ログインしていなければ401: %s %s", async (method, path) => {
  const res = await send(path, {
    method,
    body: method === "POST" ? valid : undefined,
  });

  expect(res.status).toBe(401);
  expect(await res.json()).toEqual({ error: { code: "unauthenticated" } });
  expect(await count("groups")).toBe(0);
});

const patch = (path: string, cookie: string | undefined, body: unknown) =>
  send(path, { method: "PATCH", cookie, body });
const renameMe = (cookie: string, groupId: string, displayName: unknown) =>
  patch(`/api/groups/${groupId}/members/me`, cookie, { displayName });
const renameGroup = (cookie: string, groupId: string, name: unknown) =>
  patch(`/api/groups/${groupId}`, cookie, { name });

// USER2を2人目として入れる。招待はまだないので、DBに直接足す。
async function createPair() {
  const group = await createGroup(USER1);
  const { user } = await me(USER2);
  await env.DB.prepare(
    "INSERT INTO memberships (id, group_id, user_id, display_name, color, created_at) VALUES ('0-second', ?, ?, 'はなこ', 'rose', '2999-01-01T00:00:00.000Z')",
  )
    .bind(group.id, user.id)
    .run();
  return group;
}
const names = async () => {
  const group = (await me(USER1)).group;
  return [group?.name, ...(group?.members.map((m) => m.displayName) ?? [])];
};

test("自分の表示名が変わり、相手の表示名は変わらない", async () => {
  const group = await createPair();

  const res = await renameMe(USER2, group.id, "　はな ");

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual((await me(USER2)).group);
  expect(await names()).toEqual(["ふたりの家", "たろう", "はな"]);
});

test("本文でメンバーの番号を指定しても、変わるのは自分だけ", async () => {
  const group = await createPair();

  await patch(`/api/groups/${group.id}/members/me`, USER2, {
    displayName: "はな",
    memberId: group.myMemberId,
  });

  expect(await names()).toEqual(["ふたりの家", "たろう", "はな"]);
});

test("相手と同じ表示名にできる", async () => {
  const group = await createPair();

  const res = await renameMe(USER2, group.id, "たろう");

  expect(res.status).toBe(200);
  expect(await names()).toEqual(["ふたりの家", "たろう", "たろう"]);
});

test("同じ名前のまま保存しても成功する", async () => {
  const group = await createGroup(USER1);

  expect((await renameMe(USER1, group.id, "たろう")).status).toBe(200);
  expect((await renameGroup(USER1, group.id, "ふたりの家")).status).toBe(200);
});

test("21文字は断り、前の表示名が残る", async () => {
  const group = await createPair();

  const res = await renameMe(USER1, group.id, "あ".repeat(21));

  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({
    error: {
      code: "validation_failed",
      fields: [
        {
          path: "displayName",
          message: "表示名は20文字以内で入力してください",
        },
      ],
    },
  });
  expect(await names()).toEqual(["ふたりの家", "たろう", "はなこ"]);
});

test("空白だけの表示名は断る", async () => {
  const group = await createGroup(USER1);

  const res = await renameMe(USER1, group.id, " 　 ");

  expect(res.status).toBe(400);
  expect(await names()).toEqual(["ふたりの家", "たろう"]);
});

test("別のグループの番号では404で、何も変わらない", async () => {
  await createPair();
  const other = await createGroup("lifelog_local_user=user3%40example.com", {
    name: "別の家",
    displayName: "さぶろう",
  });

  for (const res of [
    await renameMe(USER1, other.id, "侵入"),
    await renameGroup(USER1, other.id, "侵入"),
  ]) {
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: "not_found" } });
  }
  expect(await names()).toEqual(["ふたりの家", "たろう", "はなこ"]);
  const stored = await env.DB.prepare(
    "SELECT g.name, m.display_name FROM groups g JOIN memberships m ON m.group_id = g.id WHERE g.id = ?",
  )
    .bind(other.id)
    .all();
  expect(stored.results).toEqual([
    { name: "別の家", display_name: "さぶろう" },
  ]);
});

test("グループ名はどちらのメンバーも変えられる", async () => {
  const group = await createPair();

  const first = await renameGroup(USER1, group.id, " 一人目の家　");
  expect(first.status).toBe(200);
  expect((await names())[0]).toBe("一人目の家");

  const second = await renameGroup(USER2, group.id, "二人目の家");
  expect(second.status).toBe(200);
  expect(await second.json()).toEqual((await me(USER2)).group);
  expect(await names()).toEqual(["二人目の家", "たろう", "はなこ"]);
});

test("31文字のグループ名は断る", async () => {
  const group = await createGroup(USER1);

  const res = await renameGroup(USER1, group.id, "あ".repeat(31));

  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({
    error: {
      code: "validation_failed",
      fields: [
        {
          path: "name",
          message: "グループ名は30文字以内で入力してください",
        },
      ],
    },
  });
  expect((await names())[0]).toBe("ふたりの家");
});
