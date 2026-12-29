# LifeLog 土台 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 画面、API、D1が1つのWorkerとしてローカルで動き、層のルールとテストがCIで守られる状態を作る。

**Architecture:** pnpmモノレポ。`packages/domain`は依存なしの業務ルール、`packages/contract`はAPIの入出力の形。`apps/api`は機能ごとに`presentation → application ← infrastructure`とし、`index.ts`だけが実装を組み立てる。`apps/web`は機能ごとに分け、`app/`で組み合わせる。

**Tech Stack:** TypeScript、React、Vite、Tailwind CSS、Hono、Zod、Cloudflare Workers、D1、Vitest、Playwright、Biome

**Spec:** `docs/superpowers/specs/2026-12-29-lifelog-mvp-design.md`（原本: https://claude.ai/artifact/UBxJiHAmJYbsE7oaCEmTT4 。Task 1でリポジトリに写す）

## Global Constraints

- リポジトリは`ttttai/lifelog`、作業フォルダはMacの`~/Desktop/lifelog`。
- 1つのTaskを1つのsub issue、1つのブランチ、1つのPRにする。前のPRがマージされる前に次へ進むときは、前のブランチから分岐し、PRのマージ先も前のブランチにする。マージは利用者が行う。
- `packages/domain`の`dependencies`は空にする。
- `application`と`domain`から、`hono`、`drizzle-orm`、`cloudflare:*`、`infrastructure`を読み込まない。
- 家計簿の機能名は`account-book`とする。`ledger`は使わない。
- 週は日曜始まり。月の表示は必ず6週（42日）にする。日付は`YYYY-MM-DD`、月は`YYYY-MM`の文字列で扱う。
- バージョン（2026-12-29にnpmで確認）: typescript 7.1、vite 8.4、react 19.3、hono 5.0、zod 4.6、wrangler 4.177、vitest 5.1、@cloudflare/vitest-plugin 1.13、@biomejs/biome 2.6、@playwright/test 1.66、tailwindcss 4.3、pnpm 12.31。Node.jsは26系のLTS。`package.json`の`devEngines.runtime`に書き、pnpmがプロジェクト内に用意する。
- PRの本文は「背景」「変更内容」「受け入れ条件」「確認したこと」の4つ。文章はyomiyasuで推敲し、画面の変更には画像かGIFを付ける。

## Review Focus

- 年をまたぐ月（12月、1月）: 前後の年の日付が正しく並ぶ。（Task 1）
- 1日が日曜で28日しかない月（2026年2月）: 4週に縮まず、6週のまま表示される。（Task 1）
- 存在しない`/api/...`: 画面のHTMLではなく、JSONの404が返る。（Task 2）
- `/todos`のようなURLを直接開く、または再読み込みする: 404にならず画面が開く。（Task 5）
- APIにつながらない: 白い画面にならず、つながらないことが表示される。（Task 3）

---

### Task 1: モノレポと月の日付計算

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `biome.json`, `.node-version`, `.gitignore`
- Create: `docs/superpowers/specs/2026-12-29-lifelog-mvp-design.md`, `docs/superpowers/plans/2026-12-29-foundation.md`
- Create: `packages/domain/package.json`, `packages/domain/src/calendar/month-grid.ts`
- Test: `packages/domain/src/calendar/month-grid.test.ts`

**Interfaces:**
- Produces: `type YearMonth = string`（`YYYY-MM`）、`type LocalDate = string`（`YYYY-MM-DD`）、`monthGrid(month: YearMonth): LocalDate[]`。パッケージ名は`@lifelog/domain`。
- Produces: ルートのスクリプト`pnpm lint`、`pnpm typecheck`、`pnpm test`（全パッケージを順に実行）。

- [ ] **Step 1: ワークスペースを作る。** 対象は`apps/*`、`packages/*`。`packages/*`はビルドせず、`exports`で`./src/index.ts`を直接指す。`tsconfig.base.json`は`strict`、`noUncheckedIndexedAccess`を有効にする。
- [ ] **Step 2: 失敗するテストを書く**

```ts
test.each([
  ["2027-01", "2026-12-27", "2027-02-06"],
  ["2026-12", "2026-11-29", "2027-01-09"],
  ["2026-02", "2026-02-01", "2026-03-14"],
])("%s は日曜始まりの42日になる", (month, first, last) => {
  const days = monthGrid(month);
  expect(days).toHaveLength(42);
  expect(days[0]).toBe(first);
  expect(days[41]).toBe(last);
  expect(new Set(days).size).toBe(42);
});

test("月の形式が違えばRangeErrorを投げる", () => {
  expect(() => monthGrid("2027-13")).toThrow(RangeError);
});
```

- [ ] **Step 3: 失敗を確認する。** Run: `pnpm --filter @lifelog/domain test` Expected: `monthGrid`がないためFAIL
- [ ] **Step 4: `monthGrid(month: YearMonth): LocalDate[]`を実装する。** 端末のタイムゾーンに左右されないよう、計算は`Date.UTC`だけで行う。
- [ ] **Step 5: 成功を確認する。** Run: `pnpm lint && pnpm typecheck && pnpm test` Expected: すべてPASS
- [ ] **Step 6: コミットする。** `git commit -m "feat: モノレポと月の日付計算を追加"`

### Task 2: 3層のAPIとD1の接続確認

**Files:**
- Create: `packages/contract/package.json`, `packages/contract/src/health.ts`
- Create: `apps/api/package.json`, `apps/api/wrangler.jsonc`, `apps/api/vitest.config.ts`, `apps/api/src/index.ts`, `apps/api/src/app.ts`
- Create: `apps/api/src/modules/health/application/check-health.ts`, `.../presentation/routes.ts`, `.../infrastructure/d1-database-ping.ts`
- Test: `apps/api/src/modules/health/application/check-health.test.ts`, `apps/api/test/health.test.ts`

**Interfaces:**
- Produces（`@lifelog/contract`）: `healthResponseSchema`、`type HealthResponse = { status: "ok" | "degraded"; database: "ok" | "unavailable" }`
- Produces（`check-health.ts`）: `interface DatabasePing { ping(): Promise<void> }`、`checkHealth(deps: { database: DatabasePing }): Promise<HealthResult>`。`HealthResult`は`HealthResponse`と同じ形で、`application`内に定義する。
- Produces（`d1-database-ping.ts`）: `createD1DatabasePing(db: D1Database): DatabasePing`
- Produces（`routes.ts`）: `healthRoutes(deps: { database: DatabasePing })`（Honoのルート）
- Produces（`app.ts`）: `createApp(deps: { database: DatabasePing })`。`index.ts`はリクエストの`env.DB`から実装を作り、`createApp`に渡す。
- D1のbinding名は`DB`、データベース名は`lifelog`。

- [ ] **Step 1: 失敗するテストを書く**

```ts
// check-health.test.ts: DBなしで動く
test("DBにつながればok", async () => {
  expect(await checkHealth({ database: { ping: async () => {} } }))
    .toEqual({ status: "ok", database: "ok" });
});
test("DBにつながらなければdegraded", async () => {
  const database = { ping: async () => { throw new Error("down"); } };
  expect(await checkHealth({ database }))
    .toEqual({ status: "degraded", database: "unavailable" });
});

// health.test.ts: Workersの実行環境とローカルのD1で動かす
test("GET /api/health は200とokを返す", async () => {
  const res = await exports.default.fetch("http://localhost/api/health");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ status: "ok", database: "ok" });
});
test("存在しないAPIはJSONの404を返す", async () => {
  const res = await exports.default.fetch("http://localhost/api/unknown");
  expect(res.status).toBe(404);
  expect(await res.json()).toEqual({ error: { code: "not_found" } });
});
```

`exports`は`cloudflare:workers`から読み込む。導入した版で使えない場合は、`cloudflare:test`の`SELF.fetch`に替える。

- [ ] **Step 2: 失敗を確認する。** Run: `pnpm --filter @lifelog/api test` Expected: モジュールがないためFAIL
- [ ] **Step 3: 上のInterfacesのとおり実装する。** `ping`は`SELECT 1`を実行する。`degraded`のときのHTTPステータスは503にする。`vitest.config.ts`は`@cloudflare/vitest-plugin`の`cloudflareTest`で`wrangler.jsonc`を読む。
- [ ] **Step 4: 成功を確認する。** Run: `pnpm --filter @lifelog/api test` Expected: 4件PASS
- [ ] **Step 5: コミットする。** `git commit -m "feat: 3層のAPIとD1の接続確認を追加"`

### Task 3: 画面の土台

**Files:**
- Create: `apps/web/package.json`, `apps/web/index.html`, `apps/web/vite.config.ts`, `apps/web/src/main.tsx`, `apps/web/src/index.css`
- Create: `apps/web/src/app/app.tsx`, `apps/web/src/lib/api-client.ts`, `apps/web/src/features/health/health-status.tsx`
- Modify: `apps/api/wrangler.jsonc`, `package.json`
- Test: `apps/web/src/features/health/health-status.test.tsx`

**Interfaces:**
- Consumes: `healthResponseSchema`（Task 2）
- Produces: `fetchJson<T>(path: string, schema: z.ZodType<T>): Promise<T>`。2xx以外と形の違う応答では`ApiError`を投げる。
- Produces: `<HealthStatus load={() => Promise<HealthResponse>} />`
- Produces: `pnpm dev`（画面はViteの5173番、APIはwranglerの8787番。`/api`はViteから8787番へ中継する）、`pnpm build`（`apps/web/dist`を作る）、`pnpm preview`（ビルドした画面とAPIを1つのWorkerとして8787番で動かす）

- [ ] **Step 1: 失敗するテストを書く**

```tsx
test("つながったことを表示する", async () => {
  render(<HealthStatus load={async () => ({ status: "ok", database: "ok" })} />);
  expect(await screen.findByText("APIとデータベースにつながりました")).toBeVisible();
});
test("つながらないことを表示する", async () => {
  render(<HealthStatus load={async () => { throw new Error("offline"); }} />);
  expect(await screen.findByRole("alert")).toHaveTextContent("サーバーにつながりません");
});
```

- [ ] **Step 2: 失敗を確認する。** Run: `pnpm --filter @lifelog/web test` Expected: `HealthStatus`がないためFAIL
- [ ] **Step 3: 実装する。** `useEffect`は使わず（Task 4でlintのエラーにする）、`load`はTanStack Queryの`useQuery`で呼ぶ。`QueryClientProvider`は`main.tsx`に置き、上のテストでは`render`のときに包む。`App`は見出し「LifeLog」と`HealthStatus`だけを表示する。`<html lang="ja">`にする。
- [ ] **Step 4: 1つのWorkerで配信する設定を加える。** `apps/api/wrangler.jsonc`の`assets`を次の値にする。

```jsonc
"assets": {
  "directory": "../web/dist",
  "not_found_handling": "single-page-application",
  "run_worker_first": ["/api/*"]
}
```

- [ ] **Step 5: 成功を確認する。** Run: `pnpm --filter @lifelog/web test` Expected: 2件PASS。続けて`pnpm build && pnpm preview`で`http://localhost:8787`を開き、「APIとデータベースにつながりました」が見えることを確かめる。
- [ ] **Step 6: コミットする。** `git commit -m "feat: 画面の土台を追加し、APIと1つのWorkerで配信"`

### Task 4: 層のルールをlintで守る

**Files:**
- Modify: `biome.json`, `package.json`
- Create: `scripts/check-layer-rules.mjs`, `docs/coding-rules.md`
- Modify: `AGENTS.md`
- Create: `tests/layer-rules/`（わざとルールに反したファイル。通常のlintの対象から外す）

**Interfaces:**
- Produces: `pnpm lint:layers`。違反用のファイルでlintが失敗することを確かめるスクリプト。

依存の向きのルールは次の5つ。Biomeの`noRestrictedImports`を、場所ごとの`overrides`で設定する。どれも警告ではなくエラーにし、CIでも`pnpm lint`と`pnpm lint:layers`を必ず実行する。

| 場所 | 読み込めないもの |
| --- | --- |
| `packages/domain` | すべての外部パッケージ、`apps/*`、`@lifelog/contract` |
| `apps/api/**/application` | `hono`、`drizzle-orm`、`cloudflare:*`、`presentation`、`infrastructure` |
| `apps/api/**/presentation` | `drizzle-orm`、`infrastructure` |
| `apps/api/src/modules/<機能>` | ほかの機能のフォルダ |
| `apps/web/src/features/<機能>` | ほかの機能のフォルダ、`app/` |

加えて、`apps/web`での`useEffect`の直接の使用をエラーにする。`import { useEffect } from "react"`、`React.useEffect`、名前空間や別名での読み込みのどれも対象にする。外部との同期などで必要な場合は、`apps/web/src/lib/effects/`の共通フックだけで使い、理由をコメントで残す。この場所は、必要になるまで作らない。

次の3つもlintのエラーにする。

- `any`の使用
- 理由を書いていない、lintの無効化コメント
- 循環import

`application`では、importなしで使える`D1Database`や`Env`などの型も使えないようにする。

ルールと理由、lintで判断できずレビューで見る点は、`docs/coding-rules.md`にまとめる。`AGENTS.md`の「設計」にある具体的なルールはそこへ移し、`AGENTS.md`にはリンクだけを置く。Codexが読む「Code Review Rules」は短いまま残す。

- [ ] **Step 1: 上の表の各行、`useEffect`の各書き方、ほかの3つのルールに違反ファイルを1つずつ置き、すべてでlintが失敗することを期待する`check-layer-rules.mjs`を書く。** 1つでも通れば、そのファイル名を出して終了コード1で終わる。
- [ ] **Step 2: 失敗を確認する。** Run: `pnpm lint:layers` Expected: 違反がまだ検出されないためFAIL
- [ ] **Step 3: `biome.json`にルールを加える。** Biomeの設定で表せない行があれば、その行だけ`check-layer-rules.mjs`で読み込み先を調べる。
- [ ] **Step 4: 成功を確認する。** Run: `pnpm lint && pnpm lint:layers` Expected: どちらもPASS
- [ ] **Step 5: コミットする。** `git commit -m "chore: 層の依存ルールをlintで確認"`

### Task 5: E2E、CI、進め方のルール

**Files:**
- Create: `playwright.config.ts`, `tests/e2e/smoke.spec.ts`, `.github/workflows/ci.yml`
- Create: `CLAUDE.md`（内容は`@AGENTS.md`の1行）, `.github/pull_request_template.md`, `.github/ISSUE_TEMPLATE/feature.md`
- Modify: `AGENTS.md`, `README.md`（どちらも作成済み。今ある決まりは残す）

**Interfaces:**
- Consumes: `pnpm build`、`pnpm preview`（Task 3）、`pnpm lint:layers`（Task 4）
- Produces: `pnpm test:e2e`。画面の幅は375×812と1280×800の2種類。

- [ ] **Step 1: 失敗するテストを書く**

```ts
for (const path of ["/", "/todos"]) {
  test(`${path} を直接開いて再読み込みしても画面が出る`, async ({ page }) => {
    await page.goto(path);
    await page.reload();
    await expect(page.getByRole("heading", { name: "LifeLog" })).toBeVisible();
    await expect(page.getByText("APIとデータベースにつながりました")).toBeVisible();
  });
}
```

- [ ] **Step 2: Playwrightの設定がないため失敗することを確認し、`webServer`で`pnpm preview`を起動する設定を加える。** Run: `pnpm build && pnpm test:e2e` Expected: 2つの幅で計4件PASS
- [ ] **Step 3: CIを作る。** PRと`main`へのpushで動かす。lintと型検査、単体テスト、E2Eの3つのジョブを並列にする。E2Eが失敗したときは画像とtraceを残す。
- [ ] **Step 4: `AGENTS.md`に、次のうちまだ書かれていない決まりを足す。`README.md`には、ローカルで動かす手順と確認用のコマンドを書く。**
  - 実装の前にgrill meで仕様を固め、superpowersで計画、実装、確認を行う。仕様は`docs/superpowers/specs`、計画は`docs/superpowers/plans`に残す。
  - 作業はissueから始める。親issueの下にsub issueを作り、1つのsub issueを1つのPRにする。
  - PRの本文は「背景」「変更内容」「受け入れ条件」「確認したこと」の4つにし、yomiyasuで推敲する。
  - 画面を変えたPRには画像を、画面の移り変わりがあるPRにはGIFを本文に付ける。画像は`pr-assets`ブランチに置き、本文から参照する。
  - issueは、それだけ読めば何を作るか決まる詳しさで書く。仕様書にないことは推測で決めず、「未決定の点」に書いて利用者に確認する。
  - レビューは、superpowersのレビュー、PR、Codexのレビュー、指摘への対応の順に進める。Codexとの往復は2回までとし、意見が割れたら利用者が判断する。マージは利用者が行う。
- [ ] **Step 5: PRのテンプレートに、4つの見出しをこの順で置く。issueのテンプレートには「背景と目的」「仕様」「対象外」「受け入れ条件」「関連資料」「未決定の点」を置く。**
- [ ] **Step 6: 全体を確認する。** Run: `pnpm lint && pnpm lint:layers && pnpm typecheck && pnpm test && pnpm build && pnpm test:e2e` Expected: すべてPASS。PRのCIも3つのジョブがすべて成功する。
- [ ] **Step 7: コミットする。** `git commit -m "chore: E2E、CI、開発の進め方を追加"`
