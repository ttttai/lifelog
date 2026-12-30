import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, expect, test } from "vitest";

const NEW = "0010_assets.sql";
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
  for (const table of [
    "asset_balances",
    "asset_accounts",
    ...TABLES,
    "d1_migrations",
  ]) {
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
  await run(
    `INSERT INTO invitations VALUES('i1','g1','hash','${at}',NULL,NULL,'${at}')`,
  );
  await run("INSERT INTO todos(id,group_id,title) VALUES('d1','g1','洗濯')");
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

test("今ある記録とテーブルの形は、1つも変わらない", async () => {
  const schema = () =>
    all(
      "SELECT name, sql FROM sqlite_master WHERE name NOT LIKE '%asset_%' ORDER BY name",
    );
  const old = { rows: await allRows(), schema: await schema() };
  for (const table of TABLES) expect(old.rows[table]).not.toEqual([]);

  await migrate();

  expect({ rows: await allRows(), schema: await schema() }).toEqual(old);
  expect(await all("PRAGMA foreign_key_check")).toEqual([]);
});

test("一覧にない種類と、0円より小さい金額は断る", async () => {
  await migrate();
  const account = (id: string, kind: string) =>
    run(
      `INSERT INTO asset_accounts VALUES('${id}','g1','m1','${kind}','A','2026-12-30')`,
    );
  await account("a", "bank");
  await expect(account("b", "loan")).rejects.toThrow("asset_accounts_kind");
  await expect(
    run("INSERT INTO asset_balances VALUES('g1','a','2026-12',-1)"),
  ).rejects.toThrow("asset_balances_amount");
  // 別のグループの番号では、口座を参照できない。
  await expect(
    run("INSERT INTO asset_balances VALUES('g2','a','2026-12',1)"),
  ).rejects.toThrow("FOREIGN KEY");
});
