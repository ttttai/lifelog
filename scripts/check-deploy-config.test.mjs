import assert from "node:assert/strict";
import { test } from "node:test";
import { checkDeployConfig, readDeployConfig } from "./check-deploy-config.mjs";

const valid = {
  vars: {},
  preview_urls: false,
  d1_databases: [
    { binding: "DB", database_id: "11111111-2222-3333-4444-555555555555" },
  ],
};

test("公開してよい設定では、問題がない", () => {
  assert.deepEqual(checkDeployConfig(valid), []);
});

for (const [name, change, word] of [
  ["仮ログインを使える", { vars: { LOCAL_LOGIN: "enabled" } }, /LOCAL_LOGIN/],
  ["仮ログインの値が空", { vars: { LOCAL_LOGIN: "" } }, /LOCAL_LOGIN/],
  ["管理画面で足した変数を残す", { keep_vars: true }, /keep_vars/],
  ["バージョンごとのURLを作る", { preview_urls: true }, /preview_urls/],
  [
    "バージョンごとのURLの設定がない",
    { preview_urls: undefined },
    /preview_urls/,
  ],
  [
    "database_idが仮の値",
    {
      d1_databases: [
        { binding: "DB", database_id: "00000000-0000-0000-0000-000000000000" },
      ],
    },
    /database_id/,
  ],
  ["database_idがない", { d1_databases: [{ binding: "DB" }] }, /database_id/],
  ["D1の設定がない", { d1_databases: [] }, /D1/],
]) {
  test(`断る: ${name}`, () => {
    const problems = checkDeployConfig({ ...valid, ...change });
    assert.equal(problems.length, 1);
    assert.match(problems[0], word);
  });
}

test("今のwrangler.jsoncを、Wranglerと同じ読み方で読む", () => {
  const config = readDeployConfig();
  assert.equal(config.name, "lifelog");
  assert.equal(config.workers_dev, true);
  assert.equal(config.preview_urls, false);
  // リクエストのヘッダーにはメールアドレスが入るので、リクエストごとのログは残さない。
  assert.equal(config.observability.enabled, true);
  assert.equal(config.observability.logs.invocation_logs, false);
  // database_idのほかに、公開を止める問題がない。
  assert.deepEqual(
    checkDeployConfig(config).filter(
      (problem) => !problem.includes("database_id"),
    ),
    [],
  );
});
