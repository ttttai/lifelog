import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./terraform.sh", import.meta.url));

const keychain = {
  "api-token": "secret-api-token",
  "state-key-id": "secret-key-id",
  "state-key-secret": "secret-key-secret",
  "account-id": "test-account",
  "team-name": "test-team",
};

let bin;

beforeEach(() => {
  bin = mkdtempSync(join(tmpdir(), "terraform-sh-"));
});

afterEach(() => {
  rmSync(bin, { recursive: true });
});

function fake(name, body) {
  writeFileSync(join(bin, name), `#!/bin/bash\n${body}\n`);
  chmodSync(join(bin, name), 0o755);
}

/** 偽のsecurity、git、terraformを使って動かす。本物のKeychainとCloudflareには触れない。 */
function run(
  args,
  { values = keychain, env = {}, dirty = "", head = "a", main = "a" } = {},
) {
  const cases = Object.entries(values)
    .map(([name, value]) => `${name}) echo '${value}' ;;`)
    .join("\n");
  fake(
    "security",
    `[ "$1 $2 $3 $4" = "find-generic-password -s lifelog-terraform -a" ] || exit 2\ncase "$5" in\n${cases}\n*) exit 44 ;;\nesac`,
  );
  fake(
    "git",
    `case "$*" in\n*fetch*) exit 0 ;;\n*status*) printf '%s' '${dirty}' ;;\n*FETCH_HEAD*) echo '${main}' ;;\n*HEAD*) echo '${head}' ;;\nesac`,
  );
  fake("terraform", `echo "$*" > '${bin}/args'\nenv > '${bin}/env'`);
  const result = spawnSync("bash", [script, ...args], {
    encoding: "utf8",
    env: { PATH: `${bin}:/usr/bin:/bin`, ...env },
  });
  const read = (name) => {
    try {
      return readFileSync(join(bin, name), "utf8");
    } catch {
      return undefined;
    }
  };
  return {
    ...result,
    output: result.stdout + result.stderr,
    args: read("args"),
    env: read("env"),
  };
}

test("Keychainの値を環境変数で渡し、画面には出さない", () => {
  const result = run(["plan"]);
  assert.equal(result.status, 0, result.output);
  assert.match(result.args, /^-chdir=\S*infra plan$/m);
  for (const line of [
    "CLOUDFLARE_API_TOKEN=secret-api-token",
    "AWS_ACCESS_KEY_ID=secret-key-id",
    "AWS_SECRET_ACCESS_KEY=secret-key-secret",
    "AWS_ENDPOINT_URL_S3=https://test-account.r2.cloudflarestorage.com",
    "TF_VAR_account_id=test-account",
    "TF_VAR_team_name=test-team",
  ]) {
    assert.ok(result.env.split("\n").includes(line), line.split("=")[0]);
  }
  for (const value of Object.values(keychain)) {
    assert.ok(!result.output.includes(value));
  }
});

test("足りない値は名前だけを出し、terraformを動かさない", () => {
  const { "api-token": _, "team-name": __, ...values } = keychain;
  const result = run(["plan"], { values });
  assert.equal(result.status, 1);
  assert.match(result.output, /api-token/);
  assert.match(result.output, /team-name/);
  assert.doesNotMatch(result.output, /secret-/);
  assert.equal(result.args, undefined);
});

test("手で入れた値を、適用のたびに仮の値へ戻さない", () => {
  const access = readFileSync(
    new URL("../infra/access.tf", import.meta.url),
    "utf8",
  );
  for (const [resource, attribute] of [
    ["cloudflare_zero_trust_access_identity_provider", "config"],
    ["cloudflare_zero_trust_access_policy", "include"],
  ]) {
    const block = access.slice(access.indexOf(`resource "${resource}"`));
    assert.match(
      block.slice(0, block.indexOf("\n}\n")),
      new RegExp(`ignore_changes = \\[${attribute}\\]`),
    );
  }
});

test("空の値も、足りないものとして扱う", () => {
  const result = run(["plan"], {
    values: { ...keychain, "team-name": "" },
  });
  assert.equal(result.status, 1);
  assert.match(result.output, /team-name/);
  assert.equal(result.args, undefined);
});

for (const args of [[], ["destroy"], ["state", "pull"], ["show"]]) {
  test(`使える操作だけを受け付ける: ${args.join(" ") || "引数なし"}`, () => {
    const result = run(args);
    assert.equal(result.status, 1);
    assert.equal(result.args, undefined);
  });
}

for (const option of ["-out=plan.tfplan", "-out", "--out=plan.tfplan"]) {
  test(`planをファイルに保存しない: ${option}`, () => {
    const result = run(["plan", option]);
    assert.equal(result.status, 1);
    assert.equal(result.args, undefined);
  });
}

for (const option of [
  "-destroy",
  "--destroy",
  "-auto-approve",
  "--auto-approve",
]) {
  test(`確認なしの適用と、まとめて消す操作を断る: ${option}`, () => {
    const result = run(["apply", option]);
    assert.equal(result.status, 1);
    assert.equal(result.args, undefined);
  });
}

for (const command of ["plan", "apply", "import", "output"]) {
  test(`CIでは動かさない: ${command}`, () => {
    const result = run([command], { env: { CI: "true" } });
    assert.equal(result.status, 1);
    assert.equal(result.args, undefined);
  });
}

for (const command of ["apply", "import"]) {
  test(`mainと同じコミットで、変更がなければ動かす: ${command}`, () => {
    assert.equal(run([command]).status, 0);
  });

  test(`mainと違うコミットでは動かさない: ${command}`, () => {
    const result = run([command], { head: "b" });
    assert.equal(result.status, 1);
    assert.equal(result.args, undefined);
  });

  test(`コミットしていない変更があれば動かさない: ${command}`, () => {
    const result = run([command], { dirty: " M infra/access.tf" });
    assert.equal(result.status, 1);
    assert.equal(result.args, undefined);
  });
}
