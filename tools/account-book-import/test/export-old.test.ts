import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";

const SCRIPT = join(import.meta.dirname, "../export-old.sh");
const URL = "postgresql://dummy-user:dummy-password@dummy-host:5432/postgres";

let root: string;
const at = (name: string) => join(root, name);

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "export-old-"));
  for (const name of ["bin", "old", "out", "backup"]) mkdirSync(at(name));
  writeFileSync(at("old/.env"), `OTHER=1\nPROD_DB_URL=${URL}\n`);
});
afterEach(() => rmSync(root, { recursive: true }));

/** 取り出しとコピーで、違う動きをする偽のdocker。 */
const byCommand = (json: string, dump: string) =>
  `case "$*" in *pg_dump*) ${dump};; *) ${json};; esac`;

/** 偽のdockerを使って動かす。 */
function run(docker: string, env: Record<string, string> = {}) {
  writeFileSync(at("bin/docker"), `#!/bin/bash\n${docker}\n`, { mode: 0o755 });
  const { status, stdout, stderr } = spawnSync("bash", [SCRIPT, at("old")], {
    encoding: "utf8",
    env: {
      PATH: `${at("bin")}:${process.env.PATH}`,
      LIFELOG_IMPORT_DIR: at("out"),
      ACCOUNT_BOOK_BACKUP_DIR: at("backup"),
      ...env,
    },
  });
  return { status, screen: stdout + stderr };
}

test("old.jsonと、全体のコピーを作る。接続情報は引数に書かない", () => {
  const { status, screen } = run(
    `echo "$*" >> ${at("args")}; echo "$PROD_DB_URL" > ${at("url")}; ${byCommand(
      `cat > ${at("sql")}; echo '{"groups":[]}'`,
      "echo 'COPY public.budgets'",
    )}`,
  );
  expect(status).toBe(0);
  expect(readFileSync(at("out/old.json"), "utf8")).toBe('{"groups":[]}\n');
  expect(readdirSync(at("out"))).toEqual(["old.json"]);
  expect(readdirSync(at("backup"))).toEqual(["account-book.sql"]);
  expect(readFileSync(at("backup/account-book.sql"), "utf8")).toBe(
    "COPY public.budgets\n",
  );
  expect(readFileSync(at("sql"), "utf8")).toContain("READ ONLY");
  expect(readFileSync(at("url"), "utf8").trim()).toBe(URL);
  expect(readFileSync(at("args"), "utf8")).not.toContain("dummy");
  expect(screen).not.toContain("dummy");
});

test.each([
  ["途中で失敗した", `echo '{"gro'; echo "failed: $PROD_DB_URL" >&2; exit 3`],
  ["何も出なかった", "exit 0"],
])("%sとき、前のold.jsonを残し、接続情報を画面に出さない", (_, docker) => {
  writeFileSync(at("out/old.json"), "前のもの");
  const { status, screen } = run(docker);
  expect(status).toBe(1);
  expect(readFileSync(at("out/old.json"), "utf8")).toBe("前のもの");
  expect(existsSync(at("out/old.json.partial"))).toBe(false);
  expect(screen).not.toContain("dummy");
});

test("コピーに失敗したとき、前のコピーを残し、接続情報を画面に出さない", () => {
  writeFileSync(at("backup/account-book.sql"), "前のもの");
  const { status, screen } = run(
    byCommand(
      "echo '{}'",
      'echo COPY; echo "failed: $PROD_DB_URL" >&2; exit 1',
    ),
  );
  expect(status).toBe(1);
  expect(readdirSync(at("backup"))).toEqual(["account-book.sql"]);
  expect(readFileSync(at("backup/account-book.sql"), "utf8")).toBe("前のもの");
  expect(screen).toContain("コピー");
  expect(screen).not.toContain("dummy");
});

test.each(["out", "backup"])(
  "CIと、%sがリポジトリの中のときは動かない",
  (dir) => {
    const docker = `touch ${at("called")}; echo '{}'`;
    expect(run(docker, { CI: "true" }).status).toBe(1);
    spawnSync("git", ["init", "-q", at(dir)]);
    expect(run(docker).status).toBe(1);
    expect(existsSync(at("called"))).toBe(false);
  },
);
