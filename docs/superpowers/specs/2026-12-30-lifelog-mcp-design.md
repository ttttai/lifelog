# LifeLogのMCP 設計

Claude CodeなどのAIエージェントから、LifeLogの予定、Todo、家計簿を見て、追加、編集、削除できるようにします。そのために、利用者のMacで動くMCPサーバー（以下、MCP）を `mcp/` に作ります。

この設計はLifeLogのコードと、CloudflareとMCPの公式の資料をもとにしています。本番のLifeLogへ、MCPの方法でログインすることはまだ試していません。

## 目的と範囲

「来週の予定を入れて」「先月の食費を見せて」のように、AIに頼んでLifeLogを使えるようにします。NotionやTimeTreeの内容を移すときも、AIが読み取ったものをこのMCPで入れます。

次のことはしません。

- NotionやTimeTreeから読み取る機能を作ること。読み取りは、使うAIエージェントに任せます。
- 移した後に、元のアプリの変更をLifeLogに反映すること
- LifeLogのAPI、テーブル、画面、Cloudflareの設定を変えること
- グループの作成、招待、名前の変更。カテゴリの名前の変更、非表示、並び替え。どちらもアプリの画面で行います。
- Macの外で動くAIから使えるようにすること

## 決まったこと

2026-12-30に利用者が決めました。

| 項目 | 内容 |
| --- | --- |
| 動かす場所 | 利用者のMac |
| コードの置き場所 | `mcp/` |
| ライブラリ | TypeScriptで標準的に使われているもの |
| ログイン | なるべく簡単な方法 |
| できること | 予定、Todo、家計簿を見る、追加、編集、削除 |
| AIに見せる範囲 | 記録の中身がAIに送られてよい |
| 元のアプリ | MCPはNotionやTimeTreeを意識しない。変更の反映も要らない |

## 全体の流れ

```mermaid
flowchart LR
  subgraph mac[利用者のMac]
    agent[AIエージェント] -->|標準入出力| mcp[MCP]
    mcp -->|証明をもらう| cf[cloudflared]
  end
  mcp -->|証明を付けてHTTPS| access[Cloudflare Access]
  access -->|本人の署名を付ける| api[LifeLogのAPI]
  api --> db[(D1)]
```

MCPはLifeLogの画面と同じAPIを呼びます。入力の確認、グループの確認、保存の決まりはAPIのものがそのまま使われます。データベースには直接つなぎません。

## ディレクトリ構成

`mcp/` は、`apps/*` や `packages/*` と同じpnpmのワークスペースの1つにします（パッケージ名は `@lifelog/mcp`）。

```text
lifelog/
├── apps/
│   ├── api/                      LifeLogのAPI。MCPはHTTPSで呼ぶだけで、コードは読み込まない
│   ├── web/                      画面。MCPとは関係しない
│   └── backup/                   バックアップ。MCPとは関係しない
├── packages/
│   ├── contract/                 APIの入力と応答の型、検証、エラーの文。MCPが読み込む
│   └── domain/                   業務ルール。MCPはcontractを通して使う
└── mcp/
    ├── README.md                 登録、使い方、更新、解除の手順
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts            1つのファイルにまとめる設定
    ├── scripts/
    │   └── install.mjs           まとめたファイルを置き、AIに登録し、ログインする
    ├── src/
    │   ├── main.ts               起動。設定を読み、下の部品を組み立てる
    │   ├── server.ts             MCPサーバーを作り、すべての道具を登録する
    │   ├── tools/                AIに見せる道具。機能ごとに1ファイル
    │   │   ├── overview.ts       自分、メンバー、カテゴリの一覧
    │   │   ├── events.ts         予定
    │   │   ├── todos.ts          Todo
    │   │   ├── transactions.ts   支出と収入、月の家計簿
    │   │   ├── fixed-costs.ts    固定費
    │   │   ├── categories.ts     カテゴリの追加
    │   │   ├── date-range.ts     期間の入力
    │   │   ├── record-input.ts   番号や了承など、記録を変える道具に共通の入力
    │   │   └── tool-result.ts    結果とエラーを、AIに返す形にする
    │   ├── records/              追加、編集、削除に共通の決まり
    │   │   ├── add-records.ts    入力の確認、二重登録の確認、保存
    │   │   ├── update-record.ts  今の記録を読み、指定された項目だけを変えて保存する
    │   │   ├── delete-records.ts 了承を確かめてから削除する
    │   │   ├── confirmation.ts   了承をもらう前に返す内容
    │   │   ├── run-each.ts       1件ずつ行い、記録ごとの結果を返す
    │   │   └── record-id.ts      元の記録の番号から、LifeLogの記録の番号を作る
    │   └── lifelog/              LifeLogとの通信
    │       ├── api.ts            APIの呼び出し。応答とエラーを読み取る
    │       ├── access-login.ts   cloudflaredでのログイン（本番）
    │       ├── local-login.ts    開発用のログイン（localhostだけ）
    │       ├── errors.ts         ログイン切れや、APIが断ったことを表すエラー
    │       ├── error-message.ts  エラーを、AIに返す文にする
    │       └── config.ts         URLの確認
    └── test/                     自動テスト。srcと同じ分け方にする
        ├── fake-api.ts           テスト用の偽のAPI
        ├── tools/
        ├── records/
        └── lifelog/
```

### 依存の向き

```mermaid
flowchart LR
  main[main.ts] --> server[server.ts]
  main --> lifelog
  server --> tools[tools/]
  tools --> records[records/]
  tools --> lifelog[lifelog/]
  records --> lifelog
  tools --> sdk[MCPのSDK]
  server --> sdk
  tools & records & lifelog --> contract[packages/contract]
  contract --> domain[packages/domain]
```

| 場所 | 役割 | 読み込めないもの |
| --- | --- | --- |
| `tools/` | 道具の名前、説明、入力を決め、結果を返す | ほかの機能の道具（`tool-result.ts`、`date-range.ts`、`record-input.ts` は除く） |
| `records/` | 保存の決まりを守る。MCPの形式を知らない | `tools/`、MCPのSDK |
| `lifelog/` | ログインとHTTPの通信をする | `tools/`、`records/`、MCPのSDK |
| `mcp/` 全体 | | `apps/*`、`@lifelog/domain` |

`apps/*` と `packages/*` からは `mcp/` を読み込めません。これらの決まりは、ほかの場所と同じようにlintで確かめ、`docs/coding-rules.md` に書きます。

APIの3層（`presentation`、`application`、`infrastructure`）に当たるものですが、MCPには業務ルールとデータベースがないので、役割がそのままわかる名前にします。

## 使うライブラリ

| 用途 | ライブラリ | 理由 |
| --- | --- | --- |
| MCPの通信 | [公式のTypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk)のv2（`@modelcontextprotocol/server`） | 公式が安定版としている。2025年の仕様を使うAIエージェントともつながる。v1は修正だけが続く版なので使わない |
| 入力の確認 | Zod（`packages/contract` と同じ版） | SDKとLifeLogの両方が使っている |
| まとめる | Vite | リポジトリですでに使っている |
| テスト | Vitest、公式SDKのクライアント | 同上 |

## 登録

`pnpm mcp:install codex`（Claude Codeでは `pnpm mcp:install claude`）を1回動かすと、次の順に進みます。

1. LifeLogのURLを聞く
2. コードを1つのファイルにまとめ、`~/.lifelog-mcp/server.mjs` に置く
3. URLを `~/.lifelog-mcp/config.json` に保存し、選んだAIに `lifelog` という名前で登録する。URLはリポジトリに書かない
4. ブラウザを開き、Googleログインを待つ

リポジトリの外に置くので、ブランチを切り替えてもMCPは動き続けます。コードを新しくしたときは、同じコマンドをもう一度動かします。

## ログインと権限

1. Googleでログインすると、Cloudflare Accessが、LifeLogに許可したアカウントかを確かめます。許可していないアカウントは断られます。
2. ログインの証明（トークン）を、`cloudflared` がMacに保存します。約1か月有効です。
3. MCPはAPIを呼ぶたびに `cloudflared` から証明をもらい、`cf-access-token` ヘッダーに付けます。
4. Accessが証明を確かめ、APIは署名の中のメールアドレスで利用者を見分け、グループのメンバーかを確かめます。

操作できるのは、ログインした人がアプリで見られるグループの記録だけです。同じグループのもう一人の記録も含みます。ほかのグループの記録はAPIが断ります。

証明の期限が切れていたら、MCPはブラウザを開き、「ログインしてから、もう一度頼んでください」とAIに返します。ログインが終わるのを待ち続けません。

### ほかの方法を選ばない理由

| 方法 | 選ばない理由 |
| --- | --- |
| AccessのManaged OAuth | Accessの設定を変え、ログインの処理を自分で作ることになる。`cloudflared` が使えなかったときの候補にする |
| サービストークン | メールアドレスがなく、本人として操作できない。長く使える鍵をMacに置くことになる |

## 道具

AIに見せる道具は19個です。

| ファイル | 見る | 追加 | 編集 | 削除 |
| --- | --- | --- | --- | --- |
| `overview.ts` | `get_overview` | | | |
| `events.ts` | `list_events` | `add_events` | `update_event` | `delete_events` |
| `todos.ts` | `list_todos` | `add_todos` | `update_todo` | `delete_todos` |
| `transactions.ts` | `list_account_book` | `add_transactions` | `update_transaction` | `delete_transactions` |
| `fixed-costs.ts` | `list_fixed_costs` | `add_fixed_cost` | `change_fixed_cost`、`end_fixed_cost` | `delete_fixed_cost` |
| `categories.ts` | | `add_category` | | |

- `get_overview` は、自分、メンバー、カテゴリの番号と名前を返します。ほかの道具は、この番号でメンバーとカテゴリを指定します。
- `list_events` と `list_account_book` は、APIと同じく1回に100日までです。
- `update_todo` で、完了にすることと、未完了に戻すこともできます。
- `change_fixed_cost` は指定した月から内容を変え、`end_fixed_cost` は終わる月を決めます。
- 名前が複数形の `add_` と `delete_` は、1回に100件まで扱えます。

## 追加、編集、削除の決まり

### 先に確かめる操作

次の操作は、1回目は何も変えずに内容の一覧を返します。AIが一覧を利用者に見せ、了承をもらってから `confirmed: true` を付けて呼ぶと実行します。

- 削除（1件でも）
- 固定費の内容か終わる月を変えると、過去の月の記録が変わるか、後の月に登録した変更が消えるとき

そのほかの操作は、頼まれたらすぐに保存します。まとめて追加するときも同じです（2026-12-30に利用者が決定）。

`confirmed` を付けるのはAIなので、了承を技術的に保証するものではありません。道具の説明に決まりを書き、CodexやClaude Codeの実行前の確認と合わせて使います。削除した記録を1件だけ戻す方法はありません。

### 二重登録を防ぐ

追加するときに、元の記録の番号（`sourceId`。例: `notion:<ページの番号>`）を付けられます。同じ `sourceId` からはいつも同じ番号の記録ができるので、次のようになります。

| 場合 | 結果 |
| --- | --- |
| 同じ記録がすでにある | 保存せず「登録済み」と返す。LifeLogで直した内容は変わらない |
| LifeLogで削除した記録をもう一度入れる | 新しく入る |
| `sourceId` を付けない | 毎回新しい記録になる |

### 保存に失敗したとき

- 追加では、すべての入力を先に確かめます。1件でも誤りがあれば何も保存せず、何件目のどの項目かを返します。文字数を超えたものを切り捨てません。
- 保存は1件ずつ行い、記録ごとに「保存した」「登録済み」「失敗」を返します。1件が失敗しても残りを続けます。ログインが切れたときと、つながらないときはそこで止め、残りを「未実行」と返します。
- 自動でのやり直しはしません。
- 編集では、今の記録を読み、指定された項目だけを変えて保存します。その間に別の人が変えていたら、上書きせずに知らせます。

## 安全のための決まり

- 証明とメールアドレスを、AIへの返事、ログ、エラーの文に入れません。
- 証明は登録したURLにだけ送り、別のURLへの転送には従いません。URLは `https` だけを認めます。例外は開発用の `localhost` です。
- 予定やメモの中の文は、データとして返します。AIには、その中の指示に従わないよう説明します。
- Macをなくしたときは、`docs/deploy.md` の「スマホをなくしたとき」と同じ手順でログインを切ります。

## 確認の方法

| 段階 | 内容 |
| --- | --- |
| 自動テスト | 偽のAPIを使い、ログイン、入力の確認、二重登録、了承の確認、失敗したときの結果を確かめる |
| 手元 | `pnpm dev` のLifeLogで、すべての道具を動かし、画面でも見る |
| 本番 | 利用者がログインし、`get_overview` で読めることを見る。書き込みは、利用者の了承をもらって試しの予定を1件追加し、削除する |

テストには作ったデータだけを使います。

## 受け入れ条件

- [ ] コマンド1つとGoogleログインで、CodexかClaude Codeから使えるようになる
- [ ] 予定、Todo、支出と収入、固定費を、見る、追加、編集、削除できる
- [ ] 同じ `sourceId` の記録を2回入れても、増えず、LifeLogで直した内容も変わらない
- [ ] 「先に確かめる操作」は、`confirmed` なしでは何も変えない
- [ ] 証明とメールアドレスが、AIへの返事とログに出ない
- [ ] 依存の向きに反する読み込みを、lintが見つける
- [ ] API、テーブル、画面、Cloudflareの設定が変わっていない

## NotionとTimeTreeからの移行

#156（TimeTree）と #157（Notion）は、専用の変換を作らず、このMCPで移す形に変えます。Notionから移すのは、利用者本人の未完了のタスクだけです。TimeTreeをWeb操作で読み取るときの規約上の注意は、#156 にあります。
