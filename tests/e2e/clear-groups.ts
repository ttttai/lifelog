import { execFileSync } from "node:child_process";

// グループのデータのテーブル。参照している側から順に消すので、増えたら先頭に近い所に足す。
const GROUP_TABLES = [
  "line_links",
  "budget_items",
  "budgets",
  "asset_balances",
  "asset_accounts",
  "fixed_cost_shares",
  "fixed_cost_revisions",
  "fixed_costs",
  "transaction_shares",
  "transactions",
  "todos",
  "events",
  "categories",
  "invitations",
  "memberships",
  "groups",
];

// 利用者は3人だけで、グループは画面から消せないので、DBを空にするときに使う。
export function clearGroups() {
  execFileSync(
    "pnpm",
    [
      "--filter",
      "@lifelog/api",
      "exec",
      "wrangler",
      "d1",
      "execute",
      "DB",
      "--local",
      "--persist-to",
      ".wrangler/e2e",
      "--command",
      GROUP_TABLES.map((table) => `DELETE FROM ${table};`).join(" "),
    ],
    { stdio: "pipe", env: { ...process.env, WRANGLER_HIDE_BANNER: "true" } },
  );
}
