import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { DEFAULT_CATEGORIES } from "@lifelog/domain";
import { beforeEach, expect, test } from "vitest";

const NEW = "0005_default_categories.sql";
const index = env.TEST_MIGRATIONS.findIndex(({ name }) => name === NEW);
const before = env.TEST_MIGRATIONS.slice(0, index);
const target = env.TEST_MIGRATIONS.slice(index, index + 1);

const run = (sql: string) => env.DB.prepare(sql).run();
const all = async (sql: string) =>
  (await env.DB.prepare(sql).all<Record<string, unknown>>()).results;
const migrate = () => applyD1Migrations(env.DB, [...before, ...target]);
const categoriesOf = (groupId: string) =>
  all(
    `SELECT kind, name, color, sort_order, hidden_at FROM categories WHERE group_id = '${groupId}' ORDER BY kind, sort_order`,
  );
const defaults = (kind: string) =>
  DEFAULT_CATEGORIES.filter((each) => each.kind === kind).map(
    (each, sort_order) => ({ ...each, sort_order, hidden_at: null }),
  );

// 1つ前のマイグレーションまで適用したDBに戻す。
beforeEach(async () => {
  const tables = await all(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_cf%' ESCAPE '\\' ORDER BY rowid DESC",
  );
  // 参照し合うテーブルがあるので、参照の確認は最後にまとめる。新しいものから消すのは、
  // 一緒に消える行のテーブルが、もうないテーブルを参照しているとエラーになるため。
  await env.DB.batch([
    env.DB.prepare("PRAGMA defer_foreign_keys = ON"),
    ...tables.map(({ name }) => env.DB.prepare(`DROP TABLE "${name}"`)),
  ]);
  await applyD1Migrations(env.DB, before);
  for (const id of ["g1", "g2"]) {
    await run(
      `INSERT INTO groups VALUES('${id}','家','2026-12-29T00:00:00.000Z')`,
    );
  }
});

test("前からあるグループのそれぞれに、決めた順と色で1回分だけ入る", async () => {
  await migrate();
  // 適用済みのものは、もう一度動かない。
  await migrate();

  for (const id of ["g1", "g2"]) {
    expect(await categoriesOf(id)).toEqual([
      ...defaults("expense"),
      ...defaults("income"),
    ]);
  }
});

test("番号は、アプリが作るものと同じ形で、どれも違う", async () => {
  await migrate();

  const ids = (await all("SELECT id FROM categories")).map(({ id }) => id);
  expect(new Set(ids).size).toBe(DEFAULT_CATEGORIES.length * 2);
  // crypto.randomUUID()と同じ、バージョン4のUUID。
  for (const id of ids) {
    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  }
});

test("その種類のカテゴリが1つでもあるグループには、その種類だけ入れない", async () => {
  await run(`INSERT INTO categories VALUES
    ('c1','g1','event','旅行','sky',0,NULL),
    ('c2','g1','expense','外食','red',0,'2026-12-29T00:00:00.000Z'),
    ('c3','g2','income','副業','blue',3,NULL)`);

  await migrate();

  expect(await categoriesOf("g1")).toEqual([
    {
      kind: "event",
      name: "旅行",
      color: "sky",
      sort_order: 0,
      hidden_at: null,
    },
    {
      kind: "expense",
      name: "外食",
      color: "red",
      sort_order: 0,
      hidden_at: "2026-12-29T00:00:00.000Z",
    },
    ...defaults("income"),
  ]);
  expect(await categoriesOf("g2")).toEqual([
    ...defaults("expense"),
    {
      kind: "income",
      name: "副業",
      color: "blue",
      sort_order: 3,
      hidden_at: null,
    },
  ]);
});
