import { env } from "cloudflare:workers";
import { beforeAll, expect, test } from "vitest";

const run = (sql: string) => env.DB.prepare(sql).run();
const at = "2026-12-29T00:00:00.000Z";

const membership = (id: string, groupId: string, userId: string) =>
  run(
    `INSERT INTO memberships(id,group_id,user_id,display_name,color,created_at) VALUES('${id}','${groupId}','${userId}','a','blue','${at}')`,
  );
const invitation = (id: string, groupId: string, tokenHash: string) =>
  run(
    `INSERT INTO invitations(id,group_id,token_hash,expires_at,created_at) VALUES('${id}','${groupId}','${tokenHash}','${at}','${at}')`,
  );

beforeAll(async () => {
  await run(
    `INSERT INTO users(id,email,created_at) VALUES('u1','user1@example.com','${at}')`,
  );
  await run(
    `INSERT INTO groups(id,name,created_at) VALUES('g1','group','${at}')`,
  );
  await membership("m1", "g1", "u1");
  await invitation("i1", "g1", "hash1");
});

test("同じメールアドレスの利用者は作れない", async () => {
  await expect(
    run(
      `INSERT INTO users(id,email,created_at) VALUES('u2','user1@example.com','${at}')`,
    ),
  ).rejects.toThrow("UNIQUE constraint failed: users.email");
});

test("同じグループに同じ利用者は2回入れない", async () => {
  await expect(membership("m2", "g1", "u1")).rejects.toThrow(
    "UNIQUE constraint failed: memberships.group_id, memberships.user_id",
  );
});

test("グループの番号と組でメンバーを参照できる", async () => {
  const { results } = await env.DB.prepare(
    `SELECT group_concat(c.name) AS columns FROM pragma_index_list('memberships') i, pragma_index_info(i.name) c WHERE i."unique" = 1 GROUP BY i.name`,
  ).all<{ columns: string }>();

  expect(results.map((r) => r.columns)).toContain("group_id,id");
});

test("ないグループや利用者を指すメンバーは作れない", async () => {
  await expect(membership("m3", "none", "u1")).rejects.toThrow("FOREIGN KEY");
  await expect(membership("m4", "g1", "none")).rejects.toThrow("FOREIGN KEY");
});

test("ないグループの招待は作れない", async () => {
  await expect(invitation("i2", "none", "hash2")).rejects.toThrow(
    "FOREIGN KEY",
  );
});

test("同じ招待の文字列は2回使えない", async () => {
  await expect(invitation("i3", "g1", "hash1")).rejects.toThrow(
    "UNIQUE constraint failed: invitations.token_hash",
  );
});
