import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, expect, test } from "vitest";

const NEW = "0008_shares_without_payer.sql";
const index = env.TEST_MIGRATIONS.findIndex(({ name }) => name === NEW);
const before = env.TEST_MIGRATIONS.slice(0, index);
const target = env.TEST_MIGRATIONS.slice(index, index + 1);

const run = (sql: string) => env.DB.prepare(sql).run();
const all = async (sql: string) =>
  (await env.DB.prepare(sql).all<Record<string, unknown>>()).results;
const migrate = () => applyD1Migrations(env.DB, [...before, ...target]);

const TABLES = [
  "transactions",
  "transaction_shares",
  "fixed_costs",
  "fixed_cost_revisions",
  "fixed_cost_shares",
] as const;
type Table = (typeof TABLES)[number];
const rows = (table: Table) => all(`SELECT * FROM ${table} ORDER BY 1, 2, 3`);
const allRows = async () =>
  Object.fromEntries(
    await Promise.all(TABLES.map(async (table) => [table, await rows(table)])),
  ) as Record<Table, Record<string, unknown>[]>;

// 1つ前のマイグレーションまで適用したDBに戻す。
beforeEach(async () => {
  for (const table of [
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
    "d1_migrations",
  ]) {
    await run(`DROP TABLE IF EXISTS ${table}`);
  }
  await applyD1Migrations(env.DB, before);

  const at = "2026-12-29T00:00:00.000Z";
  await run(`INSERT INTO users VALUES
    ('u1','user1@example.com','${at}'), ('u2','user2@example.com','${at}')`);
  await run(
    `INSERT INTO groups VALUES('g1','家','${at}'), ('g2','別','${at}')`,
  );
  await run(`INSERT INTO memberships VALUES
    ('m1','g1','u1','a','blue','${at}'),
    ('m2','g1','u2','b','rose','2026-12-30T00:00:00.000Z')`);
  await run(`INSERT INTO categories VALUES
    ('food','g1','expense','食費','red',0,NULL),
    ('old','g1','expense','昔','red',0,'${at}'),
    ('pay','g1','income','給与','green',0,NULL),
    ('other','g2','expense','食費','red',0,NULL)`);
  await run(`INSERT INTO transactions VALUES
    ('alone','g1','expense','m1','food',800,'2027-01-01','single',NULL,'${at}',1),
    ('custom','g1','expense','m2','old',1000,'2027-01-02','custom','1行目
2行目の''引用''','${at}',4),
    ('for-partner','g1','expense','m1','food',3000,'2027-01-03','single','','${at}',2),
    ('half','g1','expense','m2','food',5001,'2027-01-04','half',NULL,'${at}',3),
    ('income','g1','income','m2','pay',260000,'2027-01-25',NULL,'1月分','${at}',5)`);
  // 相手が参加する前の支出には、本人の分しかない。
  await run(`INSERT INTO transaction_shares VALUES
    ('g1','alone','m1',800),
    ('g1','custom','m1',1), ('g1','custom','m2',999),
    ('g1','for-partner','m1',0), ('g1','for-partner','m2',3000),
    ('g1','half','m1',2500), ('g1','half','m2',2501)`);
  await run(`INSERT INTO fixed_costs VALUES
    ('gym','g1','ジム','2027-03',2), ('rent','g1','家賃',NULL,7)`);
  await run(`INSERT INTO fixed_cost_revisions VALUES
    ('r1','g1','rent','2027-01',98001,'food','expense','m2','half',27),
    ('r2','g1','rent','2027-04',105000,'old','expense','m1','custom',31),
    ('r3','g1','gym','2026-12',8000,'food','expense','m1','single',1)`);
  await run(`INSERT INTO fixed_cost_shares VALUES
    ('g1','r1','m1',49000), ('g1','r1','m2',49001),
    ('g1','r2','m1',5000), ('g1','r2','m2',100000),
    ('g1','r3','m2',8000)`);
});

test("支出と固定費から払った人だけがなくなり、金額と負担額は1円も変わらない", async () => {
  const old = await allRows();
  expect(TABLES.map((table) => old[table].length)).toEqual([5, 7, 2, 3, 5]);

  await migrate();

  expect(await allRows()).toEqual({
    ...old,
    transactions: old.transactions.map((row) =>
      row.kind === "expense" ? { ...row, member_id: null } : row,
    ),
    fixed_cost_revisions: old.fixed_cost_revisions.map(
      ({ member_id: _, ...row }) => row,
    ),
  });
  expect(await all("PRAGMA foreign_key_check")).toEqual([]);
  expect(
    await all(
      "SELECT name FROM sqlite_master WHERE name LIKE '%\\_\\_%' ESCAPE '\\'",
    ),
  ).toEqual([]);
});

test("記録がなくても適用できる", async () => {
  await run("DELETE FROM transactions");
  await run("DELETE FROM fixed_costs");

  await migrate();

  expect(Object.values(await allRows()).flat()).toEqual([]);
});

test("前からある索引、制約、外部キーが残る", async () => {
  const schema = async () => ({
    indexes: await all(
      "SELECT name, sql FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL ORDER BY name",
    ),
    checks: (
      await all("SELECT sql FROM sqlite_master WHERE type = 'table'")
    ).flatMap(({ sql }) =>
      (String(sql).match(/CONSTRAINT .*(?=\n)/g) ?? []).map((check) =>
        check.replace(/,$/, ""),
      ),
    ),
    references: (
      await Promise.all(
        TABLES.map((table) =>
          all(
            `SELECT '${table}' AS name, "table", group_concat("from") AS "from", group_concat("to") AS "to", on_delete FROM pragma_foreign_key_list('${table}') GROUP BY id ORDER BY "table"`,
          ),
        ),
      )
    ).flat(),
  });
  const old = await schema();

  await migrate();

  const current = await schema();
  expect(current.indexes).toEqual(old.indexes);
  expect(current.checks.toSorted()).toEqual(
    [
      ...old.checks,
      `CONSTRAINT "transactions_member_of_income" CHECK(("transactions"."kind" = 'income') = ("transactions"."member_id" IS NOT NULL))`,
    ].toSorted(),
  );
  expect(current.references).toEqual(
    old.references.filter(
      ({ name, table }) =>
        !(name === "fixed_cost_revisions" && table === "memberships"),
    ),
  );
});

test("適用した後も制約が効き、消した記録の負担額も一緒に消える", async () => {
  await migrate();
  const set = (id: string, values: string) =>
    run(`UPDATE transactions SET ${values} WHERE id = '${id}'`);

  await expect(set("half", "member_id = 'm1'")).rejects.toThrow("CHECK");
  await expect(set("income", "member_id = NULL")).rejects.toThrow("CHECK");
  await expect(set("income", "member_id = 'none'")).rejects.toThrow(
    "FOREIGN KEY",
  );
  await expect(set("half", "category_id = 'other'")).rejects.toThrow(
    "FOREIGN KEY",
  );
  await run("DELETE FROM transactions WHERE id = 'half'");
  await run("DELETE FROM fixed_costs WHERE id = 'rent'");
  expect(await rows("transaction_shares")).toHaveLength(5);
  expect(await rows("fixed_cost_shares")).toEqual([
    { group_id: "g1", revision_id: "r3", member_id: "m2", amount: 8000 },
  ]);
});
