# 「わが家計」のデータの取り込み

「わが家計」の記録を、公開済みのLifeLogに1回だけ移す道具です。考え方は[設計](../../docs/superpowers/specs/2026-12-30-account-book-import-design.md)にあります。

家計の記録が読める形で入るので、作業用のファイルは `~/lifelog-import`、「わが家計」全体のコピーは `~/account-book-backup` に置きます。どちらもリポジトリの外です。中身をリポジトリ、PR、issue、チャットに貼らないでください。

## 始める前に

- 二人とも、LifeLogのグループに参加しておきます。
- 5が終わるまで、二人ともLifeLogと「わが家計」に入力しません。
- 「わが家計」のフォルダの `.env` に、`PROD_DB_URL` があることを確かめます。
- Docker Desktopを起動します。
- このリポジトリの `main` を最新にして、`pnpm install` を動かします。

コマンドは、リポジトリの一番上のフォルダで動かします。

## 1. 「わが家計」の記録を取り出す

読み取り専用で読むので、「わが家計」の記録は変わりません。最後に「わが家計」のフォルダを書きます。

```bash
tools/account-book-import/export-old.sh ~/Desktop/account-book
```

次の2つができます。

- `~/lifelog-import/old.json`: LifeLogに移す記録
- `~/account-book-backup/account-book.sql`: 予算や資産推移も含む、「わが家計」のすべての表のコピー。移行が終わっても消さずに残します。ログインの情報は入りません。

## 2. LifeLogの家計簿の表を書き出す

予定、Todo、利用者のメールアドレスは書き出しません。

```bash
pnpm --filter @lifelog/api exec wrangler d1 export lifelog --remote --no-schema --table groups --table memberships --table categories --table transactions --table transaction_shares --table fixed_costs --table fixed_cost_revisions --table fixed_cost_shares --output ~/lifelog-import/lifelog.sql
```

## 3. 手元で試す

```bash
node tools/account-book-import/run.mjs prepare
```

1回目は `settings.json` ができて止まります。「参考」の名前と番号を見て、次の項目を書き、もう一度動かします。

| 項目 | 書くこと |
| --- | --- |
| `oldGroupId` | 二人で使っている「わが家計」のグループの番号 |
| `groupId` | LifeLogのグループの番号 |
| `members` | 「わが家計」のメンバーの番号ごとに、LifeLogの同じ人の番号。二人だけを残す |
| `categories` | 別のカテゴリに移すものだけ。例: `"expense:外食": "食費"` |

「LifeLogに前からある家計簿の記録」が0件かを確かめます。0件でなければ、試しに入れたものかを確かめ、要らなければアプリで消します。

「一致しました」と出たら、`report.md` を開いて、月ごとの合計、カテゴリの移す先、重複の候補を確かめます。合計は「わが家計」の画面と一人ずつ比べます。`members` を逆に書いていても、「一致しました」と出るためです。`settings.json` を直したら3を、LifeLogの記録を直したら2と3をやり直します。

ここまでは、何度でもやり直せます。2の書き出しの間は、LifeLogを少しの間使えないことがあります。

## 4. 本番に入れる

1. 1の取り出しの後にどちらかのアプリに入力していれば、1から3をもう一度行います。
2. 戻すときに使う、D1の今の位置を控えます。

   ```bash
   pnpm --filter @lifelog/api exec wrangler d1 time-travel info lifelog > ~/lifelog-import/lifelog-before.txt
   ```

3. 本番に入れます。

   ```bash
   pnpm --filter @lifelog/api exec wrangler d1 execute lifelog --remote --file ~/lifelog-import/import.sql
   ```

   失敗したら、やり直す前に5の書き出しで、記録が入っていないことを確かめます。

## 5. 入れた後に確かめる

2と同じ表を、`lifelog-after.sql` に書き出します。

```bash
pnpm --filter @lifelog/api exec wrangler d1 export lifelog --remote --no-schema --table groups --table memberships --table categories --table transactions --table transaction_shares --table fixed_costs --table fixed_cost_revisions --table fixed_cost_shares --output ~/lifelog-import/lifelog-after.sql
```

```bash
node tools/account-book-import/run.mjs verify
```

合計が一致し、前からある記録が変わっていなければ、アプリで今月、先月、最初の月を開いて見え方を確かめます。確かめたら、LifeLogに入力を始めます。

合わないときは、入力しないまま、[公開の手順](../../docs/deploy.md)の「データを戻す」で、控えた位置に戻します。
