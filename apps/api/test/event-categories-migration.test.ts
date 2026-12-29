import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, expect, test } from "vitest";

const NEW = "0004_event_categories.sql";
const index = env.TEST_MIGRATIONS.findIndex(({ name }) => name === NEW);
const before = env.TEST_MIGRATIONS.slice(0, index);
const target = env.TEST_MIGRATIONS.slice(index, index + 1);

const run = (sql: string) => env.DB.prepare(sql).run();
const all = async (sql: string) =>
  (await env.DB.prepare(sql).all<Record<string, unknown>>()).results;
const migrate = () => applyD1Migrations(env.DB, [...before, ...target]);

// 1つ前のマイグレーションまで適用したDBに戻す。
beforeEach(async () => {
  for (const table of [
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
  for (const n of [1, 2]) {
    await run(
      `INSERT INTO users VALUES('u${n}','user${n}@example.com','${at}')`,
    );
  }
  for (const g of ["g1", "g2"]) {
    await run(`INSERT INTO groups VALUES('${g}','家','${at}')`);
  }
  await run(`INSERT INTO memberships VALUES
    ('m1','g1','u1','a','blue','${at}'),
    ('m2','g1','u2','b','rose','${at}')`);
  await run(`INSERT INTO categories VALUES
    ('c1','g1','event','旅行','sky',0,NULL),
    ('c2','g1','expense','食費','red',0,NULL),
    ('c3','g2','event','仕事','red',0,NULL)`);
  await run(`INSERT INTO events VALUES
    ('allday','g1',NULL,'終日','2027-01-10','2027-01-10',NULL,NULL,NULL,NULL,'none',NULL,1),
    ('timed','g1','m1','歯医者の''予約','2027-01-11','2027-01-11','10:00','11:30','駅前','1行目
2行目','none',NULL,3),
    ('weekly','g1','m2','ヨガ','2027-01-12','2027-01-13','23:00','01:00',NULL,NULL,'weekly','2027-03-31',7),
    ('yearly','g1',NULL,'記念日','2020-02-29','2020-02-29',NULL,NULL,NULL,'','yearly',NULL,2),
    ('other','g2',NULL,'別の家','2027-01-10','2027-01-12',NULL,NULL,NULL,NULL,'daily',NULL,1)`);
  await run(`INSERT INTO todos VALUES
    ('t1','g1','timed','m1','保険証','2027-01-10','メモ',NULL,1),
    ('t2','g1','timed',NULL,'電話',NULL,NULL,'${at}',4),
    ('t3','g1','weekly','m2','マット',NULL,NULL,NULL,1),
    ('t4','g1',NULL,NULL,'紐づけなし',NULL,NULL,NULL,2),
    ('t5','g2','other',NULL,'別の家のTodo',NULL,NULL,NULL,1)`);
});

test("予定とTodoのどの行も、紐づけも変わらず、カテゴリなしになる", async () => {
  const events = await all("SELECT * FROM events ORDER BY id");
  const todos = await all("SELECT * FROM todos ORDER BY id");
  expect(events).toHaveLength(5);
  expect(todos).toHaveLength(5);

  await migrate();

  expect(await all("SELECT * FROM events ORDER BY id")).toEqual(
    events.map((event) => ({
      ...event,
      category_id: null,
      category_kind: "event",
    })),
  );
  expect(await all("SELECT * FROM todos ORDER BY id")).toEqual(todos);
  expect(await all("PRAGMA foreign_key_check")).toEqual([]);
  expect(
    await all("SELECT name FROM sqlite_master WHERE name LIKE '%old%'"),
  ).toEqual([]);
});

test("前からある項目、制約、索引、外部キーが残る", async () => {
  const columns = () =>
    all(
      `SELECT name, type, "notnull", dflt_value, pk FROM pragma_table_info('events')`,
    );
  const checks = async () => {
    const [table] = await all(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'events'",
    );
    return String(table?.sql).match(/CONSTRAINT .*(?=,?\n)/g) ?? [];
  };
  const withoutComma = (values: string[]) =>
    values.map((value) => value.replace(/,$/, ""));
  const indexes = () =>
    all(
      "SELECT name, sql FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL ORDER BY name",
    );
  const references = (table: string) =>
    all(
      `SELECT "table", group_concat("from") AS "from", group_concat("to") AS "to" FROM pragma_foreign_key_list('${table}') GROUP BY id ORDER BY "table"`,
    );
  const old = {
    columns: await columns(),
    checks: withoutComma(await checks()),
    indexes: await indexes(),
    events: await references("events"),
    todos: await references("todos"),
  };
  expect(old.checks).toHaveLength(5);

  await migrate();

  const added = await columns();
  expect(
    added.filter(({ name }) => !String(name).startsWith("category_")),
  ).toEqual(old.columns);
  expect(added).toHaveLength(old.columns.length + 2);
  expect(withoutComma(await checks())).toEqual([
    ...old.checks,
    `CONSTRAINT "events_category_kind" CHECK("events"."category_kind" = 'event')`,
  ]);
  expect(await indexes()).toEqual(old.indexes);
  expect(await references("todos")).toEqual(old.todos);
  expect(await references("events")).toEqual([
    {
      table: "categories",
      from: "group_id,category_id,category_kind",
      to: "group_id,id,kind",
    },
    ...old.events,
  ]);
});

test("適用した後も制約が効き、同じグループの予定のカテゴリだけを指せる", async () => {
  await migrate();
  const set = (values: string) =>
    run(`UPDATE events SET ${values} WHERE id = 'allday'`);

  await set("category_id = 'c1'");
  for (const values of [
    "category_id = 'c2'",
    "category_id = 'c3'",
    "category_id = 'none'",
    "member_id = 'none'",
  ]) {
    await expect(set(values)).rejects.toThrow("FOREIGN KEY");
  }
  await expect(
    set("category_id = 'c2', category_kind = 'expense'"),
  ).rejects.toThrow("CHECK");
  await expect(set("end_date = '2027-01-01'")).rejects.toThrow("CHECK");
  await expect(run("DELETE FROM events WHERE id = 'timed'")).rejects.toThrow(
    "FOREIGN KEY",
  );
  await expect(run("DELETE FROM categories WHERE id = 'c1'")).rejects.toThrow(
    "FOREIGN KEY",
  );
});
