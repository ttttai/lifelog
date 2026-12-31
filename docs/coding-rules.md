# コーディングルール

## 構成

APIは機能ごとにフォルダを分け、その中を3層にします。

- `presentation`: リクエストを受け取り、入力を検証し、レスポンスを返す
- `application`: 処理の流れを組み立てる。一般にservice層と呼ばれる役割はここが担う
- `infrastructure`: D1への保存など、外部とのやり取りを行う

複数の機能が使うコードは `apps/api/src/shared/` に置き、中を同じ3層に分けます。

画面の共通の部品は `apps/web/src/components/` に置きます（`ui/` はshadcn/uiの書き方の部品）。`features` から読み込めます。

割り勘の計算などの業務ルールは `packages/domain` に置きます。

AIエージェントから使うMCPサーバーは `mcp/` に置きます。APIをHTTPSで呼ぶだけで、業務ルールは持ちません。中は次の3つに分けます。

- `tools`: AIに見せる道具の名前、説明、入力を決め、結果を返す。機能ごとに1ファイルにする
- `records`: 追加、編集、削除に共通の決まりを守る
- `lifelog`: ログインと、APIとの通信を行う

ほかのグループのデータを読み書きできないように、次の2つを守ります。

- グループのデータを扱うAPIは、`/api/groups/:groupId` の下に置きます。所属の確認は、この下のルートだけにかかります。例外は、所属する前に使うAPI（グループの作成、招待の確認と参加）、ログイン中の本人の情報を返す `/api/me`、LINEの署名で確かめる `/api/line/webhook` です。
- グループのデータを扱う保存の関数は、最初の引数で `GroupAccess` を受け取ります。`GroupAccess` は所属の確認だけが作れます。例外は、グループの作成と招待からの参加、LINEのつながりを合言葉で決める処理と、通知を送るグループの一覧です。どれも、呼ぶ時点で所属を確かめられません。通知は、一覧の1件ごとに所属を確かめてから記録を読みます。

家計簿の機能名は `account-book` とします。ファイル名は、`create-expense.ts` のように何をするかか、`events.ts` のように何を扱うかがわかる名前にします。

`application` の処理は、扱う記録ごとに1つのファイルにまとめます。たとえば、予定の取得、追加、更新、削除は `events.ts` に置きます。次のどれかに当てはまるときは、ファイルを分けます。

- 250行を超えた
- 続きの読み込みや、複数の記録の集計のように、別の理由で変わる処理が混ざった
- DBなどとの境界のinterfaceである（`event-repository.ts` のように分ける）

## lintで確認するルール

次の2つで確認します。どちらもCIで実行し、違反はすべてエラーにします。

```sh
pnpm lint         # Biome（biome.json）
pnpm lint:layers  # Biomeで表せないルール（scripts/）
```

### 依存の向き

依存を一方向にそろえ、業務ルールをHonoやD1なしでテストできるようにします。型だけの読み込み、再エクスポート、`import()` も対象です。

| 場所 | 読み込めないもの | 理由 | 直し方 |
| --- | --- | --- | --- |
| `packages/domain` | 外部パッケージ、`apps/*`、ほかの`packages/*` | 業務ルールを何にも依存させない | 必要な値は引数で受け取る |
| `application` | Hono、Drizzle、`cloudflare:*`、`@cloudflare/*`、`presentation`、`infrastructure` | 処理の流れをHTTPやDBから切り離す | `application`にinterfaceを定義し、実装を引数で受け取る |
| `application` | `D1Database`や`Env`などのWorkersの型 | importなしでも依存できてしまう | 同上 |
| `presentation` | Drizzle、`cloudflare:*`、`@cloudflare/*`、`infrastructure` | DBの操作は`application`を経由する | `application`の関数を呼ぶ |
| `presentation` | `Env`、`Cloudflare`、`D1Database`などのD1の型 | `c.env.DB`で直接DBを操作できてしまう | 同上 |
| 3つの層 | `apps/api/src/app`、`apps/api/src/index` | 組み立てのファイルを経由すると、ほかの層に届く | 必要なものは引数で受け取る |
| `infrastructure` | `presentation` | 依存が逆向きになる | 共有する型は`application`に置く |
| `apps/api/src`のその他の場所 | `infrastructure` | 実装の組み立てを1か所にまとめる | `index.ts`で組み立てて渡す |
| `apps/web` | `apps/api`のファイル | 画面とAPIを別々に変えられるようにする | HTTPで呼び、型は`packages/contract`に置く |
| `apps/api`の外 | `apps/api/src`の`infrastructure` | 実装はAPIの中だけで使う | 共有する形は`packages/contract`に置く |
| `apps/api/src/modules/<機能>` | ほかの機能のフォルダ | 機能を独立して変えられるようにする | 業務ルールは`packages/domain`へ移す。組み合わせは`app.ts`や`index.ts`で行う |
| `apps/api/src/shared` | `apps/api/src/modules` | 共通コードを経由して、機能どうしがつながってしまう | 機能に必要なものは引数で受け取る |
| `apps/web/src/features/<機能>` | ほかの機能のフォルダ、`app/` | 同上 | 共通の部品は`components/`か`lib/`へ移す。組み合わせは`app/`で行う |
| `apps/web/src/components`、`apps/web/src/lib` | `features/`、`app/` | 共通コードを経由して、機能どうしがつながってしまう | 機能に必要なものは引数で受け取る |
| `mcp` | `apps/*`、`packages/domain` | APIと別々に変えられるようにする | HTTPで呼び、型は`packages/contract`から読み込む |
| `mcp/src/records`、`mcp/src/lifelog` | `mcp/src/tools`、`server.ts`、MCPのSDK。`lifelog`からは`records`も | 保存の決まりと通信を、MCPの形式から切り離す | 必要なものは引数で受け取る |
| `mcp/src/tools`の機能ごとのファイル | ほかの機能の道具 | 機能を独立して変えられるようにする | 共通のものは`tool-result.ts`、`date-range.ts`、`record-input.ts`、`records`に置く |
| `apps/*`、`packages/*` | `mcp` | アプリをMCPに依存させない | 共有する形は`packages/contract`に置く |

`apps/api/src/modules/` のファイルは、`<機能>/presentation`、`<機能>/application`、`<機能>/infrastructure` のどれかに置きます。`apps/api/src/shared/` のファイルは、`shared/presentation`、`shared/application`、`shared/infrastructure` のどれかに置きます。ほかの場所にはどの層のルールもかからないため、エラーにします。

`shared` にも、表の3つの層のルールがそのままかかります。機能から `shared` を読み込むときも同じ向きに従います。たとえば、機能の `application` が読み込めるのは `shared/application` だけです。

例外は次の3つです。

- `apps/api/src/index.ts` は `infrastructure`（`shared/infrastructure` を含む）を読み込めます。
- `packages/domain` のテスト（`*.test.ts`）は `vitest` を読み込めます。
- `apps/api/test` のテストは `apps/api/src` を読み込めます。

Workersの型を新しく使い始めるときは、`biome.json`の`deniedGlobals`にあるか確認し、なければ追加します。

### 読み込み先がわかる書き方

次の書き方はBiomeが読み込み先を調べられないので使えません。例外は、`packages/domain` と `apps/api/src` 以外のテストだけです。

- `require()`、`import x = require()`
- 型の位置の `import("...")`
- 文字列リテラル以外を渡す `import()`（テンプレート文字列や変数）
- `import.meta.glob`

ファイルの先頭の `import type` か、`import("./file")` に書き換えます。

`packages/domain` と `application` では `/// <reference ...>` も使えません。型の定義を読み込んで、外部やWorkersに依存できてしまうためです。必要な型はinterfaceとして定義します。

### `useEffect`

`apps/web` では `useEffect`、`useLayoutEffect`、`useInsertionEffect` を直接使えません。描画の中で計算できる値やイベントで足りる処理に使うと、余分な再描画や不具合の原因になるためです。

- データの取得: TanStack Query（`useQuery`、`useMutation`）を使う
- ほかの値から計算できる値: 描画の中で計算する
- 操作への反応: イベントハンドラに書く

外部との同期などで必要な場合は、`apps/web/src/lib/effects/` に共通フックを作り、理由をコメントで残します。このフォルダは必要になるまで作りません。

`react` は `import { useState } from "react"` のように名前を指定して読み込みます。`import * as React` や `import React` では、これらのフックの使用を追えないためエラーにします。型だけを使う `import type` は使えます。

### そのほか

| ルール | 理由 | 直し方 |
| --- | --- | --- |
| `any`を使わない | 型の確認が効かなくなる | 具体的な型を書く。外から来る値は`unknown`で受けて検証する |
| lintを無効化するコメントには理由を書く | あとで消せるか判断できるようにする | `// biome-ignore lint/<グループ>/<ルール>: 理由` の形にする |
| 循環importをしない | 読み込む順番で値が未定義になる | 共通する部分を別のファイルに分ける |

## CloudflareのTerraformとWrangler

| 対象 | 管理するもの |
| --- | --- |
| D1、R2、Workerの入れ物、Access | Terraform（`infra`） |
| コード、バインディング、`workers.dev` の公開、ログ、Cron、テーブルの変更 | Wrangler（`wrangler.jsonc` と `migrations`） |

- 1つの設定は、どちらか片方だけに書きます。`wrangler deploy` は `subdomain`、`observability`、`logpush`、`tail_consumers`、`tags` を毎回書き込むので、この5つは `infra` に書きません。
- Terraformは `scripts/terraform.sh` で、利用者のMacだけから動かします。CIで行うのは、書式、構文、仮の値を使ったテストだけです。
- `plan` と `apply` の表示、状態ファイルには、メールアドレスやシークレットが入ることがあります。PR、issue、チャットに貼りません。
- アカウントID、メールアドレス、チーム名、シークレットは、リポジトリに書きません。

## 公開した後のマイグレーション

公開は、テーブルの変更、Workerの順に反映します。Workerの公開に失敗すると、テーブルだけが新しくなります。そのときも前のバージョンが動くように、次の決まりを守ります。

- 1つのPRでは、前のバージョンが動き続ける変更だけをします（表や、空でもよい列を足すなど）。
- 列や表を消す、名前を変える、条件を厳しくする変更は、それを使わないバージョンを公開した後に、別のPRで行います。

最初の公開より前に `main` に入れる変更には、この決まりは要りません。

## レビューで確認すること

lintでは判断できないので、レビューで確認します。

- 業務ルールが `packages/domain` にあり、`application`、`presentation`、`infrastructure`、画面に書かれていないこと
- 各層が役割どおりであること。入力の検証は `presentation`、処理の流れは `application`、外部とのやり取りは `infrastructure`
- 画面のデータ取得にTanStack Queryを使っていること
- DBを扱う `infrastructure` の実装が `withDbErrorLog` を使っていること。失敗の原因を残してから投げ直し、渡した値（メールアドレスや名前）はログに出さない
- グループのデータを扱うAPIが、「構成」に書いた例外を除き、`/api/groups/:groupId` の下にあること
- グループのデータを扱う保存の関数が、最初の引数で `GroupAccess` を受け取っていること。例外は、「構成」に書いたものだけ
- `apps/web/src/lib/effects/` のフックが本当に必要で、理由がコメントにあること
- lintを無効化する理由が妥当であること
- 別のファイルの再エクスポートを経由して、依存の向きのルールをすり抜けていないこと
- `biome.json`の`deniedGlobals`にないWorkersのグローバル（型や`caches`のような値）を`application`で使っていないこと。以前からあるものも含む。見つけたら`deniedGlobals`に追加する
- 機能名とファイル名が「構成」の決まりに合っていること
- コードのコメントが日本語で、コードから読み取れない理由を書いていること。`// @vitest-environment node` のような、道具が読む決まった書き方は除く
