# LINEへの通知の計画

設計は[LINEへの通知の設計](../specs/2026-12-31-line-notification-design.md)。3つのPRを積みます。どれもテストを先に書きます。

## 1. カードを作る

- `packages/domain/src/reports/`: 週の区切り、支出の集計（先週との差、多いカテゴリ3つ、負担額）、予定とTodoの並びと件数の上限。
- `apps/api/src/modules/line/application/`: 記録を読んでまとめる。ほかの機能のデータは、interfaceで受け取る。
- `apps/api/src/modules/line/infrastructure/flex-message.ts`: カードのJSONと、通知に出る短い文。

## 2. LINEとつなぎ、決まった時刻に送る

- `line_links` のテーブルと、保存の関数。
- `/api/groups/:groupId/line` の下に、状態、合言葉、やめる、試しに送るAPI。
- `/api/line/webhook`。署名を確かめ、合言葉のほかは読み捨てる。
- `wrangler.jsonc` のcronを2つ（日曜12:00 UTC、毎日22:00 UTC）と、`index.ts` の `scheduled`。
- `infra/access.tf` に、公開するパスを1つ足す。

## 3. 設定の画面と手順

- 設定に「LINE通知」を足す。シークレットがないときは出さない。
- `docs/line.md` に、利用者が行う手順を書く。
