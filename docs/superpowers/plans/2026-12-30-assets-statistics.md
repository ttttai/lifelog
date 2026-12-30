# 資産と統計 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 月末の資産額の記録と推移、家計簿の月ごとの収支を見られるようにする。

**Architecture:** 計算と入力の決まりを `packages/domain`、型と検証を `packages/contract` に置く。APIは `assets` の機能を新しく作り、統計は `account-book` に足す。画面は `features/assets` と `features/statistics` に分け、家計簿のカードは `app/` でつなぐ。

**Tech Stack:** 今あるもの（React、TanStack Router、TanStack Query、Hono、Drizzle、D1、Zod）だけ。グラフのライブラリは足さない。

**Spec:** `docs/superpowers/specs/2026-12-30-assets-statistics-design.md`

## Global Constraints

- マイグレーションは `0010` の1つ。表を足すだけで、今ある表は変えない。
- 公開リポジトリなので、氏名、実際の金額、実際の口座名を書かない。見本は「A銀行」「C証券」などの架空のものにする。
- 自動のやり直しや、同時の保存の細かな場合分けは作らない。
- グループのデータを扱う保存の関数は、最初の引数で `GroupAccess` を受け取る。
- 画面で `useEffect` を使わない。
- コードのコメント、issue、PRは日本語で書く。
- タスクごとに `pnpm lint`、`pnpm lint:layers`、`pnpm typecheck`、`pnpm test` を通してからコミットする。
- 入口のカードは最後に足す。途中までマージしても、作りかけの画面へは進めない。

## Review Focus

- ほかのグループの口座の番号を混ぜて保存する: 何も保存せずに断る。（Task 1）
- 記録のない月をはさんだとき: 0円の棒にせず、比べる相手の月を書く。（Task 1、2）
- 金額を消したまま保存する: 0円にせず、入力するように伝える。（Task 3）
- 口座を足した後も、それまでに直した金額が残る。（Task 3）
- 今年の、これからの月の固定費が、年の合計に入らない。（Task 4）

---

### Task 1: 資産の計算、データベース、API

**Files:**
- Create: `packages/domain/src/assets/{asset-account-rules,asset-record-rules,asset-totals}.ts` と各テスト、`packages/contract/src/assets.ts`、`apps/api/src/modules/assets/{application/{asset-repository,assets},infrastructure/d1-asset-repository,presentation/asset-routes}.ts`、`apps/api/migrations/0010_assets.sql`
- Modify: `schema.ts`、`app.ts`、`index.ts`、`packages/*/src/index.ts`、`apps/api/test/create-test-app.ts`、`tests/e2e/clear-groups.ts`
- Test: `apps/api/test/{assets,assets-migration}.test.ts`

**Interfaces（Produces）:**

```ts
// domain
const ASSET_KINDS = ["bank", "securities", "pension", "cash"] as const;
type AssetAccountDraft = { name: string; kind: AssetKind; memberId: string | null };
type AssetBalance = { accountId: string; amount: number };
type AssetRecord = { month: YearMonth; balances: AssetBalance[] };
function checkAssetAccount(draft: AssetAccountDraft): Result<AssetAccountDraft>;
function assetAmountProblem(amount: number): AmountProblem | undefined;
/** memberIdを省くと全体。二人の口座は全体にだけ入る。 */
function accountsFor<A extends { memberId: string | null }>(accounts: A[], memberId?: string): A[];
/** 渡した口座の分だけを足す。 */
function assetTotal(record: AssetRecord, accounts: { id: string }[]): number;
function monthToRecord(today: LocalDate, recorded: YearMonth[]): YearMonth | undefined;
// contract
type AssetsResponse = { accounts: AssetAccount[]; records: AssetRecord[] }; // 口座は種類と作った順、記録は月の順
```

- [ ] `accountsFor`、`assetTotal`、`monthToRecord` のテストを書いて失敗を確かめ、実装する。`monthToRecord("2027-01-15", ["2026-11"])` は `2026-12`、`("2027-01-16", ["2026-11"])` は `2027-01`、`("2027-01-05", ["2026-12"])` は `2027-01`、両方あれば `undefined`。
- [ ] 表を足し、`pnpm db:generate --name assets` でマイグレーションを作る。今ある表の行と定義が変わらないことをテストする。
- [ ] APIのテストを書いて失敗を確かめ、実装する。別のグループの口座、メンバーでない持ち主、範囲外の金額と月、口座を消したときの金額を含める。
- [ ] すべての確認を通してコミットする。

### Task 2: 資産の画面と、種類の画面

**Files:**
- Create: `apps/web/src/features/assets/{asset-queries,asset-series,asset-colors}.ts`、`{assets-screen,asset-kind-screen,asset-chart,range-switch}.tsx`、`apps/web/src/lib/chart-scale.ts`、`apps/web/src/app/{asset-routes.tsx,asset-search.ts,assets.test.tsx}`
- Modify: `router.tsx`、`sub-header.tsx`（`BackLink` に `search`）

**Interfaces（Produces）:**

```ts
/** 目盛り。0から、一番大きい金額以上まで、きりのよい間隔で2〜4つ。 */
function axisTicks(max: number): number[];
/** 目盛りの名前。80万、1,200万、1.5億。 */
function axisLabel(amount: number): string;
```

- [ ] `axisTicks(7_825_000)` は `[0, 200万, 400万, 600万, 800万]` になることなどをテストしてから実装する。
- [ ] 画面のテスト（合計、前月より、月と期間とメンバーの切り替え、記録のない月、記録がないとき）を書き、実装する。

### Task 3: 月末の記録と、口座の追加と編集

**Files:**
- Create: `features/assets/{record-screen,record-form,add-account-screen,edit-account-screen,account-form}.tsx`、`use-asset-mutations.ts`
- Modify: `asset-routes.tsx`、`router.tsx`、`use-form-sheet.ts`（`assetAccount`）、`use-leave.ts`（戻り先に `/assets`）、`use-yen-input.ts`（`lib/` へ移す）

- [ ] 前の月の金額が入る、変えた分だけ差が出る、空は断る、口座を足しても入力が残る、をテストしてから実装する。

### Task 4: 統計

**Files:**
- Create: `packages/domain/src/account-book/monthly-totals.ts`、`packages/contract/src/monthly-totals.ts`、`apps/api/src/modules/account-book/application/monthly-totals.ts`、`apps/web/src/features/statistics/*`、`apps/web/src/app/statistics-route.tsx`
- Modify: `account-book-routes.ts`、`router.tsx`

- [ ] 月ごとの合計が `totalsOf` と同じになること、固定費とメンバーの負担額が入ることをテストしてから実装する。

### Task 5: 家計簿のカード

**Files:**
- Create: `features/assets/{asset-card.tsx,use-amount-hidden.ts}`、`features/statistics/statistics-card.tsx`、`tests/e2e/assets.spec.ts`
- Modify: `account-book-page.tsx`、`account-book-screen.tsx`（`cards`）、`playwright.config.ts`、`playwright.parts.config.ts`、`README.md`

- [ ] カードから資産と統計へ進む、隠した状態が残る、をテストしてから実装する。
- [ ] 記録から推移を見るまでの流れを、スマホとPCの幅のE2Eで確かめる。
