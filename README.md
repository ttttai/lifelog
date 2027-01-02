# LifeLog

予定、Todo、家計簿を1つにまとめたWebアプリです。2人までのグループで共有できます。主にスマホでの利用を想定していますが、パソコンからも使えます。

| カレンダー | Todo | 資産管理 |
| --- | --- | --- |
| <img src="docs/images/calendar.png" alt="1か月の予定とTodoの締切が並ぶカレンダーの画面" width="250"> | <img src="docs/images/todos.png" alt="未完了のTodoが締切の順に並ぶ画面" width="250"> | <img src="docs/images/account-book.png" alt="1か月の支出をカテゴリ別の円グラフと金額で示す資産管理の画面" width="250"> |

## 背景

以前は予定管理、タスク管理、家計簿に別々のアプリを使っていて、どれもカレンダーを使うのに、記録が分散していました。そこで、予定、タスク、お金の記録を1つのカレンダーで見られるように、LifeLogを作りました。

## 主な機能

- **カレンダー**: 二人の予定とTodoの締切を、月ごとに見られます。日ごとの支出と収入にも切り替えられます。
- **Todo**: 締切と担当者を決めて、やることを二人で管理します。
- **家計簿**: 支出、収入、毎月の固定費を記録し、月ごとの収支とカテゴリ別の内訳を見られます。支出は二人で分けて記録できます。
- **資産と統計**: 口座ごとの金額を月末に記録して、資産の推移を見られます。月ごとの収支も1年分を並べて見られます。

## 技術構成

| 対象 | 採用する技術 |
| --- | --- |
| フロントエンド | React |
| API | Hono |
| データベース | Cloudflare D1 |

リポジトリは次の構成のモノレポです。

```text
apps/web            画面
apps/api            API
apps/backup         週1回、D1のデータをR2にコピーするWorker
packages/domain     業務ルール
packages/contract   画面とAPIで共有する型と入力の検証ルール
mcp                 AIエージェントから使うためのMCPサーバー
```

## AIエージェントから使う

CodexやClaude Codeに頼んで、予定、Todo、家計簿の記録を見たり、追加、変更、削除したりできます。登録の手順は [mcp/README.md](mcp/README.md) にあります。

## ローカルで動かす

pnpm 12が必要です。Node.js 22に付属するcorepackではpnpm 12を起動できないので、npmでインストールします。

```sh
npm install -g pnpm@12
pnpm install
pnpm dev
```

`pnpm dev` は画面（http://localhost:5173）とAPI（ポート8787）を起動します。アプリで使うNode.jsは、`package.json` の指定に合わせてpnpmが用意します。

### 開発用のログイン

ログイン画面で、`user1@example.com`、`user2@example.com`、`user3@example.com` の3人から選びます。パスワードは要りません。招待を試すときは、別のブラウザかプライベートウィンドウで2人目としてログインし、招待リンクを開きます。

このログインは、`pnpm dev` と `pnpm preview`（E2Eテスト用を含む）で起動し、`localhost` か `127.0.0.1` で開いたときだけ使えます。それ以外の場所では、Cloudflare Accessの署名がないリクエストをAPIがすべて拒否します。

ビルドした画面をAPIと同じWorkerから配信して確かめるには、次のコマンドを実行して http://localhost:8787 を開きます。

```sh
pnpm build
pnpm preview
```

`pnpm dev` と `pnpm preview` は、サーバーを起動する前にローカルのデータベースへマイグレーションを適用します。データは `apps/api/.wrangler` に保存されます。最初の状態に戻すには、サーバーを止めて次のコマンドを実行します。

```sh
rm -rf apps/api/.wrangler/state
```

E2Eテストでは、別の場所（`apps/api/.wrangler/e2e`）のデータベースを毎回作り直すので、このデータは変わりません。

テーブルを変えるときは `apps/api/src/shared/infrastructure/schema.ts` を直し、`pnpm db:generate` でマイグレーションを作ります。

## 公開する

`main` にマージしてCIが成功すると、CIが `main` の内容を `production` ブランチに反映し、CloudflareのWorkers Buildsがテーブルの変更とWorkerの公開を行います。Workers Buildsをつなぐまでは、マージしても公開されません。

D1、R2、Accessは `infra` のTerraformで管理し、Macから適用します。

準備、元に戻す方法、困ったときの対応は [docs/deploy.md](docs/deploy.md) に書いています。LINEへの通知を始める手順は [docs/line.md](docs/line.md) にあります。

## 確認する

```sh
pnpm lint         # Biome
pnpm lint:layers  # 層のルール
pnpm typecheck    # 型検査
pnpm test         # 単体テスト
pnpm test:scripts # 公開とTerraformのスクリプトのテスト
```

E2Eテストはビルドした画面に対して実行します。ポート8787を使うので、`pnpm dev` や `pnpm preview` は止めておきます。ブラウザのインストールは初回とPlaywrightを更新したときに必要です。

```sh
pnpm exec playwright install chromium
pnpm build
pnpm test:e2e
```

仕様書の受け入れ条件は `tests/e2e/acceptance.spec.ts` で1つずつ確かめています。CIでは、iPhoneと同じWebKitでも一部のE2Eテストを動かします。

開発の進め方は [AGENTS.md](AGENTS.md)、コーディングルールは [docs/coding-rules.md](docs/coding-rules.md) に書いています。
