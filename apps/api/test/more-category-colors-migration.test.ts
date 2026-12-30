import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, expect, test } from "vitest";

const NEW = "0009_more_category_colors.sql";
const index = env.TEST_MIGRATIONS.findIndex(({ name }) => name === NEW);
const before = env.TEST_MIGRATIONS.slice(0, index);
const target = env.TEST_MIGRATIONS.slice(index, index + 1);

const run = (sql: string) => env.DB.prepare(sql).run();
const all = async (sql: string) =>
  (await env.DB.prepare(sql).all<Record<string, unknown>>()).results;
const migrate = () => applyD1Migrations(env.DB, [...before, ...target]);

// 参照する側を先に消せる順に並べる。
const TABLES = [
  "fixed_cost_shares",
  "fixed_cost_revisions",
  "fixed_costs",
  "transaction_shares",
  "transactions",
  "todos",
  "events",
  "categories",
  "invitations",
  "memberships",
  "groups",
  "users",
];
const allRows = async () =>
  Object.fromEntries(
    await Promise.all(
      TABLES.map(async (table) => [
        table,
        await all(`SELECT * FROM ${table} ORDER BY 1, 2, 3`),
      ]),
    ),
  ) as Record<string, Record<string, unknown>[]>;

// 1つ前のマイグレーションまで適用したDBに戻す。
beforeEach(async () => {
  for (const table of [...TABLES, "d1_migrations"]) {
    await run(`DROP TABLE IF EXISTS ${table}`);
  }
  await applyD1Migrations(env.DB, before);

  const at = "2026-12-29T00:00:00.000Z";
  await run(`INSERT INTO users VALUES('u1','user1@example.com','${at}')`);
  await run(
    `INSERT INTO groups VALUES('g1','家','${at}'), ('g2','別','${at}')`,
  );
  await run(
    `INSERT INTO memberships VALUES('m1','g1','u1','a','blue','${at}')`,
  );
  await run(`INSERT INTO categories VALUES
    ('trip','g1','event','旅行','sky',1,NULL),
    ('old','g1','event','昔の''予定''','slate',0,'${at}'),
    ('food','g1','expense','食費','red',0,NULL),
    ('pay','g1','income','給与','green',0,NULL),
    ('other','g2','expense','食費','pink',0,NULL)`);
  await run(`INSERT INTO events(id,group_id,category_id,title,start_date,end_date) VALUES
    ('e1','g1','trip','温泉','2027-01-01','2027-01-02'),
    ('e2','g1','old','会議','2027-01-03','2027-01-03'),
    ('e3','g1',NULL,'散歩','2027-01-04','2027-01-04')`);
  await run(`INSERT INTO transactions(id,group_id,kind,member_id,category_id,amount,date,split_method,created_at) VALUES
    ('t1','g1','expense',NULL,'food',800,'2027-01-01','single','${at}'),
    ('t2','g1','income','m1','pay',260000,'2027-01-25',NULL,'${at}')`);
  await run("INSERT INTO transaction_shares VALUES('g1','t1','m1',800)");
  await run(
    "INSERT INTO fixed_costs(id,group_id,name) VALUES('rent','g1','家賃')",
  );
  await run(`INSERT INTO fixed_cost_revisions(id,group_id,fixed_cost_id,effective_month,amount,category_id,split_method,day_of_month) VALUES
    ('r1','g1','rent','2027-01',98000,'food','single',27)`);
  await run("INSERT INTO fixed_cost_shares VALUES('g1','r1','m1',98000)");
});

test("カテゴリと、カテゴリを使っている記録は、1つも変わらない", async () => {
  const old = await allRows();
  expect(old.categories).toHaveLength(5);

  await migrate();

  expect(await allRows()).toEqual(old);
  expect(await all("PRAGMA foreign_key_check")).toEqual([]);
  expect(
    await all(
      "SELECT name FROM sqlite_master WHERE name LIKE '%\\_\\_%' ESCAPE '\\'",
    ),
  ).toEqual([]);
});

test("色の制限のほかは、テーブルの形が変わらない", async () => {
  const schema = async () =>
    (
      await all(
        "SELECT name, sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY name",
      )
    ).map(({ name, sql }) => ({
      name,
      sql: String(sql).replace(/("color" IN) \([^)]*\)/, "$1 (...)"),
    }));
  const old = await schema();

  await migrate();

  expect(await schema()).toEqual(old);
});

test("適用した後は新しい色を保存でき、一覧にない色と、使っているカテゴリの削除は断る", async () => {
  const paint = (color: string) =>
    run(`UPDATE categories SET color = '${color}' WHERE id = 'trip'`);
  await expect(paint("peach")).rejects.toThrow("categories_color");

  await migrate();

  await paint("peach");
  await paint("charcoal");
  await expect(paint("rose")).rejects.toThrow("categories_color");
  for (const id of ["trip", "food", "pay"]) {
    await expect(
      run(`DELETE FROM categories WHERE id = '${id}'`),
    ).rejects.toThrow("FOREIGN KEY");
  }
});
