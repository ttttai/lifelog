import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { Current } from "./convert";

const MIGRATIONS = join(import.meta.dirname, "../../../apps/api/migrations");

/** 本番と同じテーブルをメモリの中に作り、書き出した行を入れる。 */
export function openLifeLog(dataSql: string): DatabaseSync {
  // 書き出しでは、参照する表より先に行が出ることがある。利用者の表は書き出さない。
  const db = new DatabaseSync(":memory:", {
    enableForeignKeyConstraints: false,
  });
  const files = readdirSync(MIGRATIONS).filter((file) => file.endsWith(".sql"));
  for (const file of files.toSorted()) {
    db.exec(readFileSync(join(MIGRATIONS, file), "utf8"));
  }
  db.exec(dataSql);
  db.exec("PRAGMA foreign_keys = ON");
  return db;
}

/** 途中で失敗したら、入れる前に戻して例外を投げる。 */
export function runImport(db: DatabaseSync, sql: string): void {
  db.exec("BEGIN");
  try {
    db.exec(sql);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function readCurrent(db: DatabaseSync, groupId: string): Current {
  const members = db
    .prepare(
      "SELECT id FROM memberships WHERE group_id = ? ORDER BY created_at, id",
    )
    .all(groupId) as { id: string }[];
  // 同じ名前のカテゴリがあれば、表示中のものを先に使う。
  const categories = db
    .prepare(
      `SELECT id, kind, name, sort_order AS sortOrder FROM categories
       WHERE group_id = ? AND kind IN ('expense', 'income')
       ORDER BY hidden_at IS NOT NULL, sort_order, kind, id`,
    )
    .all(groupId) as Current["categories"];
  const records = db
    .prepare("SELECT id FROM transactions UNION SELECT id FROM fixed_costs")
    .all() as { id: string }[];
  return {
    groupId,
    memberIds: members.map(({ id }) => id),
    categories: categories.map((category) => ({ ...category })),
    recordIds: new Set(records.map(({ id }) => id)),
  };
}
