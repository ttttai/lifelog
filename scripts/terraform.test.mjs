import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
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

const token = "secret-api-token";
const digest = createHash("sha256").update(token).digest("hex");
const replies = {
  "/user/tokens/verify": { result: { id: "test-token-id", status: "active" } },
  "/accounts": { result: [{ id: "test-account" }] },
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

/** 偽のsecurity、curl、git、terraformを使って動かす。本物のKeychainとCloudflareには触れない。 */
function run(
  args,
  {
    stored = token,
    api = replies,
    env = {},
    dirty = "",
    head = "a",
    main = "a",
  } = {},
) {
  fake(
    "security",
    `[ "$*" = "find-generic-password -s lifelog-terraform -a api-token -w" ] || exit 2\n[ -n '${stored}' ] || exit 44\necho '${stored}'`,
  );
  const cases = Object.entries(api)
    .map(
      ([path, body]) => `*/client/v4${path}) echo '${JSON.stringify(body)}' ;;`,
    )
    .join("\n");
  fake(
    "curl",
    `echo "$*" >> '${bin}/curl-args'\ngrep -q 'Bearer ${token}' || exit 2\ncase "$*" in\n${cases}\n*) exit 22 ;;\nesac`,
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
    curlArgs: read("curl-args"),
  };
}

test("1つのトークンから要る値を求めて渡し、画面やコマンドの引数には出さない", () => {
  const result = run(["plan"]);
  assert.equal(result.status, 0, result.output);
  assert.match(result.args, /^-chdir=\S*infra plan$/m);
  for (const line of [
    `CLOUDFLARE_API_TOKEN=${token}`,
    "TF_VAR_account_id=test-account",
    "AWS_ENDPOINT_URL_S3=https://test-account.r2.cloudflarestorage.com",
    "AWS_ACCESS_KEY_ID=test-token-id",
    `AWS_SECRET_ACCESS_KEY=${digest}`,
  ]) {
    assert.ok(result.env.split("\n").includes(line), line.split("=")[0]);
  }
  for (const value of [token, digest]) {
    assert.ok(!result.output.includes(value));
    assert.ok(!result.curlArgs.includes(value));
  }
});

for (const [name, options, message] of [
  ["Keychainにない", { stored: "" }, /api-tokenがありません/],
  [
    "期限が切れている",
    {
      api: {
        ...replies,
        "/user/tokens/verify": { result: { id: "x", status: "expired" } },
      },
    },
    /トークンを確かめられません/,
  ],
  ["Cloudflareにつながらない", { api: {} }, /トークンを確かめられません/],
  [
    "アカウントが2つ見える",
    {
      api: { ...replies, "/accounts": { result: [{ id: "a" }, { id: "b" }] } },
    },
    /アカウントを1つに決められません/,
  ],
]) {
  test(`トークンが使えなければ、terraformを動かさない: ${name}`, () => {
    const result = run(["plan"], options);
    assert.equal(result.status, 1);
    assert.match(result.output, message);
    assert.ok(!result.output.includes(token));
    assert.equal(result.args, undefined);
  });
}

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
