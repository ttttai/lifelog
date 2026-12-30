# 「わが家計」のデータの取り込み Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 「わが家計」の支出、収入、固定費を、合計と負担額を変えずに、公開済みのLifeLogへ1回だけ移す。

**Architecture:** 「わが家計」のPostgreSQLから1つのJSONを読み取り専用で書き出し、MacでLifeLogの行に変換する。本番のD1の書き出しを読み込んだ手元のSQLiteで試し、合計が合ったときだけSQLのファイルを作る。本番にはWranglerでそのファイルを入れ、もう一度書き出して同じ比較をする。

**Tech Stack:** TypeScript、Node 26の `node:sqlite`、Viteの `runnerImport`、Vitest、Wrangler、Dockerの `postgres:17` の `psql`。新しいライブラリは足さない。

**Spec:** `docs/superpowers/specs/2026-12-30-account-book-import-design.md`、issue #115

## Global Constraints

- 利用者が計画を了承するまで、実装と実際のデータの取り出しを始めない。本番への書き込みは、`report.md` を見た利用者がもう一度了承してから行う。
- 実際の記録、氏名、メールアドレス、接続情報を、コード、テスト、文書、issue、PR、CIのログに書かない。テストには作ったデータだけを使う。
- 実際のデータのファイルは `~/lifelog-import`（権限700）だけに置く。`CI` があるときと、置き場所がリポジトリの中のときは、道具を動かさない。
- 画面には、件数と、合っているかどうかだけを出す。金額と名前は `report.md` に書く。
- 「わが家計」のデータベースには、読み取り専用のトランザクションでだけつなぐ。
- LifeLogのテーブル、API、画面は変えない。
- 金額、日付、文字数の上限は `@lifelog/domain` の関数で確かめ、値を書き写さない。
- 途中からの再開や自動のやり直しは作らない。失敗したら理由を出して止める。
- コードのコメント、issue、PRは日本語で書く。
- タスクごとに、`pnpm lint`、`pnpm lint:layers`、`pnpm typecheck`、`pnpm test` を通してからコミットする。

## 進める順番

| タスク | 内容 | 利用者の操作 |
| --- | --- | --- |
| 1 | 変換と合計の比較 | なし |
| 2 | 取り出し、試し、確認のコマンドと手順書 | なし |
| 3 | 実際のデータの取り込み | あり |
| 4 | 道具と実際のデータの後片付け | あり |

タスク1、2、4は、それぞれ1つのsub-issueと1つのPRにする。タスク3はコードを変えないので、sub-issueだけにする。タスク2のPRはタスク1の上に積む。タスク3は、両方が `main` に入り、二人がLifeLogに参加した後に始める。

## Review Focus

- 割り勘の余りの1円を、グループを作った人でないほうが負担している: 分け方は割り勘になり、負担額は「わが家計」のまま残る。（Task 1）
- 「わが家計」で消したカテゴリと同じ名前のカテゴリが、LifeLogで表示中: 1つにまとまり、LifeLogのカテゴリは表示のまま変わらない。（Task 1）
- 取り込む月の固定の収入の日付が、取り込む日より後: その月の分は入らず、二人が後で入力しても重複しない。（Task 1）
- メモに `'` や改行、絵文字がある: 本番でも同じ文字で残る。（Task 1）
- LifeLogに、二人が先に入力した同じ支出や固定費がある: 重複の候補として一覧に出て、前からある記録は変わらない。（Task 2）

## ファイル

`tools/account-book-import/`（パッケージ名 `@lifelog/account-book-import`）にまとめ、終わったらフォルダごと消せるようにする。

| ファイル | 役割 |
| --- | --- |
| `src/old-export.ts` | `old.json` の型 |
| `src/convert.ts` | LifeLogの行への変換と、変換できない記録の一覧 |
| `src/sql.ts` | 行からSQLを作る |
| `src/totals.ts` | 両方の合計を求めて比べる |
| `src/lifelog-db.ts` | 書き出したD1を手元のSQLiteに読み込む |
| `src/report.ts` | `report.md` を作る |
| `src/main.ts`、`run.mjs` | `prepare` と `verify` のコマンド |
| `export-old.sh`、`export-old.sql` | 「わが家計」の取り出し |

---

### Task 1: 変換と合計の比較

**Files:**
- Create: `tools/account-book-import/{package.json,tsconfig.json}`、`src/{old-export,convert,sql,totals,lifelog-db}.ts`、`test/{fixture,convert.test,import.test}.ts`
- Modify: `pnpm-workspace.yaml`（`tools/*` を足す）、`pnpm-lock.yaml`

**Interfaces:**

```ts
// old-export.ts。列の名前は「わが家計」のテーブルのまま。
export type OldExport = {
  exported_at: string; // UTCのISO 8601
  groups: { id: string; name: string }[];
  members: { id: string; group_id: string; display_name: string; status: "active" | "removed" }[];
  categories: { id: string; group_id: string; type: "expense" | "income"; name: string; color: string; sort_order: number; archived_at: string | null }[];
  transactions: { id: string; group_id: string; type: "expense" | "income"; amount_minor: number; transaction_date: string; category_id: string; recipient_member_id: string | null; memo: string | null; created_at: string }[];
  transaction_allocations: { transaction_id: string; member_id: string; amount_minor: number }[];
  recurring_transactions: { id: string; group_id: string; type: "expense" | "income"; name: string; amount_minor: number; day_of_month: number; start_month: string; end_month: string | null; category_id: string; recipient_member_id: string | null; memo: string | null; created_at: string }[];
  recurring_transaction_allocations: { recurring_transaction_id: string; member_id: string; amount_minor: number }[];
};

// convert.ts
export type Settings = {
  oldGroupId: string;
  /** 「わが家計」のメンバーの番号から、LifeLogのメンバーの番号へ。 */
  members: Record<string, string>;
  /** `expense:旧名` から、LifeLogでの名前へ。 */
  categories?: Record<string, string>;
};
export type Current = {
  groupId: string;
  memberIds: string[]; // 参加した順
  categories: { id: string; kind: "expense" | "income"; name: string; sortOrder: number }[];
  /** 支出、収入、固定費の番号。変換から除く。 */
  recordIds: ReadonlySet<string>;
};
export type ImportRows = {
  categories: (typeof categories.$inferInsert に当たる列を持つ型)[];
  transactions: …[]; transactionShares: …[];
  fixedCosts: …[]; fixedCostRevisions: …[]; fixedCostShares: …[];
};
export type Problem = { record: string; reason: string };
export function convert(old: OldExport, current: Current, settings: Settings):
  | { ok: true; rows: ImportRows; categoryIds: ReadonlyMap<string, string> }
  | { ok: false; problems: Problem[] };

// sql.ts
export function toSql(rows: ImportRows): string;

// lifelog-db.ts
export function openLifeLog(dataSql: string): DatabaseSync;
export function readCurrent(db: DatabaseSync, groupId: string): Current;

// totals.ts。キーは `月|種類|カテゴリの番号|メンバーの番号か"all"`。
export type Totals = Map<string, { count: number; amount: number }>;
export function oldTotals(old: OldExport, settings: Settings, categoryIds: ReadonlyMap<string, string>): Totals;
export function lifeLogTotals(db: DatabaseSync, old: OldExport, settings: Settings): Totals;
export function differences(expected: Totals, actual: Totals): string[]; // 違うキー
```

`ImportRows` の各要素は、`apps/api/src/shared/infrastructure/schema.ts` の列を、表の列の名前（`group_id` など）のまま持つ型として `convert.ts` に書く。`apps/api` の外から `infrastructure` は読み込めない。

決めておくこと:

- 対象は `settings.oldGroupId` のグループだけ。対応するメンバーは、ちょうど2人の別の番号で、どちらも `current.memberIds` にあること。
- カテゴリは、LifeLogに同じ番号があればそれ、なければ `settings.categories`、組み込みの「光熱費」→「水道光熱」、元の名前の順で決めた名前が同じ種類にあればそれ、なければ新しく足す。新しい行は「わが家計」の番号を使い、`sort_order` は同じ種類の最大値の次から付ける。`archived_at` は `hidden_at` にする。
- 色の置き換えは、仕様書の表のとおり。
- 分け方は、0円を除いた負担が1人なら `single`、2人で差が1円以内なら `half`、ほかは `custom`。負担額は、2人分を0円も含めて入れる。
- `created_at` は `new Date(value).toISOString()` にする。月は先頭の7文字。
- 固定費の変更の履歴の番号と、固定の収入から作る収入の番号は、`元の番号:revision` と `元の番号:YYYY-MM` のSHA-256の先頭16バイトから作るUUID（バージョン8）にし、作り直しても同じにする。
- 固定の収入は、始まる月から、最後の月と取り込む日の早いほうまで。取り込む日は、`exported_at` を `todayInJapan` で日本の日付にしたもの。
- 確認には `checkTransaction`、`checkFixedCost`、`checkCategory`、`CATEGORY_MAX_COUNT` を使う。`checkFixedCost` が見ない最後の月は `checkFixedCostEnd` で確かめる。最初の1件で止めず、すべての理由を返す。
- SQLは1行に1つの `INSERT` にし、カテゴリ、支出と収入、負担額、固定費、変更の履歴、負担額の順に並べる。文字は `'` を `''` にする。`BEGIN` と `COMMIT` は入れない（D1の決まり）。
- `openLifeLog` は、外部キーを無効にしたメモリの中のSQLiteで `apps/api/migrations/*.sql` を順に動かし、データを入れてから `PRAGMA foreign_keys = ON` にする。Wranglerの書き出しは、参照する表より先に行が出ることがあるため。
- `oldTotals` は `convert` の行を使わず、`OldExport` から直接計算する。`lifeLogTotals` は、`old` から来た番号の記録だけをDBから読み、`fixedCostEntries` と `amountFor` で計算する。同じ間違いを両方に入れないためである。
- 比べる期間は、最も古い記録か固定費の月から、取り込む月まで。支出の固定費は、取り込む月の分をどちらも数える。

- [ ] **Step 1: 作ったデータで、変換のテストを書く**

`test/fixture.ts` に、2人のグループ、別のグループ1つ、カテゴリ（食費、光熱費、臨時収入、消した「旅行」）を持つ `oldExport(changes?)` を作る。氏名は `user1` と `user2` にする。

```ts
test("負担が1人なら一人、差が1円以内なら割り勘、ほかはカスタムになる", …)
  // 1000/0 → single、2501/2500 と 2500/2501 → half、3000/1000 → custom
test("割り勘の1円を相手が負担した記録は、負担額が変わらない", …)
  // 5001円、[2500, 2501] のまま
test("負担のないメンバーを0円で入れる", …)
test("光熱費は水道光熱に、同じ名前のカテゴリは今あるカテゴリに入る", …)
test("消したカテゴリは非表示で足し、LifeLogに同じ名前があればそちらに入れて変えない", …)
test("settings.jsonで、カテゴリを別の名前に移せる", …)
test("支出の固定費は、始まる月からの1つの履歴になる", …)
test("固定の収入は、取り込む日までの月だけ収入になる", …)
  // 開始2026-10、25日、取り込む日2026-12-30 → 3件。24日に取り込むと2件
  // 終わりが2026-11なら2件。noteは「給与」、メモがあれば「給与\nメモ」
test("消した記録と、ほかのグループの記録は入らない", …)
test("すでにLifeLogにある番号の記録は除く", …)
test("1億円、2100年の日付、21文字のカテゴリ、対応のないメンバーを、すべて理由に出す", …)
```

- [ ] **Step 2: 動かして、失敗することを確かめる**

Run: `pnpm --filter @lifelog/account-book-import test`
Expected: `convert` がないため失敗する。

- [ ] **Step 3: `convert.ts` を実装し、変換のテストを通す**

- [ ] **Step 4: 本番と同じテーブルに入れるテストを書く**

```ts
test("作ったSQLを入れると、月、種類、カテゴリ、メンバーごとの件数と合計が一致する", …)
  // differences(oldTotals(…), lifeLogTotals(…)) が []
test("前からある記録とカテゴリは、入れた後も変わらない", …)
test("同じSQLを2回入れると失敗し、記録は増えない", …)
  // BEGINで囲んで入れ、2回目は例外。ROLLBACKの後の件数が同じ
test("入れた後に作り直すと、記録が1件も出ない", …)
test("メモの ' と改行と絵文字が、そのまま残る", …)
test("負担額を1円変えると、違うキーが出る", …)
test("書き出しのファイルで、負担額が支出より先にあっても読み込める", …)
```

- [ ] **Step 5: 失敗を確かめてから、`sql.ts`、`lifelog-db.ts`、`totals.ts` を実装し、テストを通す**

Run: `pnpm --filter @lifelog/account-book-import test`
Expected: すべて成功する。

- [ ] **Step 6: すべての確認コマンドを通し、コミットする**

```bash
git add tools pnpm-workspace.yaml pnpm-lock.yaml
git commit -m "feat: 「わが家計」の記録をLifeLogの形に変換する"
```

### Task 2: 取り出し、試し、確認のコマンドと手順書

**Files:**
- Create: `tools/account-book-import/{export-old.sh,export-old.sql,run.mjs,README.md}`、`src/{main,report}.ts`、`test/{main,report,export-old}.test.ts`

**Interfaces:**
- Consumes: Task 1のすべての関数
- Produces: `prepare(dir: string): "ready" | "needs_settings" | "stopped"`、`verify(dir: string): boolean`、`toReport(input: { rows: ImportRows; totals: Totals; … }): string`

| コマンド | 読むもの | 作るもの |
| --- | --- | --- |
| `export-old.sh <わが家計のフォルダ>` | そのフォルダの `.env` の `PROD_DB_URL` | `old.json` |
| `node run.mjs prepare` | `old.json`、`lifelog.sql`、`settings.json` | `import.sql`、`report.md` |
| `node run.mjs verify` | `old.json`、`lifelog-after.sql`、`settings.json` | 画面に結果だけ |

決めておくこと:

- `export-old.sql` は `BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY` で始め、`to_jsonb` と `jsonb_agg` で1つのJSONを出す。`OldExport` の項目のほかに、予算の2つの表と、資産の3つの表を同じ名前で入れる。表示名は `profiles` から取る。`auth.users`、招待、LINEの表、`app_private` は読まない。`deleted_at` のある記録は出さない。
- `export-old.sh` は、接続文字列をコマンドの引数と画面に出さず、Dockerには `-e PROD_DB_URL` と名前だけを渡す。`psql` は `--no-psqlrc --quiet --tuples-only --no-align --set ON_ERROR_STOP=1` で動かす。`--quiet` がないと、`BEGIN` などの表示がJSONに混ざる。一時的な名前に書き、成功したときだけ `old.json` にする。`umask 077` にする。
- `settings.json` がなければ、`prepare` は、両方のグループとメンバーの表示名と番号を並べたひな形を `settings.json` に書き、`needs_settings` を返す。`members` の値は空にする。
- `prepare` は、変換 → 手元のSQLiteに入れる → 合計を比べる、の順に行う。1つでも合わなければ `report.md` に理由を書き、前に作った `import.sql` があれば消して `stopped` を返す。
- 重複の候補は、日付、種類、金額、カテゴリが同じ支出と収入と、名前が同じ固定費。候補があっても止めない。
- `verify` は、`lifelog-after.sql` を読み込み、`prepare` と同じ比較に加えて、`lifelog.sql` にあった家計簿の行がすべて同じ内容で残っていることを確かめる。
- `run.mjs` は `runnerImport`（`configFile: false`）で `src/main.ts` を読み込む。Nodeだけでは `@lifelog/domain` の拡張子のない `import` を読めないため。

- [ ] **Step 1: テストを書き、失敗を確かめる**

```ts
test("settings.jsonがなければ、ひな形を作って止まる", …)
test("合計が合うと、import.sqlとreport.mdができる", …)
test("変換できない記録があると、import.sqlを残さず、理由をreport.mdに書く", …)
test("画面には、金額、名前、メモを出さない", …)
test("先にLifeLogに入力した同じ支出と、同じ名前の固定費を、候補に出す", …)
test("メモが入らない固定費と、カテゴリの移す先を一覧に出す", …)
test("verifyは、前からある記録が変わっていれば失敗する", …)
test("リポジトリの中と、CIでは動かない", …)
test("export-old.shは、失敗するとold.jsonを作らず、接続文字列を出さない", …) // 偽のdockerをPATHに置く
```

- [ ] **Step 2: 実装してテストを通す**

Run: `pnpm --filter @lifelog/account-book-import test`
Expected: すべて成功する。

- [ ] **Step 3: 作ったデータで、取り出しから確認までを通して試す**

「わが家計」のマイグレーションをDockerの空の `postgres:17` に当て、作ったデータを入れて `export-old.sql` を動かす。Supabaseの `auth` スキーマが要るものは、「わが家計」の `compose.yaml` の構成を使う。できた `old.json` が1つのJSONとして読めることを確かめてから `prepare` を動かし、手元のD1（`--local`）に入れて `verify` が成功することを確かめる。

- [ ] **Step 4: `README.md` にTask 3の手順を書き、すべての確認コマンドを通して、コミットする**

```bash
git add tools
git commit -m "feat: 「わが家計」の取り出しと、取り込む前後の確認を足す"
```

### Task 3: 実際のデータの取り込み

始める条件は、Task 1と2が `main` に入っていること、二人がLifeLogのグループに参加していること、切り替える日が決まっていること。

- [ ] **Step 1: 練習の取り出し（利用者）。** Docker Desktopを起動し、`export-old.sh` を動かす。入力を止める必要はない。
- [ ] **Step 2: LifeLogの家計簿の表だけを書き出す。** 予定、Todo、利用者のメールアドレスは書き出さない。

```bash
pnpm --filter @lifelog/api exec wrangler d1 export lifelog --remote --no-schema --table groups --table memberships --table categories --table transactions --table transaction_shares --table fixed_costs --table fixed_cost_revisions --table fixed_cost_shares --output ~/lifelog-import/lifelog.sql
```

- [ ] **Step 3: `prepare` を動かし、`settings.json` を埋めて、もう一度動かす。** Expected: 件数と「一致しました」が出る。
- [ ] **Step 4: 利用者が `report.md` を見る。** 月ごとの合計を「わが家計」の画面と2か月分くらべ、カテゴリの移す先を決める。違っていれば `settings.json` を直してStep 3に戻る。重複の候補が同じ記録なら、LifeLogに入力したほうを利用者がアプリで消し、Step 2に戻る。
- [ ] **Step 5: 切り替える日に、二人とも両方のアプリの入力を止め、Step 1から3をもう一度行う。** 残っている重複の候補が、別々の記録であることを利用者が確かめる。
- [ ] **Step 6: 利用者から、本番に入れる了承をもらう。** 件数と、戻し方を伝える。
- [ ] **Step 7: 今の位置を控え、入れる。** `lifelog-before.txt` の位置は、戻すときに使う。

```bash
pnpm --filter @lifelog/api exec wrangler d1 time-travel info lifelog > ~/lifelog-import/lifelog-before.txt
```

```bash
pnpm --filter @lifelog/api exec wrangler d1 execute lifelog --remote --file ~/lifelog-import/import.sql
```

- [ ] **Step 8: Step 2と同じ表を `lifelog-after.sql` に書き出し、`verify` を動かす。** Expected: 「一致しました」が出る。違えば、入力を止めたまま利用者に伝え、了承をもらって `docs/deploy.md` の「データを戻す」で戻す。
- [ ] **Step 9: 利用者がスマホで、今月、先月、最初の月のカレンダーと家計簿、固定費の一覧を開いて確かめる。** 確かめたら、LifeLogの入力を再開する。
- [ ] **Step 10: 仕様書の受け入れ条件を、件数だけを添えて #115 に記録する。** 金額と名前は書かない。

### Task 4: 後片付け

**Files:**
- Delete: `tools/account-book-import/`
- Modify: `pnpm-workspace.yaml`、`pnpm-lock.yaml`、`docs/superpowers/specs/2026-12-29-lifelog-mvp-design.md`（「わが家計」の取り込みを終えたことを書く）

- [ ] **Step 1: 取り込みから7日たつか、利用者が問題ないと言うまで待つ。** D1を戻せるのは7日以内。 [TimeTreeとNotionの取り込み](../specs/2026-12-30-timetree-notion-import-design.md)で道具を使うなら、それが終わるまで消さない。
- [ ] **Step 2: 道具を消し、仕様書を直すPRを作る。** `git commit -m "chore: 終わった「わが家計」の取り込みの道具を消す"`
- [ ] **Step 3: 利用者に確かめてから、`~/lifelog-import` のファイルを消す。** `old.json` を残すかは利用者が決める。
