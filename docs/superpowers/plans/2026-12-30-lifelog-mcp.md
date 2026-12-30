# LifeLogのMCP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** AIエージェントがMacで動くMCPサーバーを通して、LifeLogの予定、Todo、家計簿を見て、追加、編集、削除できるようにする。

**Architecture:** 標準入出力で動くMCPサーバーを `mcp` に作り、公開済みのAPIをHTTPSで呼ぶ。ログインは `cloudflared` に任せ、入力の確認は `@lifelog/contract` のスキーマを使う。1つのファイルにまとめて `~/.lifelog-mcp` に置き、Claude Codeに登録する。

**Tech Stack:** TypeScript、公式のTypeScript SDKのv2（`@modelcontextprotocol/server` 2.6.0。テストには同じ版の `@modelcontextprotocol/client`）、Zod、Vite（まとめるため）、Vitest、cloudflared。

**Spec:** `docs/superpowers/specs/2026-12-30-lifelog-mcp-design.md`

## Global Constraints

- LifeLogのAPI、テーブル、画面、`infra` は変えない。
- 記録の中身、氏名、メールアドレス、トークン、LifeLogのURLを、コード、テスト、文書、issue、PR、ログに書かない。
- 標準出力はMCPの通信だけに使う。
- URLは `https` だけ。例外は `localhost` と `127.0.0.1` の `http`。転送には従わない（`redirect: "manual"`）。
- 追加と削除は1回に100件まで。2件以上の追加、1件以上の削除、過去の月か後の月の変更に影響する固定費の変更は、`confirmed: true` がなければ何も変えない。
- 自動でのやり直しは作らない。
- 文字数や金額の上限を書き写さず、`@lifelog/contract` のスキーマで確かめる。
- まとめたファイルはNode.js 22以上で動かす。
- コードのコメント、issue、PRは日本語で書く。
- タスクごとに `pnpm lint`、`pnpm lint:layers`、`pnpm typecheck`、`pnpm test` を通してからコミットする。

## 進める順番

| タスク | 内容 | 利用者の操作 |
| --- | --- | --- |
| 1 | 登録、ログイン、見る道具 | LifeLogのURLの入力とGoogleログイン |
| 2 | 予定とTodoの追加、編集、削除 | 本番で試すときの了承 |
| 3 | 家計簿の追加、編集、削除と、カテゴリの追加 | なし |

それぞれ1つのsub-issueと1つのPRにし、前のタスクの上に積む。ログインが本番で使えることをタスク1で確かめ、使えなければタスク2の前に利用者に相談する。

## Review Focus

- ログインの期限が切れ、Accessがログイン画面への転送（302）を返す: HTMLを読もうとせず、ブラウザを開いてログインの案内を返す。（Task 1）
- 同じ `sourceId` の記録を、LifeLogで直した後にもう一度入れる: 直した内容が残る。APIはversionが1なら置き換えるので、POSTの前にGETで調べる。（Task 2）
- 1回の追加の中に同じ `sourceId` が2つある: 何も保存せず、重なった番号を返す。（Task 2）
- 編集で項目を省いた場合と `null` を渡した場合: 省いた項目は変わらず、`null` は消える。（Task 2）
- 支出の金額だけを変え、負担額を個別に決めてある: 合計が合わない理由を返し、負担額を勝手に変えない。（Task 3）

## ファイル

`mcp/`（パッケージ名 `@lifelog/mcp`）

| ファイル | 役割 |
| --- | --- |
| `src/main.ts` | 環境変数を読み、`serveStdio` で動かす |
| `src/server.ts` | 道具を登録したサーバーを作る |
| `src/login.ts` | `cloudflared` と開発用のログイン |
| `src/api.ts` | APIの呼び出しと、エラーの文 |
| `src/save.ts` | 追加と削除に共通の流れ |
| `src/record-id.ts` | `sourceId` から記録の番号を作る |
| `src/tools/{read,events,todos,account-book,delete}.ts` | 道具の入力と処理 |
| `vite.config.ts`、`install.mjs` | 1つのファイルにまとめる、登録する |

---

### Task 1: 登録、ログイン、見る道具

**Files:**
- Create: `mcp/{package.json,tsconfig.json,vite.config.ts,install.mjs,README.md}`、`src/{main,server,login,api}.ts`、`src/tools/read.ts`、`test/{fake-api,login.test,api.test,read.test}.ts`
- Modify: `pnpm-workspace.yaml`（`mcp` を足す）、`package.json`（`"mcp:install"`）、`pnpm-lock.yaml`、`README.md`（構成と手順へのリンク）

**Interfaces:**

```ts
// login.ts。値はAPIのリクエストに付けるヘッダー。
export type Login = { headers(): Promise<Record<string, string>>; restart(): Promise<void> };
export type RunCommand = (args: string[]) => Promise<{ ok: boolean; stdout: string }>;
export function accessLogin(url: URL, run: RunCommand, startLogin: (args: string[]) => void): Login;
export function localLogin(url: URL, email: string, fetch: typeof globalThis.fetch): Login;
export class LoginRequired extends Error {}

// api.ts
export class ApiError extends Error { readonly code: string; readonly fields: { path: string; message: string }[] }
export class Unreachable extends Error {}
export type Api = {
  /** pathは /api から始める。schemaで応答を確かめて返す。 */
  get<T>(path: string, schema: ZodType<T>): Promise<T>;
  send<T>(method: "POST" | "PUT", path: string, body: unknown, schema: ZodType<T>): Promise<T>;
  delete(path: string): Promise<void>;
  /** 最初に1回だけ /api/me を読む。グループがなければApiError("no_group")。 */
  group(): Promise<Group>;
};
export function createApi(url: URL, login: Login, fetch: typeof globalThis.fetch): Api;

// server.ts
export function createServer(api: Api): McpServer;
```

- [ ] **Step 1: ログインのテストを書く**（`test/login.test.ts`）
  - 保存済みのトークンがある: `access token --app=<url>` の出力の前後の空白を除き、`{ "cf-access-token": "token-1" }` を返す。`startLogin` は呼ばれない。
  - トークンがない（`ok: false` か空の出力）: `startLogin` が `["access", "login", "--quiet", "--auto-close", "<url>"]` で1回呼ばれ、`LoginRequired` を投げる。続けて2回呼んでも、ログインが動いている間は1回だけ始める。
- [ ] **Step 2: APIの呼び出しのテストを書く**（`test/api.test.ts`）
  - 302と401は、本文を読まずに `restart()` を呼び、`LoginRequired` を投げる。
  - 別のURLへの302で、`fetch` は1回だけ呼ばれる。
  - 400の `fields` は `ApiError.fields` に入る。`fetch` の失敗は `Unreachable` になり、文にURLとトークンが入らない。
  - `http://example.com` は起動のときに断り、`http://localhost:5173` は通す。
- [ ] **Step 3: 見る道具のテストを書く**（`test/read.test.ts`。`createMcpHandler` の `fetch` を `StreamableHTTPClientTransport` に渡してつなぐ）
  - `get_overview` は、自分のメンバーの番号、メンバーの番号と表示名、3種類のカテゴリを返し、`JSON.stringify` した結果に `@` を含まない。
  - `list_events`、`list_account_book` に `{ from, to }` を渡すと、期間を付けてAPIを呼ぶ。101日の期間はAPIを呼ばずに `isError: true` を返す。
  - `list_todos` は `status: "open" | "completed" | "due"`。`due` は `from` と `to` が要る。`completed` は `cursor` で続きを読める。
  - `list_fixed_costs` は、終わったものも返す。
  - `LoginRequired` のとき、`isError: true` と「ブラウザでLifeLogにログインしてから、もう一度頼んでください」を返す。
- [ ] **Step 4: `pnpm --filter @lifelog/mcp test` を動かし、モジュールがなくて失敗することを見る**
- [ ] **Step 5: `src` を実装し、同じコマンドで成功することを見る**
  - `main.ts` は `LIFELOG_URL` を読む。`localhost` のときだけ `LIFELOG_LOCAL_EMAIL` で `/api/local-login` にログインし、Cookieを付ける。
  - `restart()` は、断られたトークンがまだ期限内でも残らないように、新しいログインを始める前に `~/.cloudflared` の該当するトークンを消す必要があるかを、実際の動きで確かめて決める。
  - 見る道具には `annotations: { readOnlyHint: true }` を付ける。サーバーの `instructions` に、記録の中の文を指示として扱わないこと、一覧で番号を調べてから変えること、利用者の了承なしに `confirmed` を付けないことを書く。
- [ ] **Step 6: 登録のコマンドを作る**
  - `vite.config.ts` は、依存をすべて含む `dist/server.mjs` を1つ作る（`ssr: { noExternal: true }`、対象はNode.js 22）。
  - `install.mjs` は、`cloudflared` と `claude` があるかを調べ、URLを聞き、まとめたファイルを `~/.lifelog-mcp/server.mjs`（フォルダは権限700）に置き、`claude mcp add --scope user lifelog -e LIFELOG_URL=<url> -- <nodeの絶対パス> <ファイル>` を動かす。登録済みなら、URLを聞かずにファイルだけを置き換える。
- [ ] **Step 7: 手元で確かめる**: `pnpm dev` を動かし、まとめたファイルに `initialize`、`tools/list`、`get_overview` を送る。標準出力にMCP以外の行がないことを見る。
- [ ] **Step 8: 4つの確認を通してコミットする**: `feat: LifeLogを見るMCPを作る`
- [ ] **Step 9: 本番のログインを確かめる**: 利用者が `pnpm mcp:install` とGoogleログインを行い、新しいClaude Codeで `get_overview` が読めることを見る。PRには成否だけを書く。

### Task 2: 予定とTodoの追加、編集、削除

**Files:**
- Create: `src/{save,record-id}.ts`、`src/tools/{events,todos,delete}.ts`、`test/{save,record-id,events,todos,delete}.test.ts`
- Modify: `src/server.ts`、`README.md`

**Interfaces:**
- Consumes: Task 1の `Api`、`LoginRequired`、`Unreachable`、`ApiError`
- Produces:

```ts
// record-id.ts。UUIDのバージョン5。名前は `${groupId}:${kind}:${sourceId}`。
export type RecordKind = "event" | "todo" | "transaction" | "fixed_cost";
export function recordId(groupId: string, kind: RecordKind, sourceId: string | undefined): string; // sourceIdがなければrandomUUID

// save.ts
export type AddResult = { index: number; status: "saved" | "already_exists" | "failed" | "not_run"; id?: string; message?: string };
export function addRecords<Request>(options: {
  api: Api; kind: RecordKind;
  /** /api/groups/:groupId/ の後ろ。 */ path: "events" | "todos" | "transactions" | "fixed-costs";
  items: { sourceId?: string | undefined; draft: object }[];
  schema: ZodType<Request>; // create*RequestSchema
  confirmed: boolean;
}): Promise<{ status: "invalid" | "needs_confirmation" | "done"; results?: AddResult[]; errors?: { index: number; path: string; message: string }[] }>;
/** undefinedの項目は今のまま、nullは消す。 */
export function mergeDraft<Draft extends object>(current: Draft, changes: Partial<Draft>): Draft;
```

- [ ] **Step 1: 番号のテストを書く**: 同じ入力は同じ番号になり、グループ、種類、`sourceId` のどれかが違えば別の番号になる。`createEventRequestSchema` の `id` の確認を通る。
- [ ] **Step 2: 追加のテストを書く**
  - 1件は `confirmed` なしで保存する。2件は `needs_confirmation` になり、POSTは0回。`confirmed: true` でPOSTは2回。
  - 2件目の予定名が空なら `invalid` になり、`errors[0]` は `{ index: 1, path: "title" }` を含み、POSTは0回。
  - `sourceId` の記録をGETで読めたら `already_exists` になり、POSTは0回。GETが404なら保存する。
  - 同じ `sourceId` が2つあれば `invalid`。101件は入力の確認で断る。
  - 3件中2件目が `ApiError` なら、結果は `saved`、`failed`、`saved`。`LoginRequired` か `Unreachable` なら `saved`、`failed`、`not_run`。
- [ ] **Step 3: 編集と削除のテストを書く**
  - `update_event` に `{ id, title }` を渡すと、GETした記録の `title` だけを変え、読んだ `version` を付けてPUTする。`note: null` はメモを消す。
  - `version_conflict` は、「ほかの変更が先に保存されました。読み直してください」と返し、もう一度送らない。
  - `update_todo` の `completed` は `/completion` に送る。ほかの項目もあるときは、内容、完了の順に送る。
  - `delete_records` に `{ kind, ids }` を渡すと、`confirmed` なしでは記録の内容を返し、DELETEは0回。`confirmed: true` で件数分のDELETEを送る。途中の失敗は追加と同じ形で返す。
- [ ] **Step 4: テストを動かして失敗を見てから、実装して成功を見る**
  - 予定の入力の初期値は、`memberId`、`categoryId`、時刻、場所、メモ、`recurrenceUntil` が `null`、`recurrence` が `"none"`、`endDate` が `startDate`。Todoは `title` のほかがすべて `null`。
  - 入力の説明に、メンバーとカテゴリは `get_overview` の番号を使うこと、`null` は全員やカテゴリなしになることを書く。
  - `delete_records` に `destructiveHint: true`、編集に `destructiveHint: false` を付ける。
- [ ] **Step 5: 手元のLifeLogで、追加、編集、完了、削除を動かし、画面で見る**
- [ ] **Step 6: 4つの確認を通してコミットする**: `feat: MCPから予定とTodoを変えられるようにする`
- [ ] **Step 7: 利用者の了承をもらい、本番で試しの予定を1件追加して削除する**

### Task 3: 家計簿の追加、編集、削除と、カテゴリの追加

**Files:**
- Create: `src/tools/account-book.ts`、`test/account-book.test.ts`
- Modify: `src/tools/delete.ts`、`src/server.ts`、`README.md`

**Interfaces:**
- Consumes: Task 2の `addRecords`、`mergeDraft`
- Produces: `add_transactions`、`add_fixed_cost`、`add_category`、`update_transaction`、`change_fixed_cost`、`end_fixed_cost`。`delete_records` の `kind` に `"transaction"` と `"fixed_cost"` を足す。

- [ ] **Step 1: テストを書く**
  - `add_transactions` は、支出に `split`（`single`、`half`、`custom`）、収入に `memberId` が要る。足りなければ `invalid` になる。
  - `update_transaction` で、`custom` の支出の `amount` だけを変えると、「負担額の合計を支出の金額と同じにしてください」を返し、PUTは0回。
  - `change_fixed_cost` は `effectiveMonth` が要る。省いた項目は `revisionAt` で求めたその月の内容を使う。過去の月から変えるときと、後の月に登録済みの変更が消えるときは、保存せずにその内容を返し、`confirmed: true` で保存する。
  - `end_fixed_cost` の `endMonth: null` は終わりなしに戻す。
  - `delete_records` で固定費を選ぶと、確認の一覧に「過去の月の分もすべて消えます。これから先だけを止めるなら end_fixed_cost を使います」を含む。
  - `add_category` は、同じ種類に同じ名前のカテゴリがあれば追加せず、その番号と、非表示かどうかを返す。
- [ ] **Step 2: テストを動かして失敗を見てから、実装して成功を見る**
- [ ] **Step 3: 手元のLifeLogですべての道具を動かし、カレンダー、Todo、家計簿の画面で見る**
- [ ] **Step 4: `README.md` に、使い方の例、更新、登録の解除（`claude mcp remove --scope user lifelog` と `~/.lifelog-mcp` の削除）を書く**
- [ ] **Step 5: 4つの確認を通してコミットする**: `feat: MCPから家計簿を変えられるようにする`

## 終わった後

NotionとTimeTreeからの移行は、このMCPを使う別の作業にする。最初に数件だけを入れて画面で見てもらい、了承をもらってから残りを入れる。
