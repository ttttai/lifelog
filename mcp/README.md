# LifeLogのMCP

AIエージェントから、LifeLogの予定、Todo、家計簿を使うためのMCPサーバーです。Macで動き、公開済みのLifeLogのAPIを呼びます。

操作できるのは、ログインした人がアプリで見られるグループの記録だけです。グループのもう一人が入れた記録も含みます。**見た記録の中身は、使うAIに送られます。**

## 登録する

次のものが要ります。

- Node.js 22以上
- [Codex](https://developers.openai.com/codex/mcp)か[Claude Code](https://code.claude.com/docs)。Codexは、ChatGPTのMacアプリに入っているものも使えます
- [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/)（`brew install cloudflared`）

リポジトリで `pnpm install` を済ませてから、使うAIに合わせて、どちらかのコマンドを動かします。両方で使うときは、両方を動かします。

```sh
pnpm mcp:install codex
pnpm mcp:install claude
```

LifeLogのURLを入れると、ブラウザが開きます。いつものGoogleアカウントでログインし、AIのアプリを開き直すと使えます。

`~/.lifelog-mcp` に置いたファイルが動くので、リポジトリのブランチを切り替えても影響しません。コードを新しくしたときは、同じコマンドをもう一度動かします。

## 使い方の例

- 「来週の予定を見せて」
- 「金曜の19時から21時に、駅前で食事の予定を入れて」
- 「先月の食費を合計して」
- 「スーパーで3,200円使った。割り勘で付けておいて」

## 使える道具

| 道具 | 内容 |
| --- | --- |
| `get_overview` | 今日の日付、メンバー、カテゴリ |
| `list_events` | 期間内の予定 |
| `add_events`、`update_event`、`delete_events` | 予定の追加、変更、削除 |
| `list_todos` | 未完了のTodo、完了済みのTodo、期間内に締切があるTodo |
| `add_todos`、`update_todo`、`delete_todos` | Todoの追加、変更、完了、削除 |
| `list_account_book` | 期間内の支出、収入、固定費 |
| `add_transactions`、`update_transaction`、`delete_transactions` | 支出と収入の追加、変更、削除 |
| `list_fixed_costs` | 固定費の設定 |
| `add_fixed_cost`、`change_fixed_cost`、`end_fixed_cost`、`delete_fixed_cost` | 固定費の追加、変更、終了、削除 |
| `add_category` | カテゴリの追加 |

追加と削除は、1回に100件までです。追加は、頼むとすぐに保存します。削除では、1件でもAIが先に内容を見せ、了承すると実行します。固定費の変更で、過去の月の記録が変わるときと、後の月に登録した変更が消えるときも、先に内容を見せます。**削除した記録は元に戻せません。**

Codexでは、これとは別に、追加、変更、削除の前にCodexの承認が入ります。承認を自動審査に任せる設定（`approvals_reviewer`）では、利用者には聞かれません。その場合も、削除の前にAIが内容を見せる決まりは変わりません。

ほかのアプリから移すときは、元の記録の番号を `sourceId` に付けるように頼みます。同じ記録をもう一度入れても増えず、LifeLogで直した内容も変わりません。

## ログインし直す

ログインは約1か月で切れます。切れた後にAIに頼むとブラウザが開くので、ログインしてから、もう一度頼みます。

「ログインの証明が使えなくなっています」と出たら、保存された証明を消してから、登録のコマンドを動かします。`cloudflared` でログインしたほかのサービスも、ログインし直しになります。

```sh
rm ~/.cloudflared/*-token
pnpm mcp:install codex
```

## 登録を外す

登録したAIのコマンドで外してから、置いたファイルを消します。

```sh
codex mcp remove lifelog
claude mcp remove --scope user lifelog
rm -r ~/.lifelog-mcp
```

## 開発

手元のLifeLogにつなぐときは、`pnpm dev` を動かし、別の名前で登録します。

```sh
pnpm --filter @lifelog/mcp build
claude mcp add lifelog-dev -e LIFELOG_URL=http://localhost:5173 -e LIFELOG_LOCAL_EMAIL=user1@example.com -- node "$PWD/mcp/dist/server.mjs"
```

フォルダの分け方と依存の決まりは、[コーディングルール](../docs/coding-rules.md)にあります。
