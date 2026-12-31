# LINEへの通知の計画

設計は[LINEへの通知の設計](../specs/2026-12-31-line-notification-design.md)。3つのPRを積みます。どれもテストを先に書きます。

## 1. カードを作る

- `packages/domain/src/reports/`: 週の区切り、支出の集計（先週との差、多いカテゴリ3つ、負担額）、予定とTodoの並びと件数の上限。
- `apps/api/src/modules/line/application/`: 記録を読んでまとめる。ほかの機能のデータは、interfaceで受け取る。
- `apps/api/src/modules/line/infrastructure/flex-message.ts`: カードのJSONと、通知に出る短い文。

## 2. 決まった時刻に送る

- `wrangler.jsonc` のcronを2つ（日曜12:00 UTC、毎日22:00 UTC）と、`index.ts` の `scheduled`。

このPRには、合言葉でつなぐAPI、`line_links` のテーブル、ログインなしの受け口も入れた。3で取り除く。

## 3. 設定を開発者側に移す

- 送り先とLifeLogのグループを、シークレットから読む。
- 合言葉、つながりのAPI、受け口、Accessの例外を取り除く。
- `apps/api/scripts/line-setup.mjs`: LINEのグループを調べ、見本のカードを送り、シークレットを登録する。
- `docs/line.md` に、利用者が行う手順を書く。

## 4. `line_links` のテーブルを消す

3を公開した後に、別のPRで行う（[公開した後のマイグレーション](../../coding-rules.md#公開した後のマイグレーション)）。
