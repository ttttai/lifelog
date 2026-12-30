// 本番に公開してはいけない設定を見つける。公開の前にdeploy-production.shが動かす。
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const LOCAL_DATABASE_ID = "00000000-0000-0000-0000-000000000000";

/** Wranglerと同じ読み方で、apps/api/wrangler.jsoncを読む。 */
export function readDeployConfig() {
  const requireFromApi = createRequire(
    new URL("../apps/api/package.json", import.meta.url),
  );
  const { unstable_readConfig } = requireFromApi("wrangler");
  return unstable_readConfig({
    config: fileURLToPath(
      new URL("../apps/api/wrangler.jsonc", import.meta.url),
    ),
  });
}

/** 公開を止める問題の一覧を返す。なければ空。 */
export function checkDeployConfig(config) {
  const problems = [];
  if ("LOCAL_LOGIN" in (config.vars ?? {})) {
    problems.push("varsにLOCAL_LOGINがあります。仮ログインは公開できません。");
  }
  if (config.keep_vars) {
    problems.push(
      "keep_varsを外してください。管理画面で足した変数が残ります。",
    );
  }
  if (config.preview_urls !== false) {
    problems.push(
      "preview_urlsをfalseにしてください。バージョンごとのURLは使いません。",
    );
  }
  const databases = config.d1_databases ?? [];
  if (databases.length === 0) {
    problems.push("D1の設定がありません。");
  }
  for (const { binding, database_id } of databases) {
    if (!database_id || database_id === LOCAL_DATABASE_ID) {
      problems.push(
        `${binding}のdatabase_idが、ローカル用の仮の値のままです。`,
      );
    }
  }
  return problems;
}

if (import.meta.main) {
  const problems = checkDeployConfig(readDeployConfig());
  for (const problem of problems) {
    console.error(problem);
  }
  process.exitCode = problems.length === 0 ? 0 : 1;
}
