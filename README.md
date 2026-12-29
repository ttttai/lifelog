# LifeLog

予定、Todo、家計簿を1つにまとめるWebアプリです。スマホとパソコンの両方から使えるようにします。主にスマホでの利用を想定しています。PWAには今後対応する予定です。

現在は土台を作った段階です。画面には、APIとデータベースにつながったかどうかだけを表示します。下の機能はまだ実装していません。

## 予定している機能

- **カレンダー**: 画面全体に大きく表示し、予定を管理する
- **Todo**: 予定に紐づけて管理し、締め切りをカレンダーに表示する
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
