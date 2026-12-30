# 公開の手順

LifeLogをCloudflareに公開し、動かし続けるための手順です。仕組みと理由は[設計](superpowers/specs/2026-12-30-cloudflare-release-design.md)に書いています。

次の値は、PR、issue、チャット、このリポジトリに書きません。

- メールアドレス、トークン、シークレット、アカウントID、チーム名、アプリのURL
- `scripts/terraform.sh` の `plan` と `apply` の表示

画面の項目名は2026-12-30のCloudflareの資料に合わせています。

## 普段の公開

1. PRを `main` にマージします。
2. GitHub ActionsのCIがすべて成功すると、`production` ブランチが同じコミットまで進みます。
3. CloudflareのWorkers Buildsが、テーブルの変更とWorkerの公開を行います。

結果はCloudflareの管理画面の **Workers & Pages > lifelog > Deployments > View build history** で見ます。

`infra` を変えたPRはマージしただけでは反映されません。[Terraformを適用する](#terraformを適用する)を行います。

## 最初の準備

上から順に行います。パスワード、トークン、シークレットは、利用者が自分で入力します。

### 1. Cloudflareのアカウント

1. [管理画面](https://dash.cloudflare.com/)に入り、右上の人のアイコンの **My Profile > Authentication** で、2段階認証が有効なことを確かめます。
2. **Workers & Pages** を開き、**Your subdomain** の **Change** で、URLに使う名前を決めます。アプリのURLは `https://lifelog.<決めた名前>.workers.dev` になります。氏名やメールアドレスとわかる名前は避けます。
3. **Zero Trust** を開き、チーム名を決めて、無料プラン（Zero Trust Free）を選びます。支払い方法の入力が要りますが、無料プランでは請求されません。
4. **R2 object storage** を開き、画面の案内に沿ってR2を使い始めます。
5. R2で **Create bucket** を押し、`lifelog-tfstate` という名前のバケットを作ります。公開の設定（Public access）は有効にしません。Terraformの状態ファイルを置く場所です。

### 2. トークン

作った値は一度しか表示されません。表示されている間に登録します。

**Terraform用のトークン**

[API tokens](https://dash.cloudflare.com/?to=/:account/settings/profile/api-tokens) の **Create token > Start from scratch > Start with an Account policy** で作ります。対象は自分のアカウントだけ、期限は90日にします。

| 種類 | 権限 |
| --- | --- |
| Account | D1: Edit |
| Account | Workers R2 Storage: Edit |
| Account | Workers Scripts: Edit |
| Account | Access: Apps and Policies: Edit |
| Account | Access: Organizations, Identity Providers, and Groups: Edit |

値は、次のコマンドでMacのKeychainに登録します。動かした後に聞かれたら貼り付けます。コマンドには値を書きません。

```sh
security add-generic-password -U -s lifelog-terraform -a api-token -w
```

登録するのはこの1つだけです。`scripts/terraform.sh` が、アカウントIDをCloudflareから読み取り、状態ファイルを置くR2のキーを[トークンから求めます](https://developers.cloudflare.com/r2/api/tokens/#get-s3-api-credentials-from-an-api-token)。

### 3. Terraform

Terraform 1.11以上を入れます。

```sh
brew install hashicorp/tap/terraform
```

### 4. 最初の適用

`main` の最新のコミットで行います。

1. 準備をします。

   ```sh
   git switch main && git pull
   scripts/terraform.sh init
   ```

2. 差分を見ます。

   ```sh
   scripts/terraform.sh plan
   ```

   取り込むものが1つ（Zero Trustに登録したときに作られた組織）、足すものが8つ（D1、R2のバケット、90日で消す決まり、Workerの入れ物2つ、ログイン方法、ポリシー、アプリ）、変わるものが1つ（組織のセッションの長さ）、消すものが0であることを確かめます。違うときは、適用せずに原因を調べます。

3. 適用します。もう一度差分が出るので、2と同じことを確かめて `yes` と入れます。

   ```sh
   scripts/terraform.sh apply
   ```

4. D1の `database_id` を調べます。これだけでは読み書きできない値なので、リポジトリに書けます。

   ```sh
   scripts/terraform.sh output -raw database_id
   ```

### 5. ログインの値

Terraformが作るのは箱だけなので、値は管理画面で入れます。入れるまでは、だれもログインできません。

**Googleのログイン**

1. [Google Cloudの管理画面](https://console.cloud.google.com/)で、新しいプロジェクトを作ります。
2. **APIs & Services > Credentials > Configure Consent Screen > Get started** を開き、アプリ名と連絡先を入れ、Audienceは **External** を選びます。
3. **Create OAuth client** を押し、種類は **Web application** を選んで、次の値を入れます。
   - Authorized JavaScript origins: `https://<チーム名>.cloudflareaccess.com`
   - Authorized redirect URIs: `https://<チーム名>.cloudflareaccess.com/cdn-cgi/access/callback`
4. **Client ID** と **Client secret** を、Cloudflareに直接貼り付けます。**Zero Trust > Integrations > Identity providers** で「Google」を編集し、**App ID** にClient ID、**Client secret** に同じ名前の値を入れて保存します。
5. **Audience** の公開状態は **Testing** のままにします。ログインだけに使うアプリは、[テスト用の利用者の登録も、7日間の期限も要りません](https://support.google.com/cloud/answer/15549945)。公開しようとすると、ホームページやプライバシーポリシーのURLを求められます。

**許可するアカウント**

1. **Zero Trust > Access controls > Policies** で、「LifeLogを使う人」の **Edit** を押します。
2. **Include** の **Emails** から `nobody@example.com` を消し、許可する3つのメールアドレスを入れて保存します。

最後に `scripts/terraform.sh plan` を動かし、差分がないことを確かめます。

### 6. Workers Builds

Workerに一度もプログラムを入れていない間は、GitHubとつなぐ **Connect** が押せません。先に、404を返すだけの仮のプログラムを入れます。URLは無効のままで、最初の公開のときに本物と置き換わります。

```sh
pnpm --filter @lifelog/api exec wrangler login
```

```sh
dir="$(mktemp -d)"
echo 'export default { fetch: () => new Response("Not Found", { status: 404 }) };' > "$dir/index.js"
for name in lifelog lifelog-backup; do
  echo "{ \"name\": \"$name\", \"main\": \"index.js\", \"compatibility_date\": \"2026-12-01\", \"workers_dev\": false, \"preview_urls\": false }" > "$dir/$name.jsonc"
  pnpm --filter @lifelog/api exec wrangler deploy --config "$dir/$name.jsonc"
done
```

次に、**Workers & Pages > lifelog > Settings > Builds > Connect** で、GitHubとつなぎます。

1. GitHubの画面では **Only select repositories** を選び、`lifelog` だけを見せます。
2. 次の値を入れます。

   | 項目 | 値 |
   | --- | --- |
   | Git branch | `production`。まだなければ、`main` のCIが1回成功すると作られる |
   | Build command | `pnpm build` |
   | Deploy command | `pnpm deploy:production` |
   | Root directory | `/` |
   | API token | **Create new token**。自分で作ったトークンは、一覧に出なかった |

3. **Settings > Build > Branch control** で、**Enable Preview Builds** を外します。
4. **My Profile > API Tokens** で、自動で作られたトークン（`Workers Builds - 日時`）の権限を直します。値が変わる **Roll** は押しません。D1の権限がないと、テーブルを変えられません。R2の権限があると、状態ファイルとバックアップを読めてしまいます。

   | 権限 | すること |
   | --- | --- |
   | Account: D1: Edit | 足す |
   | Account: Workers KV Storage: Edit | 消す |
   | Account: Workers R2 Storage: Edit | 消す |
   | Zone: Workers Routes: Edit | 消す |
   | Account: Workers Scripts: Edit、Account Settings: Read | 残す |
   | User: User Details: Read、Memberships: Read | 残す |

5. **Settings > Build** の中の **Build variables and secrets** に `APP_URL` を足し、アプリのURLを、末尾の `/` なしで入れます。種類はSecretにします。Buildの外にある **Variables and Secrets** は、アプリが動くときに使う別の欄です。
6. つないだときにビルドが動いても、`database_id` が仮の値の間は「設定を確かめる」で止まり、公開されません。

### 7. 最初の公開

`apps/api/wrangler.jsonc` の `database_id` を、4で調べた値に差し替えるPRをマージします。`apps/backup/wrangler.jsonc` の `DATABASE_ID` も同じ値にします。CIが成功すると、最初の公開が始まります。

公開が終わったら、ログインしていないブラウザでアプリのURLを開き、Googleでのログインに進むことを確かめます。画面が開いてしまったら、すぐに[ログインしなくても開けるとき](#ログインしなくても開けるとき)を行います。

### 8. APIの設定

ここまでは、許可したアカウントで開いても、APIがすべてのリクエストを断ります。次の2つを登録すると使えるようになります。

1. チーム名とAUDを、画面に出さずに登録します。すぐに反映されるので、公開し直す必要はありません。

   ```sh
   scripts/terraform.sh output -raw access_team_name | pnpm --filter @lifelog/api exec wrangler secret put ACCESS_TEAM_NAME
   ```

   ```sh
   scripts/terraform.sh output -raw access_aud | pnpm --filter @lifelog/api exec wrangler secret put ACCESS_AUD
   ```

2. `scripts/terraform.sh plan` をもう一度動かし、差分がないことを確かめます。

### 9. バックアップ

アプリが動いてから行います。毎週日曜の午前4時に、D1の内容をR2の `lifelog-backup` にコピーします。90日たったコピーは消えます。

1. **My Profile > API Tokens** で、書き出し用のトークンを作ります。権限は **Account > D1: Edit** だけ、対象は自分のアカウントだけにします。書き出しにもEditの権限が要ります。
2. **Workers & Pages > lifelog-backup > Settings > Builds > Connect** で、GitHubとつなぎます。違うのは次の値だけで、ほかは[6. Workers Builds](#6-workers-builds)と同じです。`APP_URL` は要りません。

   | 項目 | 値 |
   | --- | --- |
   | Build command | 空にする |
   | API token | **Create new token** を選ぶ。`lifelog` のトークンは選べなかったので、別に作る |
   | Deploy command | `pnpm --filter @lifelog/backup exec wrangler deploy` |
   | Build watch paths | `apps/backup/*` と `pnpm-lock.yaml` |

3. つないだだけでは動かないので、**View build history** から1回ビルドします。
4. シークレットを2つ登録します。`D1_EXPORT_TOKEN` は、聞かれたら1のトークンを貼り付けます。

   ```sh
   pnpm --filter @lifelog/backup exec wrangler secret put D1_EXPORT_TOKEN
   ```

   ```sh
   scripts/terraform.sh output -raw account_id | pnpm --filter @lifelog/backup exec wrangler secret put ACCOUNT_ID
   ```

5. 日曜を待たずに1回動かします。

   ```sh
   pnpm --filter @lifelog/backup exec wrangler workflows trigger lifelog-backup
   ```

6. **R2 object storage > lifelog-backup** の `d1/` に、ファイルができたことを確かめます。

書き出している間は、アプリからD1を使えません。データが少ないうちは、すぐに終わります。

## バックアップを確かめる

失敗しても通知は届きません。月に1回、**R2 object storage > lifelog-backup** の `d1/` を開き、最後のファイルが7日以内のもので、大きさが0でないことを見ます。

新しいファイルがなければ、**Workers & Pages** の **Workflows > lifelog-backup** でエラーを見ます。HTTP 403なら、書き出し用のトークンを作り直します。

## バックアップから復元する

7日以内なら、先に[データを戻す](#データを戻す)を検討します。それより前に戻すときだけ、コピーを使います。

本番のD1には直接取り込まず、新しいD1に取り込んで中身を確かめます。

1. **R2 object storage > lifelog-backup** から、使うファイルをダウンロードします。二人の記録がすべて読める形で入っているので、リポジトリの外に置き、終わったら消します。
2. 新しいD1を作り、取り込みます。

   ```sh
   pnpm --filter @lifelog/backup exec wrangler d1 create lifelog-restore
   ```

   ```sh
   pnpm --filter @lifelog/backup exec wrangler d1 execute lifelog-restore --remote --file=<ファイルの場所>
   ```

3. 表ごとの件数を、本番と比べます。次のコマンドを、`lifelog` と `lifelog-restore` の両方に、表の名前を変えて動かします。

   ```sh
   pnpm --filter @lifelog/backup exec wrangler d1 execute lifelog-restore --remote --command="SELECT count(*) FROM events"
   ```

4. 本番をこのD1に切り替えるかは、利用者が決めます。切り替えるときは、`apps/api/wrangler.jsonc` と `apps/backup/wrangler.jsonc` のIDと、`infra` のD1の定義を合わせて変えます。今のD1は、切り替えた後もしばらく消しません。

## Terraformを適用する

`infra` を変えたPRをマージした後に行います。

```sh
git switch main && git pull
scripts/terraform.sh plan
scripts/terraform.sh apply
```

消すもの（destroy）や作り直すもの（replace）が出たら、適用せずに原因を調べます。

ログイン方法「Google」かポリシー「LifeLogを使う人」が変わる差分を適用した後は、[5. ログインの値](#5-ログインの値)が残っているかを管理画面で確かめます。

トークンの期限が切れていたら、[2. トークン](#2-トークン)のとおりに作り直し、Keychainの `api-token` を登録し直します。

## 許可するアカウントを変える

1. **Zero Trust > Access controls > Policies** で「LifeLogを使う人」の **Edit** を押し、**Emails** を直して保存します。
2. 外したアカウントのログインを切ります。**Zero Trust > Team & Resources > Users** でその人を選び、**Action > Revoke** を押します。

この一覧とGoogleの値は、Terraformの差分に出ません。だれを許可しているかは、この画面で確かめます。

## 前のバージョンに戻す

1. **Workers & Pages > lifelog > Deployments** で、戻したいバージョンの右の3つの点から **Rollback** を選びます。
2. 原因のPRを取り消すPRをマージします。取り消さないと、次の公開で同じ不具合が戻ります。

戻るのはWorkerだけです。D1のテーブルと記録は変わりません。

## データを戻す

**戻した時点より後の記録は、二人の分ともすべて消えます。** 必ず利用者が決めてから行います。戻せるのは、無料プランでは7日前までです。

1. 二人とも、アプリでの入力を止めます。
2. 今の位置（ブックマーク）を調べて、控えます。戻した結果が違ったときに、元に戻すために使います。

   ```sh
   pnpm --filter @lifelog/api exec wrangler d1 time-travel info lifelog
   ```

3. 戻す位置を決めます。公開の前に戻すなら、その公開のビルドのログにある「公開する前のD1の位置」を使います。時刻で決めるなら、2のコマンドに `--timestamp="2027-01-01T12:00:00+09:00"` の形で付けて調べます。
4. 戻します。

   ```sh
   pnpm --filter @lifelog/api exec wrangler d1 time-travel restore lifelog --bookmark=<戻す位置>
   ```

5. テーブルを変えた公開より前に戻したら、Workerもその前のバージョンに戻します。

## スマホをなくしたとき

1. なくした人のGoogleアカウントで、なくした端末をログアウトさせます。
2. **Zero Trust > Team & Resources > Users** でその人を選び、**Action > Revoke** を押します。

すべての端末のログインを切るときは、**Zero Trust > Access controls > Applications** で「LifeLog」の **Edit** を開き、**Revoke existing tokens** を押します。

## 公開用のトークンを作り直す

トークンが使えなくなると、公開だけが止まります。アプリは動き続けます。

`lifelog` と `lifelog-backup` は、別のトークンを使います。使えなくなった方だけを作り直します。

1. **Workers & Pages** で対象のWorkerを開き、**Settings > Build** の **API token** で **Create new token** を選びます。
2. `lifelog` では、できたトークンの権限を、[6. Workers Builds](#6-workers-builds)の4のとおりに直します。
3. 失敗したビルドをやり直し、成功したら、古いトークンを **My Profile > API Tokens** で消します。

## 困ったとき

### ログインしなくても開けるとき

記録を守るため、先にURLを止めます。

1. **Workers & Pages > lifelog > Settings > Builds** で、GitHubとの接続を切ります。つないだままだと、次の公開でURLが元に戻ります。
2. **Settings > Domains & Routes** で、`workers.dev` の **Disable** を押します。
3. `scripts/terraform.sh plan` で、Accessの設定に差分がないかを調べます。

### ビルドが失敗したとき

失敗した所より先には進まないので、公開中のアプリは前のバージョンのまま動いています。

| ログの最後 | すること |
| --- | --- |
| `pnpm.cjs` が見つからない | Cloudflare側のCorepackが古く、pnpm 12を起動できていない。下の「pnpmが起動しないとき」を行う |
| 設定を確かめる | 表示された設定を直すPRをマージする |
| テーブルを変える | マイグレーションを直すPRをマージする。失敗したファイルの変更は取り消されている |
| Workerを公開する | ビルドをやり直す。テーブルは新しくなっている |
| ログインしていない人が開けないことを確かめる | [ログインしなくても開けるとき](#ログインしなくても開けるとき)を行う。`000`、`404`、`5xx` なら、アプリが開けるかを先に見る |

**pnpmが起動しないとき:** **Settings > Build** で次のように変えます。

| 項目 | 値 |
| --- | --- |
| Build variables | `SKIP_DEPENDENCY_INSTALL` に `1` |
| Build command | `npm install -g corepack@latest && pnpm install --frozen-lockfile && pnpm build` |

### マージしても公開が始まらないとき

1. GitHub ActionsのCIで「Promote main to production」（`main` の内容を `production` ブランチに反映するジョブ）が成功しているかを見ます。
2. 成功しているのにビルドが動かなければ、Workers Buildsの **Git branch** が `production` かを確かめます。

### Terraformの状態ファイルを失ったとき

Cloudflareにあるものは消えません。空の状態から取り込み直します。取り込む前に `apply` を動かすと、同じものをもう1つ作ろうとします。

`scripts/terraform.sh import <名前> <ID>` を、次の順に動かします。Zero Trustの組織は、適用するときに自動で取り込まれます。IDは管理画面のURLや詳細の画面にあります。

| 名前 | ID |
| --- | --- |
| `cloudflare_d1_database.lifelog` | `<アカウントID>/<database_id>` |
| `cloudflare_r2_bucket.backup` | `<アカウントID>/lifelog-backup/default` |
| `cloudflare_worker.lifelog`、`cloudflare_worker.backup` | `<アカウントID>/<WorkerのID>` |
| `cloudflare_zero_trust_access_identity_provider.google` | `accounts/<アカウントID>/<ログイン方法のID>` |
| `cloudflare_zero_trust_access_policy.family` | `<アカウントID>/<ポリシーのID>` |
| `cloudflare_zero_trust_access_application.lifelog` | `accounts/<アカウントID>/<アプリのID>` |

90日で消す決まり（`cloudflare_r2_bucket_lifecycle.backup`）は取り込めないので、`plan` で足すものに出ます。ほかに足すものがなければ、適用します。
