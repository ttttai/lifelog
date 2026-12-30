import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";

const workflow = readFileSync(
  new URL("../.github/workflows/ci.yml", import.meta.url),
  "utf8",
);

/** publishのジョブのrunを、ci.ymlから取り出す。ジョブはリポジトリを取り出さないので、別のファイルにできない。 */
function publishScript() {
  const job = workflow.slice(workflow.indexOf("\n  publish:\n"));
  const lines = job.slice(job.indexOf("        run: |\n")).split("\n").slice(1);
  const end = lines.findIndex(
    (line) => line !== "" && !line.startsWith("          "),
  );
  return lines
    .slice(0, end === -1 ? undefined : end)
    .map((line) => line.slice(10))
    .join("\n");
}

let bin;

beforeEach(() => {
  bin = mkdtempSync(join(tmpdir(), "advance-production-"));
});

afterEach(() => {
  rmSync(bin, { recursive: true });
});

/** 偽のghを使う。statusesは、compareを呼ぶたびに前から1つずつ返す。 */
function run({ ref = "exists", statuses = ["ahead"], updateFails = 0 } = {}) {
  const log = join(bin, "log");
  writeFileSync(join(bin, "statuses"), `${statuses.join("\n")}\n`);
  writeFileSync(join(bin, "fails"), String(updateFails));
  writeFileSync(
    join(bin, "gh"),
    `#!/bin/bash
echo "$*" >> '${log}'
update() {
  fails=$(cat '${bin}/fails')
  if [ "$fails" -gt 0 ]; then echo $((fails - 1)) > '${bin}/fails'; echo "gh: Update is not a fast forward (HTTP 422)" >&2; exit 1; fi
}
case "$*" in
*"-X POST"*) update ;;
*"-X PATCH"*) update ;;
*compare/production...new-sha*) head -1 '${bin}/statuses'; sed -i.bak 1d '${bin}/statuses' ;;
*git/ref/heads/production*)
  case "${ref}" in
  missing) echo "gh: Not Found (HTTP 404)" >&2; exit 1 ;;
  error) echo "gh: Server Error (HTTP 500)" >&2; exit 1 ;;
  esac ;;
esac
`,
  );
  chmodSync(join(bin, "gh"), 0o755);
  // GitHub Actionsのbashと同じ設定で動かす。
  const result = spawnSync(
    "bash",
    ["--noprofile", "--norc", "-eo", "pipefail", "-c", publishScript()],
    {
      encoding: "utf8",
      env: {
        PATH: `${bin}:/usr/bin:/bin`,
        GITHUB_REPOSITORY: "owner/repo",
        GITHUB_SHA: "new-sha",
        GITHUB_STEP_SUMMARY: join(bin, "summary"),
        RETRY_SECONDS: "0",
      },
    },
  );
  const calls = existsSync(log)
    ? readFileSync(log, "utf8").trim().split("\n")
    : [];
  return {
    status: result.status,
    output: result.stdout + result.stderr,
    writes: calls.filter((call) => /-X (POST|PATCH)/.test(call)),
  };
}

test("新しいコミットなら、強制せずにproductionを進める", () => {
  const result = run();
  assert.equal(result.status, 0, result.output);
  assert.equal(result.writes.length, 1);
  assert.match(
    result.writes[0],
    /-X PATCH repos\/owner\/repo\/git\/refs\/heads\/production/,
  );
  assert.match(result.writes[0], /-f sha=new-sha/);
  assert.match(result.writes[0], /-F force=false/);
});

test("productionがなければ作る", () => {
  const result = run({ ref: "missing" });
  assert.equal(result.status, 0, result.output);
  assert.equal(result.writes.length, 1);
  assert.match(result.writes[0], /-X POST repos\/owner\/repo\/git\/refs /);
  assert.match(
    result.writes[0],
    /-f ref=refs\/heads\/production -f sha=new-sha/,
  );
});

for (const status of ["identical", "behind"]) {
  test(`先に新しいコミットが進んでいれば、戻さずに成功で終わる: ${status}`, () => {
    const result = run({ statuses: [status] });
    assert.equal(result.status, 0, result.output);
    assert.deepEqual(result.writes, []);
  });
}

test("履歴が分かれていたら、何も書き換えずに失敗する", () => {
  const result = run({ statuses: ["diverged"] });
  assert.notEqual(result.status, 0);
  assert.deepEqual(result.writes, []);
});

test("productionがあるか調べられなければ、何も書き換えずに失敗する", () => {
  const result = run({ ref: "error" });
  assert.notEqual(result.status, 0);
  assert.deepEqual(result.writes, []);
});

test("調べた後にほかの実行が進めたら、調べ直して成功で終わる", () => {
  const result = run({ statuses: ["ahead", "behind"], updateFails: 1 });
  assert.equal(result.status, 0, result.output);
  assert.equal(result.writes.length, 1);
});

test("進められないままなら、失敗で終わる", () => {
  const result = run({
    statuses: ["ahead", "ahead", "ahead", "ahead"],
    updateFails: 9,
  });
  assert.notEqual(result.status, 0);
  assert.equal(result.writes.length, 3);
});

test("publishのジョブは、mainへのpushで、ほかのジョブがすべて成功したときだけ動く", () => {
  const job = workflow.slice(workflow.indexOf("\n  publish:\n"));
  for (const part of [
    "needs: [same-tree, lint, test, e2e]",
    "github.event_name == 'push' && github.ref == 'refs/heads/main'",
    "needs.same-tree.outputs.passed == 'true'",
    "needs.lint.result == 'success' && needs.test.result == 'success' && needs.e2e.result == 'success'",
  ]) {
    assert.ok(job.includes(part), part);
  }
  assert.equal(workflow.match(/contents: write/g)?.length, 1);
});
