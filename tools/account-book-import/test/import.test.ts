import type { DatabaseSync } from "node:sqlite";
import { expect, test } from "vitest";
import { convert } from "../src/convert";
import { openLifeLog, readCurrent, runImport } from "../src/lifelog-db";
import type { OldExport } from "../src/old-export";
import { toSql } from "../src/sql";
import { differences, lifeLogTotals, oldTotals } from "../src/totals";
import { GROUP, LIFELOG_SQL, oldExport, settings } from "./fixture";

const convertFor = (db: DatabaseSync, old: OldExport) => {
  const result = convert(old, readCurrent(db, GROUP), settings);
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return result;
};

function imported(old: OldExport = oldExport()) {
  const db = openLifeLog(LIFELOG_SQL);
  const { rows, categoryIds } = convertFor(db, old);
  const sql = toSql(rows);
  runImport(db, sql);
  return { db, old, sql, categoryIds };
}

const TABLES = [
  "categories",
  "transactions",
  "transaction_shares",
  "fixed_costs",
  "fixed_cost_revisions",
  "fixed_cost_shares",
];
const dump = (db: DatabaseSync) =>
  TABLES.map((table) => db.prepare(`SELECT * FROM ${table}`).all());

test("今のグループの内容を、参加した順と並びの順で読む", () => {
  expect(readCurrent(openLifeLog(LIFELOG_SQL), GROUP)).toEqual({
    groupId: GROUP,
    memberIds: ["user1", "user2"],
    categories: [
      { id: "food", kind: "expense", name: "食費", sortOrder: 0 },
      { id: "salary-category", kind: "income", name: "給与", sortOrder: 0 },
      { id: "utilities", kind: "expense", name: "水道光熱", sortOrder: 3 },
    ],
    recordIds: new Set(["existing"]),
  });
});

test("入れると、月、種類、カテゴリ、メンバーごとの件数と合計が一致する", () => {
  const { db, old, categoryIds } = imported();
  const expected = oldTotals(old, settings, categoryIds);
  expect(differences(expected, lifeLogTotals(db, old, settings))).toEqual([]);

  // 比べる値そのものも確かめる。固定の収入は数えない。
  expect(Object.fromEntries(expected)).toEqual({
    // 1,000円、5,001円、動画の500円
    "2026-10|expense|food|all": { count: 3, amount: 6501 },
    "2026-10|expense|food|user1": { count: 2, amount: 3500 },
    "2026-10|expense|food|user2": { count: 2, amount: 3001 },
    "2026-10|expense|utilities|all": { count: 1, amount: 6001 },
    "2026-10|expense|utilities|user1": { count: 1, amount: 3000 },
    "2026-10|expense|utilities|user2": { count: 1, amount: 3001 },
    "2026-11|expense|old-travel|all": { count: 1, amount: 4000 },
    "2026-11|expense|old-travel|user1": { count: 1, amount: 3000 },
    "2026-11|expense|old-travel|user2": { count: 1, amount: 1000 },
    "2026-11|income|old-extra|all": { count: 1, amount: 8000 },
    "2026-11|income|old-extra|user2": { count: 1, amount: 8000 },
    "2026-11|expense|food|all": { count: 1, amount: 500 },
    "2026-11|expense|food|user2": { count: 1, amount: 500 },
    "2026-11|expense|utilities|all": { count: 1, amount: 6001 },
    "2026-11|expense|utilities|user1": { count: 1, amount: 3000 },
    "2026-11|expense|utilities|user2": { count: 1, amount: 3001 },
    "2026-12|expense|utilities|all": { count: 1, amount: 6001 },
    "2026-12|expense|utilities|user1": { count: 1, amount: 3000 },
    "2026-12|expense|utilities|user2": { count: 1, amount: 3001 },
  });
});

test("前からある記録とカテゴリは、入れた後も変わらない", () => {
  const before = dump(openLifeLog(LIFELOG_SQL));
  const after = dump(imported().db);
  before.forEach((rows, index) => {
    expect(after[index]).toEqual(expect.arrayContaining(rows));
  });
});

test("同じSQLを2回入れると失敗し、記録は増えない", () => {
  const { db, sql } = imported();
  const before = dump(db);
  expect(() => runImport(db, sql)).toThrow(/UNIQUE/);
  expect(dump(db)).toEqual(before);
});

test("入れた後に作り直すと、入れるものがない", () => {
  const { db, old } = imported();
  expect(toSql(convertFor(db, old).rows)).toBe("");
});

test("メモの ' と改行と絵文字が、そのまま残る", () => {
  const { db } = imported();
  expect(
    db.prepare("SELECT note FROM transactions WHERE id = 'single'").get(),
  ).toEqual({ note: "it's\n昼ごはん🍙" });
});

test.each([
  "UPDATE transaction_shares SET amount = 2499 WHERE transaction_id = 'half' AND member_id = 'user1'",
  "UPDATE transactions SET category_id = 'utilities' WHERE id = 'single'",
  "DELETE FROM transactions WHERE id = 'income'",
  "UPDATE fixed_costs SET end_month = '2026-11' WHERE id = 'electricity'",
])("LifeLogの内容が違えば、違うキーが出る: %s", (change) => {
  const { db, old, categoryIds } = imported();
  db.exec(change);
  expect(
    differences(
      oldTotals(old, settings, categoryIds),
      lifeLogTotals(db, old, settings),
    ),
  ).not.toEqual([]);
});
