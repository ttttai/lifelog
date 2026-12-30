# Cloudflareへの公開 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** LifeLogを `workers.dev` に公開し、許可した3つのGoogleアカウントだけが使え、`main` へのマージで自動的に更新される状態にする。

**Architecture:** 画面とAPIを1つのWorkerで配信し、その前にCloudflare Accessを置く。APIもAccessの署名を検証する。テストが通ると、CIが `main` の内容を `production` ブランチに反映し、CloudflareのWorkers Buildsがそれを公開する。D1、R2、Workerの入れ物、AccessはTerraformで定義し、利用者のMacから適用する。Workerのコードと設定はWranglerで公開する。

**Tech Stack:** 今の構成に `@hono/cloudflare-access` 0.4.2を足す。バックアップにはCloudflare WorkflowsとR2を使う。Terraformと `cloudflare/cloudflare` プロバイダー5系を足す。

**Spec:** `docs/superpowers/specs/2026-12-30-cloudflare-release-design.md`、親issue #9

## Global Constraints

- Cloudflareの設定、リソースの作成、公開は、利用者が「進めてよい」と言うまで行わない。
- GitHubに、CloudflareやGoogleのトークンとシークレットを置かない。
- パスワード、トークン、シークレットは、利用者が入力する。Claudeは値を聞かず、表示もしない。
- 氏名、メールアドレス、アカウントID、公開したURL、チーム名、AUDを、コード、文書、issue、PR、CIのログに書かない。例には `user1@example.com` と `<チーム名>` を使う。
- TerraformとWranglerで同じものを管理しない。分担は仕様書の「Cloudflareの設定の管理」に従う。
- `terraform plan` と `apply` は利用者のMacだけで行う。表示をPR、issue、チャット、CIのログに出さず、`plan` をファイルに保存しない。
- `application` はHonoに依存させない。Accessの検証は `presentation` に置く。
- コードのコメント、issue、PRは日本語で書く。
- 画面のファイルとAPIの応答を端末に保存しない。Service Workerは入れない。
- タスクごとに、`pnpm lint`、`pnpm lint:layers`、`pnpm typecheck`、`pnpm test`、`pnpm build`、`pnpm test:e2e` を通してからコミットする。

## 進める順番

1タスクを1つのsub-issueと1つのPRにする。PRは2つの列に分けて積む。

- **`main` から始まる列:** タスク4 → 5 → 7。家計簿のPRを待たずにマージできる。
- **家計簿のスタックの上に積む列:** タスク1 → 2 → 3。APIと画面のファイルが家計簿のPRと重なるので、その後に積む。

タスク6は、2つの列と、「払った人」をなくす変更が `main` に入ってから始める。列を消すマイグレーションを、本番に記録が入る前に済ませるためである。

| タスク | 内容 | 利用者の操作 |
| --- | --- | --- |
| 1 | APIでAccessの署名を検証する | なし |
| 2 | 画面をAccessのログインに対応させる | なし |
| 3 | セキュリティのヘッダーを足す | なし |
| 4 | TerraformでD1、R2、Workerの入れ物、Accessを定義する | なし |
| 5 | 公開用の設定、自動の公開、手順書を作る | なし |
| 6 | Terraformの適用と最初の公開 | あり |
| 7 | 週1回のバックアップ | あり（コードとテストは、なし） |

タスク5をマージすると `production` ブランチができるが、Workers Buildsをつなぐまでは何も公開されない。#112（iPhoneの実機）はタスク6の後に行う。

## Review Focus

- AUDのシークレットを空のまま登録した: APIは開かず、すべて401になる。（タスク1）
- 招待リンクをログイン前に開いた: ログインの後に、同じ招待の画面が出る。（タスク6の確認）
- ログインが切れたまま、同じ画面を何度も押した: ログインのタブが必要以上に開かず、入力も消えない。（タスク2）
- `terraform plan` に、D1やR2を消す、作り直すという差分が出た: `prevent_destroy` が止め、データは消えない。（タスク4）
- 公開の後にTerraformを適用した: `workers.dev` のURLとログの設定は、`wrangler.jsonc` の値のまま変わらない。（タスク4、タスク6の確認）
- 続けて2つのPRをマージし、先のCIが後から終わった: `production` は戻らず、古いバージョンが公開されない。（タスク5）
- マイグレーションだけが成功し、公開に失敗した: 前のバージョンが動き続け、ビルドのやり直しで直る。（タスク5の決まり、タスク6の確認）

---

### Task 1: APIでAccessの署名を検証する

**Files:**
- Create: `apps/api/src/modules/auth/presentation/access-login.ts`
- Create: `apps/api/src/modules/auth/presentation/require-login.ts`
- Modify: `apps/api/src/app.ts`、`apps/api/src/index.ts`、`apps/api/src/modules/auth/application/identify-user.ts`、`apps/api/src/modules/auth/presentation/local-login-cookie.ts`、`local-login-routes.ts`、`apps/api/package.json`
- Test: `apps/api/test/access-login.test.ts`、`apps/api/test/access-token.ts`（テスト用の鍵と署名）、`apps/api/test/auth.test.ts`、`apps/api/test/send.ts`、`apps/api/test/create-test-app.ts`

**Interfaces:**
- Produces: `type VerifyAccess = (c: Context) => Promise<string>`。確かめたメールアドレスを返す。断るときは `AppError("unauthenticated")` を投げる。
- Produces: `createAccessVerifier(config: { teamName?: string; aud?: string }): VerifyAccess`
- Produces: `requireLogin(deps: { localLoginEnabled: boolean; verifyAccess: VerifyAccess })`。`c.var.loginEmail: string | undefined` を入れるミドルウェア。
- Changes: `createApp` の引数に `verifyAccess: VerifyAccess` を足す。`identifyUser(users, email)` は候補の確認をやめ、小文字にそろえて `findOrCreateByEmail` を呼ぶだけにする。候補の確認は `readLocalLoginEmail` と仮ログインのAPIに移す。
- 環境変数: `ACCESS_TEAM_NAME`、`ACCESS_AUD`

次の決まりに従う。

| 場面 | 結果 |
| --- | --- |
| `isLocalLoginUsable` がtrue | 今までどおり仮ログインのCookieを使う。Accessは確かめない |
| それ以外で、`teamName` か `aud` がないか、空白だけ | `/api` のすべてを401で断る |
| 署名が正しく、`email` が空でない文字列 | そのアドレスの利用者になる |
| 署名が正しくない、または `email` がない | 401 `unauthenticated` |
| 鍵を取得できない | 500 `internal_error` |

- [ ] **Step 1: 失敗するテストを書く。** `access-token.ts` でRSAの鍵を作り、`https://team.cloudflareaccess.com/cdn-cgi/access/certs` への `fetch` だけを差し替える。`send` に `access?: { teamName?: string; aud?: string; token?: string }` を足し、公開した環境は `origin: "https://lifelog.example.workers.dev"`、`localLogin: null` で表す。

```ts
test("Accessの署名のメールアドレスで利用者になる", async () => {
  const res = await sendAccess("/api/me", { email: "User1@Example.com" });
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ user: { email: "user1@example.com" } });
});

test.each([
  ["署名がない", { token: undefined }],
  ["別の鍵の署名", { key: "other" }],
  ["発行元が違う", { iss: "https://other.cloudflareaccess.com" }],
  ["AUDが違う", { aud: ["other"] }],
  ["期限切れ", { exp: "past" }],
  ["メールアドレスがない", { email: undefined }],
])("断る: %s", async (_, claims) => {
  const res = await sendAccess("/api/me", claims);
  expect(res.status).toBe(401);
  expect(await res.json()).toEqual({ error: { code: "unauthenticated" } });
});

test.each([
  ["チーム名がない", { teamName: undefined }],
  ["チーム名が空", { teamName: "" }],
  ["AUDがない", { aud: undefined }],
  ["AUDが空", { aud: "" }],
  ["AUDが空白", { aud: " " }],
])("設定が足りなければ、正しい署名でも/apiをすべて断る: %s", async (_, config) => {
  for (const path of ["/api/health", "/api/me", "/api/local-login/users", "/api/none"]) {
    expect((await sendAccess(path, {}, config)).status).toBe(401);
  }
});

test("公開した環境でLOCAL_LOGINがあっても、Accessの署名が要る", async () => {
  const res = await sendAccess("/api/me", { token: undefined }, { localLogin: "enabled" });
  expect(res.status).toBe(401);
});

test("鍵の取得は、リクエストのたびには行わない", async () => {
  await sendAccess("/api/me", {});
  await sendAccess("/api/me", {});
  expect(certsFetchCount()).toBe(1);
});
```

- [ ] **Step 2: 失敗を確かめる。** `pnpm --filter @lifelog/api exec vitest run test/access-login.test.ts`。期待: `sendAccess` のテストが200や404で失敗する。
- [ ] **Step 3: `createAccessVerifier` を実装する。** `trim()` した値のどちらかが空なら、`cloudflareAccess` を呼ばずに常に断る関数を返す。空でなければ `cloudflareAccess(teamName, aud)` を1回だけ作り、`(c, next)` を直接呼ぶ。応答が返ったら捨てて `AppError("unauthenticated")` を投げ、返らなければ `c.get("accessPayload").email` を確かめる。
- [ ] **Step 4: `requireLogin` を `/api/*` にかける。** `Cache-Control` の次、ほかのルートの前に置く。`signedIn` は `c.var.loginEmail` を使う。
- [ ] **Step 5: `index.ts` で検証の処理をモジュールの変数に持ち、最初のリクエストで1つだけ作る。** 同じWorkerの中で設定は変わらないことを、コメントに書く。テストでは設定を変えるので、チーム名とAUDの組が変わったら作り直す。
- [ ] **Step 6: 今のテストを直す。** 仮ログインを使えない場所での仮ログインのAPIは、署名がなければ401、正しい署名があれば404になる。`createTestApp` の `verifyAccess` の既定値は、`user1@example.com` を返す関数にする。
- [ ] **Step 7: 確認のコマンドをすべて実行し、コミットする。** `feat: APIでCloudflare Accessの署名を検証する`

### Task 2: 画面をAccessのログインに対応させる

**Files:**
- Create: `apps/web/src/features/auth/access-login.tsx`、`apps/web/src/app/login-complete.tsx`、`apps/web/src/lib/leave-page.ts`
- Modify: `apps/web/src/lib/api-client.ts`、`apps/web/src/features/auth/login-screen.tsx`、`use-logout.tsx`、`apps/web/src/app/router.tsx`
- Test: 同じ場所の `*.test.tsx`、`tests/e2e/access-login.spec.ts`

**Interfaces:**
- Produces: `leavePage.reload(): void`、`leavePage.goTo(url: string): void`。テストで差し替えるため、`window.location` の操作をここにまとめる。
- Produces: `AccessLogin({ expired?: { onLogin: () => Promise<unknown> } })`
- Produces: ルート `/login-complete`。`AuthGate` の外に置き、APIを呼ばない。

文言は次のとおり。

| 場所 | 文言 |
| --- | --- |
| 記録を読む前に切れたときのボタン | 「ログイン」 |
| 入力の途中で切れたときのリンク | 「新しいタブでログイン」 |
| 同じ画面のボタン | 「続きから使う」「入力を捨ててログインし直す」 |
| 「続きから使う」でまだ切れているとき | 「まだログインできていません。新しいタブでログインしてください」 |
| `/login-complete` | 「ログインしました」「このタブを閉じて、元の画面に戻ってください」 |

- [ ] **Step 1: `requestJson` の失敗するテストを書く。** すべてのリクエストに `X-Requested-With: XMLHttpRequest` と `redirect: "manual"` が付く。`type` が `"opaqueredirect"` の応答は、`status` が401の `ApiError` になる。本文がJSONでない401も、`status` が401の `ApiError` になる。
- [ ] **Step 2: `requestJson` を直し、テストを通す。**
- [ ] **Step 3: ログインの画面の失敗するテストを書く。** `/api/local-login/users` が401か404なら `AccessLogin` が出る。通信の失敗なら、今までどおり再試行を出す。`expired` がないときの「ログイン」は `leavePage.reload` を呼ぶ。`expired` のときのリンクは `href="/login-complete"`、`target="lifelog-login"`（名前を付けると、何度押しても同じタブが使われる。`noopener` を付けると毎回新しいタブになるので付けない）。「続きから使う」は `onLogin` を呼び、失敗したら上の文言を `role="alert"` で出す。`onLogin` の実行中にもう一度押しても、1回しか呼ばない。
- [ ] **Step 4: 実装し、テストを通す。** 見た目と、フォーカスの扱いは、今の `ExpiredLogin` を使う。
- [ ] **Step 5: ログアウトの失敗するテストを書く。** `DELETE /api/local-login` が204なら今までどおり `renew`。401か404なら `leavePage.goTo` に `/cdn-cgi/access/logout?returnTo=` と、`encodeURIComponent(location.origin + "/")` をつないだURLを渡す。通信の失敗なら、今までどおりエラーを出す。
- [ ] **Step 6: 実装し、テストを通す。**
- [ ] **Step 7: E2Eを書く。** `page.route` で `/api/**` を401にして、公開した環境の期限切れを再現する。

```ts
test("入力の途中でAccessの期限が切れても、ログインし直すと続けられる", async ({ page, context }) => {
  // 予定の追加で予定名に「健診」と入力 → /api/**を401にする → 保存
  await expect(page.getByText("ログインの期限が切れました。入力中の内容は残っています")).toBeVisible();
  const [tab] = await Promise.all([
    context.waitForEvent("page"),
    page.getByRole("link", { name: "新しいタブでログイン" }).click(),
  ]);
  await expect(tab.getByRole("heading", { name: "ログインしました" })).toBeVisible();
  // /api/**の差し替えを外す → 元のタブで「続きから使う」
  await expect(page.getByLabel("予定名")).toHaveValue("健診");
});
```

  ほかのサイトへの転送（302）でも同じ画面になるテストも加える。
- [ ] **Step 8: 画面のキャプチャとGIFを取り、確認のコマンドをすべて実行し、コミットする。** `feat: Cloudflare Accessのログインに画面を対応させる`

### Task 3: セキュリティのヘッダーを足す

**Files:**
- Create: `apps/web/public/_headers`
- Test: `tests/e2e/security-headers.spec.ts`

`_headers` には、すべて `/*` にかける形で次の値を書く。

```text
Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'
Referrer-Policy: no-referrer
X-Content-Type-Options: nosniff
```

`style-src` の `'unsafe-inline'` は、Radix UIが `<style>` を足すために要る。

- [ ] **Step 1: ヘッダーの失敗するE2Eを書く。** `/` と `/settings` の応答に3つのヘッダーが上の値で付く。カレンダー、シート、ダイアログ、日付の欄を開いても、`securitypolicyviolation` が1件も起きない。
- [ ] **Step 2: ヘッダーを足し、E2Eをすべて通す。** CSPで動かなくなった画面があれば、許可を広げる前に、要る理由をPRに書く。
- [ ] **Step 3: 確認のコマンドをすべて実行し、コミットする。** `feat: 画面にセキュリティのヘッダーを足す`

### Task 4: TerraformでD1、R2、Workerの入れ物、Accessを定義する

**Files:**
- Create: `infra/{data,worker,access,variables,outputs,versions}.tf`、`infra/.terraform.lock.hcl`
- Create: `scripts/terraform.sh`
- Modify: `.github/workflows/ci.yml`（lintのジョブ）、`.gitignore`、`docs/coding-rules.md`
- Test: `infra/lifelog.tftest.hcl`

**Interfaces:**
- Produces: `scripts/terraform.sh <init|plan|apply|output|import> [引数...]`
- Produces: 出力 `database_id` と `access_aud`（`access_aud` は `sensitive = true`）
- 変数: `account_id`、`team_name`、`allowed_emails`、`google_client_id`、`google_client_secret`。`account_id` のほかの4つは `sensitive = true` にする。`allowed_emails` は、3つのアドレスをコンマで区切った文字列

バージョンは、Terraformを `>= 1.11`、`cloudflare/cloudflare` を `~> 5.30` にする。ロックファイルには `darwin_arm64` と `linux_amd64` を入れる。

リソースと値:

| ファイル | リソース | 値 |
| --- | --- | --- |
| data | `cloudflare_d1_database` | `name = "lifelog"`、`primary_location_hint = "apac"`、`prevent_destroy` |
| data | `cloudflare_r2_bucket` | `name = "lifelog-backup"`、`location = "apac"`、`prevent_destroy` |
| data | `cloudflare_r2_bucket_lifecycle` | すべてのファイルを、90日（`max_age = 7776000`）で消す |
| worker | `cloudflare_worker` を2つ | `name` は `lifelog` と `lifelog-backup`。`prevent_destroy`。`ignore_changes = [subdomain, observability, logpush, tail_consumers, tags]`。ほかの値は書かない |
| access | `cloudflare_zero_trust_organization` | `session_duration = "720h"`。`auth_domain` は今の値と同じにする。`prevent_destroy` |
| access | `cloudflare_zero_trust_access_identity_provider` | `type = "google"` |
| access | `cloudflare_zero_trust_access_policy` | `decision = "allow"`。`include` に3つの `email` |
| access | `cloudflare_zero_trust_access_application` | `type = "self_hosted"`、`destinations` は `type = "worker"`、`worker_id = cloudflare_worker.lifelog.id` の1つだけ、`allowed_idps` はGoogleだけ、`auto_redirect_to_identity = false`、`session_duration = "720h"`、`http_only_cookie_attribute = true`、`same_site_cookie_attribute = "lax"`、`prevent_destroy`。ポリシーは `id` で参照する |

状態ファイルの保存先は、[Cloudflareの資料](https://developers.cloudflare.com/terraform/advanced-topics/remote-backend/)のとおり `backend "s3"` で書く。`bucket = "lifelog-tfstate"`、`use_lockfile = true`、`key` は `lifelog/terraform.tfstate`。接続先のURLにはアカウントIDが入るので、ファイルには書かず、`AWS_ENDPOINT_URL_S3` で渡す。

`scripts/terraform.sh` は、Keychainのサービス名 `lifelog-terraform` から次の値を読む。

| Keychainの名前 | 渡す環境変数 |
| --- | --- |
| `api-token` | `CLOUDFLARE_API_TOKEN` |
| `state-key-id`、`state-key-secret` | `AWS_ACCESS_KEY_ID`、`AWS_SECRET_ACCESS_KEY` |
| `account-id` | `TF_VAR_account_id` と、`AWS_ENDPOINT_URL_S3` のURL |
| `team-name`、`allowed-emails`、`google-client-id`、`google-client-secret` | 同じ名前の `TF_VAR_*` |

- [ ] **Step 1: 失敗するテストを書く。** `mock_provider "cloudflare"` と `command = plan` を使い、Cloudflareにはつながない。アドレスは `user1@example.com` の形の仮の値にする。確かめるのは次の点: D1、R2、2つのWorkerの名前、90日の決まり、守る対象がWorker「lifelog」だけ、許可が `allow` の1つで中身が3つのアドレスだけ、ログイン方法がGoogleだけ、セッションが `720h`。アドレスが2つ、4つ、`@` がない値のときは、変数の検証で断る。
- [ ] **Step 2: `infra` を実装し、テストを通す。** `terraform -chdir=infra init -backend=false`、`terraform -chdir=infra test`。
- [ ] **Step 3: `scripts/terraform.sh` を書く。** 値が1つでもなければ、足りない名前だけを表示して止める。値は表示しない。`-out` が付いた `plan` と、`CI` が設定された環境での `plan`、`apply` は断る。`apply` は、`main` と同じコミットで、変更がないときだけ動かす。
- [ ] **Step 4: `.gitignore` に `.terraform/`、`*.tfstate*`、`*.tfvars`、`*.tfplan` を足す。**
- [ ] **Step 5: CIのlintのジョブに、`infra` に対する `terraform fmt -check`、`init -backend=false`、`validate`、`test` を足す。** シークレットは渡さない。
- [ ] **Step 6: `docs/coding-rules.md` に、仕様書の「分担」、Wranglerが書き込む5つの設定を `wrangler.jsonc` だけに書く決まり、`plan` の表示を外に貼らない決まりを書く。**
- [ ] **Step 7: 確認のコマンドをすべて実行し、コミットする。** `feat: D1、R2、Workerの入れ物、AccessをTerraformで定義する`

### Task 5: 公開用の設定、自動の公開、手順書を作る

**Files:**
- Create: `docs/deploy.md`、`scripts/deploy-production.sh`、`scripts/check-deploy-config.mjs`
- Test: `scripts/check-deploy-config.test.mjs`、`scripts/deploy-production.test.mjs`（`node --test`。CIのlintのジョブで動かす）
- Modify: `apps/api/wrangler.jsonc`、`.github/workflows/ci.yml`、`docs/coding-rules.md`、`README.md`、`package.json`（`deploy:production`）、`apps/api/package.json`（`db:migrate:remote`、`deploy`）

**Interfaces:**
- Produces: `pnpm check:deploy`。`checkDeployConfig(config: object): string[]` が問題の一覧を返し、1つでもあれば終了コード1。
- Produces: `production` ブランチ。`main` でCIがすべて成功したコミットだけを指す
- Produces: `pnpm deploy:production`。Workers Buildsの公開コマンドにする

`wrangler.jsonc` に次の値を足す。

```jsonc
"workers_dev": true,
// バージョンごとのURLは使わない。
"preview_urls": false,
// リクエストのヘッダーにはメールアドレスが入るので、エラーだけを残す。
"observability": { "enabled": true, "logs": { "invocation_logs": false } }
```

`ci.yml` に足すジョブの骨組みは次のとおり。`permissions` は、このジョブだけ `contents: write` にする。

```yaml
publish:
  name: Promote main to production
  needs: [same-tree, lint, test, e2e]
  if: >-
    ${{ !cancelled() && github.event_name == 'push' && github.ref == 'refs/heads/main'
    && (needs.same-tree.outputs.passed == 'true'
    || (needs.lint.result == 'success' && needs.test.result == 'success' && needs.e2e.result == 'success')) }}
  permissions: { contents: write }
  concurrency: { group: publish-production, cancel-in-progress: false }
  timeout-minutes: 5
```

このジョブはリポジトリのコードを取り出さず、`gh api` だけを使う。`production` がなければ `GITHUB_SHA` で作る。あれば `compare/production...$GITHUB_SHA` の `status` で分ける。

| `status` | 動き |
| --- | --- |
| `ahead` | `force=false` で `main` の内容を `production` に反映する |
| `identical`、`behind` | 「新しいコミットが公開済みです」と書いて、成功で終わる |
| `diverged` | 失敗で終わる |

`scripts/deploy-production.sh` は `set -euo pipefail` で始め、次の順に動かす。`WORKERS_CI_BRANCH` が `production` でなければ、何もせずに失敗で終わる。

1. `pnpm check:deploy`
2. `wrangler d1 time-travel info lifelog`
3. `wrangler d1 migrations apply lifelog --remote`
4. `wrangler deploy`
5. `APP_URL` の `/api/me` と `/` を、ログインせず、`User-Agent: lifelog-deploy-check` で呼ぶ。401か302でなければ失敗にする。`/` が200なら、Accessが働いていない。

Workers Buildsに設定する値（`docs/deploy.md` に書く）:

| 項目 | 値 |
| --- | --- |
| リポジトリ | このリポジトリだけを、GitHub Appに見せる |
| ブランチ | `production` |
| プレビューのビルド | 切る |
| ルートのフォルダ | `/` |
| ビルドコマンド | `pnpm build` |
| 公開コマンド | `pnpm deploy:production` |
| トークン | 仕様書の「トークンと設定の置き場所」の5つの権限で、利用者が作ったもの |
| ビルド用の変数 | `APP_URL`（シークレット） |

- [ ] **Step 1: `checkDeployConfig` の失敗するテストを書く。** 次のそれぞれを問題として返す: `vars` に `LOCAL_LOGIN` がある、`keep_vars` が `true`、`preview_urls` が `false` でない、`database_id` が `00000000-0000-0000-0000-000000000000`。正しい設定では空の一覧を返す。
- [ ] **Step 2: 実装し、テストを通す。** 今の `wrangler.jsonc` に対する `pnpm check:deploy` は、`database_id` の1件だけで失敗する。
- [ ] **Step 3: `publish` ジョブとスクリプトを書く。** `actionlint` と `shellcheck` で確かめる。
- [ ] **Step 4: 公開せずに確かめる。** 偽の `wrangler` を `PATH` の先頭に置き、マイグレーションが失敗すると `wrangler deploy` が呼ばれないこと、`production` 以外のブランチでは何も呼ばれないことを確かめる。`wrangler deploy --dry-run` で、画面のファイルとD1の設定が入ることを確かめる。PRのCIで `publish` が飛ばされ、マージの後に `production` が `main` と同じコミットになることを見る。
- [ ] **Step 5: `docs/coding-rules.md` に、マイグレーションの決まりを足す。** 仕様書の「失敗したとき」の2項目を書く。
- [ ] **Step 6: `docs/deploy.md` を書く。** 仕様書の「利用者が行うこと」を、開く画面、押すボタン、入力する値の順に書く。続けて、次の操作を書く: Workerを前のバージョンに戻す、D1を戻す（消える記録の説明と、戻す前のブックマークの控えも）、許可するアカウントを変える（Keychainの値を直して Terraformを適用する）、状態ファイルを失ったときに取り込み直す、スマホをなくしたときにログインを切る、公開用のトークンを作り直す。
- [ ] **Step 7: READMEに、公開の仕組みと `docs/deploy.md` へのリンクを足す。URLは書かない。**
- [ ] **Step 8: 確認のコマンドをすべて実行し、コミットする。** `feat: mainへのマージで自動的に公開する`

### Task 6: Terraformの適用と最初の公開

**始める条件:** 利用者が、この計画を見て「進めてよい」と言っていること。

**Files:**
- Modify: `apps/api/wrangler.jsonc`（`database_id`）、`infra/`（適用して違った所）、`docs/deploy.md`（実際の画面と違った所）、仕様書（確かめた結果）

- [ ] **Step 1: 利用者が、仕様書の「利用者が行うこと」の1から9を行う。** Keychainへの登録には、値を画面に出さずに聞く `security add-generic-password -U -s lifelog-terraform -a <名前> -w` を使う。`-w` は最後に置き、値を続けて書かない。適用の前に、Zero Trustの組織を `import` で取り込む。`plan` で、足すのが8つ（D1、R2のバケット、90日の決まり、Workerの入れ物2つ、ログイン方法、ポリシー、アプリ）で、変わるのが組織のセッションの長さだけであることを、利用者が確かめてから適用する。Workers Buildsは、`docs/deploy.md` の値でつなぐ。つないだ時点でビルドが動いても、仮の `database_id` を `pnpm check:deploy` が断るので、公開はされない。GitHub Appに見せるリポジトリがこの1つだけであることを、GitHubの設定画面で確かめる。
- [ ] **Step 2: `database_id` を差し替えるPRを出し、利用者がマージする。** 値は `scripts/terraform.sh output -raw database_id` で調べる。このマージが最初の公開になる。
- [ ] **Step 3: 公開を確かめる。** CIが `main` の内容を `production` に反映した後に、Workers Buildsが動く。動かなければ、仕様書の「流れ」にある代わりの形を利用者に相談する。 `apps/api/migrations` のすべてのマイグレーションが成功し、GitHubのログとチェックに、URL、メールアドレス、トークンが出ていない。ログインせずに `/` を開くと、Accessのログインに進む。`/` が画面を返したら、Workers Buildsの接続を切り、管理画面で `workers.dev` のURLを止めてから原因を調べる。
- [ ] **Step 4: 利用者が、11を行う。** AUDは `scripts/terraform.sh output -raw access_aud` の結果を、表示せずに `wrangler secret put ACCESS_AUD` へ渡す。終わったら `plan` をもう一度動かし、差分がないことを確かめる。Workerに差分が出たら、適用せずに、その項目の持ち主を仕様書の「Workerの分担」で決め直す。
- [ ] **Step 5: ログインせずに確かめる。** 次のすべてが、記録も画面も返さない: `/`、`/api/me`、`/api/health`、`/manifest.webmanifest`、でたらめな `Cf-Access-Jwt-Assertion` を付けた `/api/me`、`lifelog_local_user` のCookieを付けた `/api/me`。`X-Requested-With: XMLHttpRequest` を付けた `/api/me` は401を返す。
- [ ] **Step 6: 利用者と一緒に、ログインして確かめる。** テスト用のアカウントを使う。許可した3つで開ける。許可していないアカウントでは開けない。招待リンクをログイン前に開くと、ログインの後に招待の画面が出る。ログアウトすると、ログインの画面に戻る。
- [ ] **Step 7: 期限切れを確かめる。** 予定の入力の途中で、利用者が管理画面の「Revoke existing tokens」を押す。保存すると期限切れの画面が出て、新しいタブでログインすると、入力が残ったまま保存できる。
- [ ] **Step 8: 二人のスマホで、片方の変更がもう片方に出ることを確かめる。** テスト用のグループは、二人のグループと分ける。
- [ ] **Step 9: CPUの時間を見る。** 管理画面のMetricsで、APIのリクエストのP99が10ミリ秒に収まるかを見る。超えていれば、`exceededCpu` の件数と一緒に利用者に伝え、Workers Paidにするかを決めてもらう。
- [ ] **Step 10: 戻し方を試す。** 動きの変わらないバージョンを公開し、Rollbackで前のバージョンに戻してから、もう一度公開する。
- [ ] **Step 11: 結果を仕様書の受け入れ条件に書き、#9と#112を更新する。**

### Task 7: 週1回のバックアップ

**始める条件:** コードとテスト（ステップ1と2、手順書）は、タスク5の後に始めてよい。ステップ3から5は、タスク6が終わり、本番のアプリが動いてから行う。

**Files:**
- Create: `apps/backup/package.json`、`tsconfig.json`、`wrangler.jsonc`、`vitest.config.ts`、`src/index.ts`、`src/export-database.ts`、`src/export-database.test.ts`
- Modify: `docs/deploy.md`（Worker「lifelog-backup」をWorkers Buildsにつなぐ値と、復元の手順）

**Interfaces:**
- Produces: `startExport(api: ExportApi): Promise<string>`（ブックマーク）、`findExport(api: ExportApi, bookmark: string): Promise<{ url: string }>`。`type ExportApi = { accountId: string; databaseId: string; token: string; fetch: typeof fetch }`
- Produces: `class BackupWorkflow extends WorkflowEntrypoint`。保存する名前は `d1/<日時（ISO 8601、UTC）>.sql`

設定の値:

| 項目 | 値 |
| --- | --- |
| Workerの名前 | `lifelog-backup` |
| `workers_dev`、`preview_urls` | どちらも `false` |
| Cron Triggers（`triggers.crons`） | `["0 19 * * SAT"]`（日本時間の日曜午前4時。Cloudflareの曜日の番号はほかと違うので、名前で書く）。Workflowsの `schedules` は有料プランだけなので使わない |
| R2のバケット | `lifelog-backup`（タスク6で作成済み）。Wranglerではつなぐだけにする。Workerの入れ物も、タスク6で作成済み |
| シークレット | `D1_EXPORT_TOKEN`（権限はD1だけ）、`ACCOUNT_ID` |

- [ ] **Step 1: 失敗するテストを書く。** `startExport` は `output_format: "polling"` を送り、`at_bookmark` を返す。応答にブックマークがなければ例外を投げる。`findExport` は `signed_url` がまだなければ例外を投げる（Workflowsがやり直す）。例外の文に、トークンと `signed_url` を含めない。
- [ ] **Step 2: 実装し、テストを通す。** 取り出した内容は、変数にためずにR2へ流す。`scheduled` のハンドラーは、Workflowsのインスタンスを1つ作るだけにする。`fetch` のハンドラーは404だけを返す。
- [ ] **Step 3: 利用者が、Worker「lifelog-backup」をWorkers Buildsにつなぐ。** ブランチとトークンは「lifelog」と同じ。対象のファイルは `apps/backup/**` と `pnpm-lock.yaml`、公開コマンドは `pnpm --filter @lifelog/backup exec wrangler deploy`。
- [ ] **Step 4: 公開の後に、利用者が書き出し用のトークンを作ってWorkerのシークレットに登録し、管理画面から1回動かす。** R2にファイルができることを確かめる。
- [ ] **Step 5: 復元を試す。** 別のD1「lifelog-restore-test」に取り込み、表ごとの件数が本番と同じことを確かめる。ファイルの中身は表示しない。終わったら、利用者の了承を得て、試したD1を消す。
- [ ] **Step 6: `docs/deploy.md` に、復元の手順と、月に1回、最後のコピーの日付を見る手順を書く。**
- [ ] **Step 7: 確認のコマンドをすべて実行し、コミットする。** `feat: 週1回、データのコピーを残す`
