import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { openLifeLog, runImport } from "../src/lifelog-db";
import { main, prepare, verify } from "../src/main";
import type { OldExport } from "../src/old-export";
import {
  addExpense,
  addFixedCost,
  emptyExport,
  GROUP,
  LIFELOG_SQL,
  oldExport,
  settings,
} from "./fixture";

let dir: string;
let screen: string[];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "account-book-import-"));
  screen = [];
  vi.spyOn(console, "log").mockImplementation((line) => screen.push(line));
  vi.spyOn(console, "error").mockImplementation((line) => screen.push(line));
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true });
});

const path = (file: string) => join(dir, file);
const read = (file: string) => readFileSync(path(file), "utf8");
const hasSql = () => existsSync(path("import.sql"));

function put(old: OldExport = oldExport(), lifelog = LIFELOG_SQL) {
  writeFileSync(path("old.json"), JSON.stringify(old));
  writeFileSync(path("lifelog.sql"), lifelog);
  writeFileSync(
    path("settings.json"),
    JSON.stringify({ ...settings, groupId: GROUP }),
  );
}

/** 本番に入れた後の書き出しの代わり。 */
function putAfter(change = "") {
  const db = openLifeLog(LIFELOG_SQL);
  runImport(db, read("import.sql"));
  db.exec(change);
  const tables = [
    "groups",
    "memberships",
    "categories",
    "transactions",
    "transaction_shares",
    "fixed_costs",
    "fixed_cost_revisions",
    "fixed_cost_shares",
  ];
  const lines = tables.flatMap((table) =>
    db
      .prepare(`SELECT * FROM ${table}`)
      .all()
      .map((row) => {
        const values = Object.values(row).map((value) =>
          typeof value === "string"
            ? `'${value.replaceAll("'", "''")}'`
            : String(value ?? "NULL"),
        );
        return `INSERT INTO ${table} (${Object.keys(row).join()}) VALUES (${values.join()});`;
      }),
  );
  writeFileSync(path("lifelog-after.sql"), lines.join("\n"));
}

test("settings.jsonがなければ、ひな形を作って止まる", () => {
  put();
  rmSync(path("settings.json"));
  expect(prepare(dir)).toBe("needs_settings");
  const template = JSON.parse(read("settings.json"));
  expect(template).toMatchObject({
    oldGroupId: "",
    groupId: GROUP,
    members: { "old-user1": "", "old-user2": "" },
  });
  // 番号だけではだれかわからないので、名前も並べる。
  expect(template.参考.LifeLog).toEqual([
    {
      groupId: GROUP,
      name: "group1",
      members: { user1: "user1", user2: "user2" },
    },
  ]);
  expect(hasSql()).toBe(false);
});

test("合計が合うと、import.sqlとreport.mdができる", () => {
  put();
  expect(prepare(dir)).toBe("ready");
  expect(read("import.sql")).toContain("INSERT INTO transactions");
  expect(read("report.md")).toContain("| 2026-10 | 12,502 | 6,500 | 6,002 |");
  expect(screen.join("\n")).toContain("一致しました");
  expect(screen.join("\n")).toContain("LifeLogに前からある家計簿の記録: 1件");
});

test("変換できない記録があると、前のimport.sqlを消し、理由をreport.mdに書く", () => {
  const old = oldExport();
  addExpense(old, "too-large", [100_000_000, 0]);
  put(old);
  writeFileSync(path("import.sql"), "前に作ったもの");
  expect(main(["prepare"], { LIFELOG_IMPORT_DIR: dir })).toBe(1);
  expect(hasSql()).toBe(false);
  expect(read("report.md")).toContain("（too-large）");
});

test("テーブルに入れられない記録があると、理由をreport.mdに書いて止める", () => {
  const old = emptyExport();
  addExpense(old, "same", [100, 0]);
  addExpense(old, "same", [100, 0]);
  put(old);
  expect(prepare(dir)).toBe("stopped");
  expect(hasSql()).toBe(false);
  expect(read("report.md")).toContain("UNIQUE");
});

test("入れるものがなければ、import.sqlを作らない", () => {
  const old = emptyExport();
  old.categories = [];
  put(old);
  expect(prepare(dir)).toBe("ready");
  expect(hasSql()).toBe(false);
});

test("画面には、金額、名前、メモを出さない", () => {
  put();
  prepare(dir);
  putAfter();
  verify(dir);
  const text = screen.join("\n");
  for (const secret of [
    "1,000",
    "1000",
    "5001",
    "食費",
    "電気",
    "昼ごはん",
    "user1",
    "group1",
  ]) {
    expect(text).not.toContain(secret);
  }
});

test("先にLifeLogに入力した同じ支出と、同じ名前の固定費を、候補に出す", () => {
  const old = emptyExport();
  addExpense(old, "same", [700, 0], { transaction_date: "2026-12-29" });
  addExpense(old, "other-day", [700, 0], { transaction_date: "2026-12-28" });
  addFixedCost(old, "electricity", [3000, 3000]);
  put(
    old,
    `${LIFELOG_SQL}INSERT INTO fixed_costs (id, group_id, name) VALUES ('mine', 'group', '電気');`,
  );
  expect(prepare(dir)).toBe("ready");
  const section = read("report.md")
    .split("\n## ")
    .find((text) => text.startsWith("重複の候補"));
  expect(section).toContain("2026-12-29");
  expect(section).not.toContain("2026-12-28");
  expect(section).toContain("電気");
  expect(screen.join("\n")).toContain("重複の候補: 2件");
});

test("メモが入らない固定費、移さない固定の収入、カテゴリの移す先を一覧に出す", () => {
  put();
  prepare(dir);
  const report = read("report.md");
  expect(report).toContain("| 電気 | 口座振替 |");
  expect(report).toContain("| 給与 | 200,000 | 2026-10 | 終わりなし |");
  expect(report).toContain("| 支出 | 光熱費 | 水道光熱 | 今あるカテゴリ |");
  expect(report).toContain("| 支出 | 旅行 | 旅行 | 新しく足す（非表示） |");
});

test("本番に入れた後の書き出しが合っていれば、verifyが成功する", () => {
  put();
  prepare(dir);
  putAfter();
  expect(verify(dir)).toBe(true);
});

test.each([
  [
    "前からある記録が変わった",
    "UPDATE transactions SET amount = 701 WHERE id = 'existing'",
  ],
  ["前からある記録が消えた", "DELETE FROM transactions WHERE id = 'existing'"],
  ["入れた記録が足りない", "DELETE FROM transactions WHERE id = 'half'"],
  [
    "入れた固定費が足りない",
    "DELETE FROM fixed_costs WHERE id = 'electricity'",
  ],
])("%sとき、verifyは失敗する", (_, change) => {
  put();
  prepare(dir);
  putAfter(change);
  expect(verify(dir)).toBe(false);
});

test("リポジトリの中と、CIでは動かない", () => {
  put();
  expect(main(["prepare"], { LIFELOG_IMPORT_DIR: dir, CI: "true" })).toBe(1);
  mkdirSync(path(".git"));
  expect(main(["prepare"], { LIFELOG_IMPORT_DIR: dir })).toBe(1);
  expect(hasSql()).toBe(false);
  rmSync(path(".git"), { recursive: true });
  expect(main(["prepare"], { LIFELOG_IMPORT_DIR: dir })).toBe(0);
  expect(hasSql()).toBe(true);
});

test("ファイルが足りないときと、知らないコマンドは、理由を出して失敗する", () => {
  expect(main(["prepare"], { LIFELOG_IMPORT_DIR: dir })).toBe(1);
  expect(screen.join("\n")).toContain("old.json");
  expect(main(["import"], { LIFELOG_IMPORT_DIR: dir })).toBe(1);
});

test("settings.jsonの書き方が正しくなければ、中身を画面に出さずに失敗する", () => {
  put();
  writeFileSync(path("settings.json"), '{ "members": { "食費" } }');
  writeFileSync(path("import.sql"), "前に作ったもの");
  expect(main(["prepare"], { LIFELOG_IMPORT_DIR: dir })).toBe(1);
  expect(screen.join("\n")).toContain("settings.json");
  expect(screen.join("\n")).not.toContain("食費");
  expect(hasSql()).toBe(false);
});
