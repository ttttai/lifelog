import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import {
  convert,
  type ImportRows,
  KIND_NAMES,
  type Problem,
  type Settings,
} from "./convert";
import { openLifeLog, readCurrent, runImport } from "./lifelog-db";
import type { OldExport } from "./old-export";
import { type Duplicates, toReport, toStoppedReport } from "./report";
import { toSql } from "./sql";
import { differences, lifeLogTotals, oldTotals } from "./totals";

type SettingsFile = Settings & {
  /** 入れる先のLifeLogのグループの番号。 */
  groupId: string;
};

// 自分だけが読めるファイルにする。
const write = (path: string, text: string) =>
  writeFileSync(path, text, { mode: 0o600 });
const readJson = (path: string) => JSON.parse(readFileSync(path, "utf8"));

/** 番号だけではだれかわからないので、名前を並べたひな形にする。 */
function settingsTemplate(old: OldExport, db: DatabaseSync) {
  const groups = db.prepare("SELECT id, name FROM groups").all() as {
    id: string;
    name: string;
  }[];
  const members = db
    .prepare(
      "SELECT id, group_id AS groupId, display_name AS name FROM memberships",
    )
    .all() as { id: string; groupId: string; name: string }[];
  const oldGroups = old.groups.map(({ id, name }) => ({
    oldGroupId: id,
    name,
    members: Object.fromEntries(
      old.members
        .filter(({ group_id }) => group_id === id)
        .map((member) => [member.id, member.display_name]),
    ),
  }));
  const only = <Item>(items: Item[]) =>
    items.length === 1 ? items[0] : undefined;
  return {
    oldGroupId: only(oldGroups)?.oldGroupId ?? "",
    groupId: only(groups)?.id ?? "",
    members: Object.fromEntries(
      oldGroups.flatMap((group) =>
        Object.keys(group.members).map((id) => [id, ""]),
      ),
    ),
    categories: {},
    参考: {
      わが家計: oldGroups,
      LifeLog: groups.map(({ id, name }) => ({
        groupId: id,
        name,
        members: Object.fromEntries(
          members
            .filter(({ groupId }) => groupId === id)
            .map((member) => [member.id, member.name]),
        ),
      })),
    },
  };
}

/** 先にLifeLogに入力していて、取り込むものと同じ記録かもしれないもの。 */
function findDuplicates(
  db: DatabaseSync,
  groupId: string,
  old: OldExport,
  rows: ImportRows,
): Duplicates {
  const oldIds = new Set(
    [...old.transactions, ...old.recurring_transactions].map(({ id }) => id),
  );
  const isMine = ({ id }: { id: string }) => !oldIds.has(id);
  const keyOf = (row: {
    date: string;
    kind: string;
    amount: number;
    category_id: string;
  }) => [row.date, row.kind, row.amount, row.category_id].join("|");

  const incoming = new Set(rows.transactions.map(keyOf));
  const names = new Set(rows.fixedCosts.map(({ name }) => name));
  const transactions = db
    .prepare(
      `SELECT t.id, t.date, t.kind, t.amount, t.category_id, t.note, c.name AS category
       FROM transactions t JOIN categories c ON c.id = t.category_id
       WHERE t.group_id = ? ORDER BY t.date`,
    )
    .all(groupId) as (Duplicates["transactions"][number] & {
    id: string;
    category_id: string;
  })[];
  const fixedCosts = db
    .prepare("SELECT id, name FROM fixed_costs WHERE group_id = ?")
    .all(groupId) as { id: string; name: string }[];
  return {
    transactions: transactions.filter(
      (row) => isMine(row) && incoming.has(keyOf(row)),
    ),
    fixedCosts: fixedCosts.filter((row) => isMine(row) && names.has(row.name)),
  };
}

/** 手元で試し、合計が合ったときだけimport.sqlを作る。 */
export function prepare(dir: string): "ready" | "needs_settings" | "stopped" {
  const at = (file: string) => join(dir, file);
  const old: OldExport = readJson(at("old.json"));
  const db = openLifeLog(readFileSync(at("lifelog.sql"), "utf8"));
  if (!existsSync(at("settings.json"))) {
    const template = settingsTemplate(old, db);
    write(at("settings.json"), `${JSON.stringify(template, null, 2)}\n`);
    console.log(
      "settings.jsonを作りました。グループとメンバーの対応を書いてから、もう一度動かしてください。",
    );
    return "needs_settings";
  }
  const settings: SettingsFile = readJson(at("settings.json"));

  const stop = (problems: Problem[]) => {
    write(at("report.md"), toStoppedReport(problems));
    console.log(
      `取り込めない理由が${problems.length}件あります。report.mdを見てください。`,
    );
    return "stopped" as const;
  };

  const current = readCurrent(db, settings.groupId);
  const converted = convert(old, current, settings);
  if (!converted.ok) return stop(converted.problems);
  const { rows, categoryIds } = converted;
  const duplicates = findDuplicates(db, settings.groupId, old, rows);
  const sql = toSql(rows);
  try {
    runImport(db, sql);
  } catch (error) {
    return stop([{ record: "手元での試し", reason: (error as Error).message }]);
  }
  const totals = lifeLogTotals(db, old, settings);
  const wrong = differences(oldTotals(old, settings, categoryIds), totals);
  if (wrong.length > 0) {
    return stop(
      wrong.map((key) => ({ record: key, reason: "合計か件数が違う" })),
    );
  }

  const memberNames = db
    .prepare(
      "SELECT id, display_name AS name FROM memberships WHERE group_id = ? ORDER BY created_at, id",
    )
    .all(settings.groupId) as { id: string; name: string }[];
  const categories = db.prepare("SELECT id, name FROM categories").all() as {
    id: string;
    name: string;
  }[];
  write(
    at("report.md"),
    toReport({
      old,
      oldGroupId: settings.oldGroupId,
      rows,
      totals,
      members: memberNames,
      categoryNames: new Map(categories.map(({ id, name }) => [id, name])),
      categoryIds,
      duplicates,
    }),
  );
  console.log("手元で試した結果は、「わが家計」と一致しました。");
  console.log(`LifeLogに前からある家計簿の記録: ${current.recordIds.size}件`);
  for (const kind of ["expense", "income"] as const) {
    const count = rows.transactions.filter((row) => row.kind === kind).length;
    console.log(`${KIND_NAMES[kind]}: ${count}件`);
  }
  console.log(`固定費: ${rows.fixedCosts.length}件`);
  console.log(`新しく足すカテゴリ: ${rows.categories.length}件`);
  console.log(
    `重複の候補: ${duplicates.transactions.length + duplicates.fixedCosts.length}件`,
  );
  if (sql === "") {
    console.log("入れるものがないので、import.sqlは作っていません。");
  } else {
    write(at("import.sql"), sql);
    console.log(
      "import.sqlを作りました。入れる前に、report.mdを見てください。",
    );
  }
  return "ready";
}

/** beforeにあった家計簿の行のうち、afterに同じ内容で残っていないものの件数。 */
function changedRows(before: DatabaseSync, after: DatabaseSync): number {
  return [
    "groups",
    "memberships",
    "categories",
    "transactions",
    "transaction_shares",
    "fixed_costs",
    "fixed_cost_revisions",
    "fixed_cost_shares",
  ].reduce((count, table) => {
    const rowsOf = (db: DatabaseSync) =>
      db
        .prepare(`SELECT * FROM ${table}`)
        .all()
        .map((row) => JSON.stringify(row));
    const rows = new Set(rowsOf(after));
    return count + rowsOf(before).filter((row) => !rows.has(row)).length;
  }, 0);
}

/** 本番に入れた後の書き出しが、「わが家計」と一致し、前からある記録も変わっていないか。 */
export function verify(dir: string): boolean {
  const at = (file: string) => join(dir, file);
  const old: OldExport = readJson(at("old.json"));
  const settings: SettingsFile = readJson(at("settings.json"));
  const before = openLifeLog(readFileSync(at("lifelog.sql"), "utf8"));
  const after = openLifeLog(readFileSync(at("lifelog-after.sql"), "utf8"));

  const converted = convert(
    old,
    readCurrent(before, settings.groupId),
    settings,
  );
  if (!converted.ok) {
    console.log("settings.jsonかold.jsonが、入れたときと変わっています。");
    return false;
  }
  const wrong = differences(
    oldTotals(old, settings, converted.categoryIds),
    lifeLogTotals(after, old, settings),
  ).length;
  const changed = changedRows(before, after);
  console.log(
    wrong === 0
      ? "合計と件数は、「わが家計」と一致しました。"
      : `合計か件数が違うところが、${wrong}か所あります。`,
  );
  console.log(
    changed === 0
      ? "前からある記録は変わっていません。"
      : `前からある記録が、${changed}件変わっています。`,
  );
  return wrong === 0 && changed === 0;
}

function isInRepository(dir: string): boolean {
  if (existsSync(join(dir, ".git"))) return true;
  const parent = dirname(dir);
  return parent !== dir && isInRepository(parent);
}

/** 終了コードを返す。 */
export function main(
  args: string[],
  env: Record<string, string | undefined>,
): number {
  const fail = (reason: string) => {
    console.error(reason);
    return 1;
  };
  if (env.CI) return fail("CIでは動かせません。Macで動かしてください。");
  const dir = resolve(
    env.LIFELOG_IMPORT_DIR ?? join(homedir(), "lifelog-import"),
  );
  if (isInRepository(dir)) {
    return fail("家計の記録が入るので、Gitのリポジトリの中には置けません。");
  }
  const [command = ""] = args;
  const inputs: Record<string, string[]> = {
    prepare: ["old.json", "lifelog.sql"],
    verify: ["old.json", "lifelog.sql", "lifelog-after.sql", "settings.json"],
  };
  const needed = inputs[command];
  if (!needed) return fail("使い方: node run.mjs <prepare|verify>");
  if (command === "prepare") {
    // 途中で失敗しても、前に作ったものを今回のものと間違えて入れないようにする。
    rmSync(join(dir, "import.sql"), { force: true });
    rmSync(join(dir, "report.md"), { force: true });
  }
  const missing = needed.filter((file) => !existsSync(join(dir, file)));
  if (missing.length > 0) {
    return fail(`${dir} に、${missing.join("、")}がありません。`);
  }
  try {
    const settings = join(dir, "settings.json");
    if (existsSync(settings)) readJson(settings);
  } catch {
    // 元のエラーには、書いてある名前が入ることがある。
    return fail("settings.jsonの書き方が正しくありません。");
  }
  if (command === "verify") return verify(dir) ? 0 : 1;
  return prepare(dir) === "stopped" ? 1 : 0;
}
