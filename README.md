# LifeLog

予定、Todo、家計簿を1つにまとめるWebアプリです。スマホとパソコンの両方から使えるようにします。主にスマホでの利用を想定しています。PWAには今後対応する予定です。

現在は、利用者とグループ、カレンダーでの予定の管理、予定のカテゴリ、Todoの機能まで使えます。家計簿はまだ実装していません。

## 今できること

- 開発用の利用者でログインし、ログアウトする
- 表示名とグループ名を決めて、グループを作る
- 招待リンクを相手に送り、同じグループに参加してもらう。グループに入れるのは2人まで
- 設定で表示名とグループ名を変え、招待リンクを作り直す
- カレンダーの月を、矢印、スワイプ、「今日」で移動する
- カレンダーで、表示するメンバーと「予定 / 家計簿」を切り替える
- 日付を押して、その日の予定とTodoを見る
- 終日、時刻あり、複数日、繰り返しの予定を、追加、編集、削除する。繰り返しの予定は、すべての回をまとめて変える
- 設定で予定のカテゴリの名前と色を決め、並び替え、非表示にする。予定のフォームからも足せる
- 予定にカテゴリを付け、カレンダーをその色で見る。カテゴリのない予定は灰色になる
- ほかの人が先に変えた予定は、上書きせずに知らせる
- 締切と担当者を決めてTodoを追加、編集、削除し、予定に紐づける。Todoの画面では、未完了と完了済みを切り替えて見る
- Todoを完了にし、元に戻す。Todoの画面でも、予定の画面でも、カレンダーの1日の詳細でも押せる
- Todoの締切と、その月の未完了の件数を、カレンダーで見る

家計簿の金額は、まだ0のままです。

## 予定している機能

- **家計簿**: 支出を記録し、集計する
- **グループ**: 自分の記録と、グループで合算した記録をワンタッチで切り替える

## 技術構成

| 対象 | 採用する技術 |
| --- | --- |
| フロントエンド | React |
| API | Hono |
| データベース | Cloudflare D1 |

次の構成のモノレポです。

```text
apps/web            画面
apps/api            API
packages/domain     業務ルール
packages/contract   画面とAPIで共有する型と入力の検証ルール
```

## ローカルで動かす

pnpm 12が必要です。Node.js 22に付属するcorepackではpnpm 12を起動できないので、npmで入れます。

```sh
npm install -g pnpm@12
pnpm install
pnpm dev
```

`pnpm dev` は画面（http://localhost:5173）とAPI（ポート8787）を起動します。アプリで使うNode.jsは、`package.json` の指定に合わせてpnpmが用意します。

### 開発用のログイン

ログイン画面で、`user1@example.com`、`user2@example.com`、`user3@example.com` の3人から選びます。パスワードはありません。招待を試すときは、別のブラウザかプライベートウィンドウで2人目にログインし、招待リンクを開きます。

このログインは、`pnpm dev` と `pnpm preview`（E2Eテスト用を含む）で起動し、`localhost` か `127.0.0.1` で開いたときだけ使えます。本番のログインはまだありません。

ビルドした画面をAPIと同じWorkerから配信して確かめるには、次を実行して http://localhost:8787 を開きます。

```sh
pnpm build
pnpm preview
```

`pnpm dev` と `pnpm preview` は、始める前にローカルのデータベースへマイグレーションを適用します。データは `apps/api/.wrangler` に保存されます。最初の状態に戻すには、サーバーを止めて次を実行します。

```sh
rm -rf apps/api/.wrangler/state
```

E2Eテストは別の場所（`apps/api/.wrangler/e2e`）のデータベースを毎回作り直すので、このデータは変わりません。

テーブルを変えるときは `apps/api/src/shared/infrastructure/schema.ts` を直し、`pnpm db:generate` でマイグレーションを作ります。

## 確認する

```sh
pnpm lint         # Biome
pnpm lint:layers  # 層のルール
pnpm typecheck    # 型検査
pnpm test         # 単体テスト
```

E2Eテストはビルドした画面に対して実行します。ポート8787を使うので、`pnpm dev` や `pnpm preview` は止めておきます。ブラウザの取得は初回と、Playwrightを更新したときに必要です。

```sh
pnpm exec playwright install chromium
pnpm build
pnpm test:e2e
```

開発の進め方は [AGENTS.md](AGENTS.md)、コーディングルールは [docs/coding-rules.md](docs/coding-rules.md) に記載しています。
