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
import { fileURLToPath } from "node:url";

const script = fileURLToPath(
  new URL("./deploy-production.sh", import.meta.url),
);
const appUrl = "https://lifelog.secret-name.workers.dev";

const STEPS = [
  "pnpm -w run check:deploy",
  "wrangler d1 time-travel info lifelog",
  "wrangler d1 migrations apply lifelog --remote",
  "wrangler deploy",
  "curl /",
  "curl /api/me",
];

let bin;

beforeEach(() => {
  bin = mkdtempSync(join(tmpdir(), "deploy-production-"));
});

afterEach(() => {
  rmSync(bin, { recursive: true });
});

function fake(name, body) {
  writeFileSync(join(bin, name), `#!/bin/bash\n${body}\n`);
  chmodSync(join(bin, name), 0o755);
}

/** 偽のpnpm、wrangler、curlを使って動かす。Cloudflareにはつながない。 */
function run({ env = {}, failAt = "", codes = {} } = {}) {
  const log = join(bin, "log");
  const record = `echo "$line" >> '${log}'\n[ "$line" != '${failAt}' ] || exit 1`;
  fake("pnpm", `line="pnpm $*"\n${record}`);
  fake("wrangler", `line="wrangler $*"\n${record}`);
  fake(
    "curl",
    `for last; do :; done\nline="curl \${last#${appUrl}}"\n${record}\ncase "$line" in\n"curl /") codes=(${[codes.page ?? 302].flat().join(" ")}) ;;\n*) codes=(${[codes.api ?? 302].flat().join(" ")}) ;;\nesac\ncount="$(grep -cxF "$line" '${log}')"\n[ "$count" -le "\${#codes[@]}" ] || count="\${#codes[@]}"\nprintf '%s' "\${codes[count - 1]}"`,
  );
  fake("sleep", "exit 0");
  const result = spawnSync("bash", [script], {
    encoding: "utf8",
    env: {
      PATH: `${bin}:/usr/bin:/bin`,
      WORKERS_CI_BRANCH: "production",
      APP_URL: appUrl,
      ...env,
    },
  });
  return {
    status: result.status,
    output: result.stdout + result.stderr,
    calls: existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [],
  };
}

test("設定の確認、復元の位置、テーブル、Worker、公開の後の確認の順に動かす", () => {
  const result = run();
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(result.calls, STEPS);
});

for (const [index, step] of STEPS.slice(0, 4).entries()) {
  test(`失敗したら、その先に進まない: ${step}`, () => {
    const result = run({ failAt: step });
    assert.notEqual(result.status, 0);
    assert.deepEqual(result.calls, STEPS.slice(0, index + 1));
  });
}

for (const [name, env] of [
  ["production以外のブランチ", { WORKERS_CI_BRANCH: "main" }],
  ["ブランチがわからない", { WORKERS_CI_BRANCH: "" }],
  ["APP_URLがない", { APP_URL: "" }],
  ["APP_URLがhttpsではない", { APP_URL: "http://localhost:8787" }],
  ["APP_URLの末尾に/がある", { APP_URL: `${appUrl}/` }],
]) {
  test(`何もせずに失敗する: ${name}`, () => {
    const result = run({ env });
    assert.notEqual(result.status, 0);
    assert.deepEqual(result.calls, []);
  });
}

for (const [name, codes] of [
  ["ログインせずに画面が開ける", { page: 200 }],
  ["ログインせずにAPIが使える", { api: 200 }],
  ["画面がサーバーのエラーになる", { page: 500 }],
  ["つながらない", { page: "000" }],
  ["404のまま変わらない", { page: 404 }],
  ["404の後に、ログインせずに画面が開ける", { page: [404, 200] }],
]) {
  test(`公開の後の確認で失敗にする: ${name}`, () => {
    const result = run({ codes });
    assert.notEqual(result.status, 0);
  });
}

test("URLが有効になるまでの404は、待って確かめ直す", () => {
  const result = run({ codes: { page: [404, 404, 302] } });
  assert.equal(result.status, 0, result.output);
  assert.deepEqual(result.calls.slice(4), [
    "curl /",
    "curl /",
    "curl /",
    "curl /api/me",
  ]);
});

test("ログインせずに開けたら、待たずに失敗にする", () => {
  const result = run({ codes: { page: 200 } });
  assert.deepEqual(result.calls.slice(4), ["curl /"]);
});

test("APIが401を返すのは正しい", () => {
  assert.equal(run({ codes: { api: 401 } }).status, 0);
});

test("アプリのURLをログに出さない", () => {
  for (const codes of [{}, { page: 200 }, { api: 200 }]) {
    assert.ok(!run({ codes }).output.includes("secret-name"));
  }
});
