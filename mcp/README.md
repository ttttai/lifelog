# LifeLogのMCP

AIエージェントから、LifeLogの予定、Todo、家計簿を使うためのMCPサーバーです。Macで動き、公開済みのLifeLogのAPIを呼びます。

操作できるのは、ログインした人がアプリで見られるグループの記録だけです。グループのもう一人が入れた記録も含みます。**見た記録の中身は、使うAIに送られます。**

## 登録する

次のものが要ります。

- Node.js 22以上
- [Claude Code](https://code.claude.com/docs)
- [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/)（`brew install cloudflared`）

リポジトリで `pnpm install` を済ませてから、次のコマンドを動かします。

```sh
pnpm mcp:install
```

LifeLogのURLを入れると、ブラウザが開きます。いつものGoogleアカウントでログインし、Claude Codeを開き直すと使えます。

`~/.lifelog-mcp` に置いたファイルが動くので、リポジトリのブランチを切り替えても影響しません。コードを新しくしたときは、同じコマンドをもう一度動かします。

## 使える道具

| 道具 | 内容 |
| --- | --- |
| `get_overview` | 今日の日付、メンバー、カテゴリ |
| `list_events` | 期間内の予定 |
| `list_todos` | 未完了のTodo、完了済みのTodo、期間内に締切があるTodo |
| `list_account_book` | 期間内の支出、収入、固定費 |
| `list_fixed_costs` | 固定費の設定 |

## ログインし直す

ログインは約1か月で切れます。切れた後にAIに頼むとブラウザが開くので、ログインしてから、もう一度頼みます。

「ログインの証明が使えなくなっています」と出たら、保存された証明を消してから、登録のコマンドを動かします。`cloudflared` でログインしたほかのサービスも、ログインし直しになります。

```sh
rm ~/.cloudflared/*-token
pnpm mcp:install
```

## 登録を外す

```sh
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
