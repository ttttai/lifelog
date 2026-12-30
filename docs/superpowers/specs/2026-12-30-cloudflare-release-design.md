# Cloudflareへの公開 設計

[MVPの仕様書](2026-12-29-lifelog-mvp-design.md)の「公開先」と「ログイン」を、実際に公開できる詳しさまで決めたものです。親issueは #9 です。

Cloudflare、Google、GitHubの仕様は、2026-12-30に公式資料で確かめました。資料だけでは決められず、公開した環境で確かめることは「[公開した環境で確かめること](#公開した環境で確かめること)」にまとめています。

## 目的

ローカルで完成したLifeLogを、二人のスマホから毎日使えるようにします。お金と予定の記録を扱うので、許可した3つのGoogleアカウントだけが開けるようにします。

次のことはしません。

- 3アカウント以外への公開、利用者の自由な登録
- 独自ドメイン
- PRごとのプレビュー環境
- ローカルのデータの本番への移行、「わが家計」からの取り込み

## 決まっていること

| 項目 | 内容 | 状態 |
| --- | --- | --- |
| URL | `workers.dev` の無料のURL | 決定 |
| 公開のきっかけ | `main` へのマージで自動的に公開する | 決定 |
| 公開を動かす場所 | CloudflareのWorkers Builds。GitHubにはトークンを置かない | 決定 |
| ログイン | Cloudflare AccessとGoogle認証。3アカウントだけを許可する | 決定 |
| 許可するアカウントの置き場所 | Accessのポリシー | 決定 |
| ログインし直す間隔 | 1か月 | 決定 |
| バックアップ | D1の復元機能と、R2への週1回のコピー | 決定 |
| Cloudflareの設定の管理 | D1、R2、AccessはTerraform。Workerの公開とテーブルの形はWrangler | 決定 |
| Workerの入れ物 | Terraformで作り、コードの公開はWranglerに任せる | 決定 |
| Terraformの状態ファイル | 非公開のR2バケットに置き、利用者のMacから適用する | 決定 |
| iPhoneの実機での確認（#112） | 公開の直後に、テスト用アカウントで行う | 決定 |

Cloudflareのアカウントとテスト用のGoogleアカウントは、どちらもすでにあります。

## 全体の構成

### 使うサービスとつながり

![スマホからAccessを通ってWorkerとD1に届き、D1の内容を週1回R2に残す構成図。D1、R2、Access、Workerの入れ物はTerraformで作り、Workerの公開とテーブルの形はWranglerで管理する](images/cloudflare-architecture.svg)

図のAccess、D1、R2のアイコンは、[Cloudflare Docsのリポジトリ](https://github.com/cloudflare/cloudflare-docs)のもの（© Cloudflare, Inc.、[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）を、色と大きさを変えて使っています。Cloudflareの雲のロゴとWorkersのロゴは、[書面の許可なしには使えない](https://www.cloudflare.com/trademark/)ので、文字で表しています。Google、GitHub、Terraformも文字で表しています。

### 開いてから記録が返るまで

```mermaid
sequenceDiagram
    actor user as スマホ
    participant access as Cloudflare Access
    participant google as Google
    participant worker as Worker「lifelog」
    participant db as D1

    user->>access: アプリを開く
    alt ログインしていない（1か月ごと）
        access->>google: 本人確認を頼む
        google-->>access: メールアドレス
        Note over access: 許可した3アカウントでなければ、ここで断る
    end
    access->>worker: 画面を読む
    worker-->>user: Reactの画面
    user->>access: /api を呼ぶ
    access->>worker: 署名を付けて渡す
    Note over worker: 署名、発行元、期限、AUDを確かめる
    worker->>db: 自分が見られる記録を読む
    db-->>worker: 記録
    worker-->>user: 記録
```

### mainへのマージから公開まで

```mermaid
flowchart TB
    subgraph github["GitHub Actions"]
        merge["mainへマージ"] --> test["lint、単体テスト、E2E"]
        test -->|失敗| stop["公開しない"]
        test -->|成功| push["mainの内容を<br/>productionブランチに反映する"]
    end
    subgraph builds["Cloudflare Workers Builds"]
        mark["D1の今の位置を記録"] --> migrate["D1のマイグレーション"]
        migrate --> deploy["Workerを公開"]
        deploy --> check["ログインなしで断られるか確認"]
    end
    push --> mark
```

## Cloudflareの設定の管理

設定は、TerraformとWranglerに分けてコードで管理します。同じものを両方で管理しません。

### 分担

| 対象 | 管理するもの | 置き場所 |
| --- | --- | --- |
| D1「lifelog」の作成 | Terraform | `infra` |
| R2「lifelog-backup」の作成と、90日で消す決まり | Terraform | `infra` |
| Worker「lifelog」と「lifelog-backup」の入れ物（名前とID） | Terraform | `infra` |
| Googleでのログイン、許可する人、守るWorker、セッションの長さ | Terraform | `infra` |
| Workerのコードの公開、`workers.dev` のURL、ログの設定、D1とR2へのつなぎ、週1回の予定 | Wrangler | `wrangler.jsonc` |
| D1のテーブルの形 | Wrangler | `apps/api/migrations` |
| 登録、トークンの作成、Workers Buildsの接続、Workerのシークレット | 手作業 | 手順を `docs/deploy.md` に書く |

D1、R2、Worker、Accessのアプリには `prevent_destroy` を付けます。[D1は、作り直すとデータがすべて消えます](https://github.com/cloudflare/terraform-provider-cloudflare/blob/main/docs/resources/d1_database.md)。Accessのアプリを消すと、画面が誰でも開けるようになります。

Terraformで管理する設定は、管理画面では変えません。変えると、次の適用で元に戻ります。

### Workerの分担

| 案 | 長所 | 短所 |
| --- | --- | --- |
| 入れ物はTerraform、公開はWrangler（採用） | コードを公開する前からAccessで守れる。適用が1回で済む。[Cloudflareの資料にもある分け方](https://developers.cloudflare.com/workers/platform/infrastructure-as-code/) | 両方が書ける設定があるので、持ち主を決めておく必要がある |
| どちらもWrangler | 設定の重なりがない | Workerができるまで、Accessを設定できない。公開の前と後に、2回適用することになる |
| どちらもTerraform | 1つの道具で済む | コードを変えるたびに、Terraformの適用が要る。自動で公開するには、強いトークンと状態ファイルを公開の仕組みに渡すことになる |

2026-12-30に、使っているWrangler 4.177.0のコードを読んで、設定が重なる所を確かめました。

- `wrangler deploy` は、`workers.dev` のURLの有無、ログの設定（`observability`、`logpush`）、`tail_consumers`、`tags` を毎回書き込みます。`observability` は、`wrangler.jsonc` になければ「切る」と書き込みます。
- そのため、この5つは `wrangler.jsonc` を正しい値とします。Terraformでは値を書かず、`ignore_changes` で差分の対象から外します。
- コードのないWorkerは、Wranglerでは「まだないWorker」と同じ扱いになり、最初の公開として進みます。同じ名前の入れ物に公開され、IDが変わらないことは、公開した環境で確かめます。

### 手作業で残すもの

Terraformで作れるものは、すべてTerraformに移しました。次のものは手作業で行います。

| 残すもの | 理由 |
| --- | --- |
| Zero TrustとR2の登録 | 契約の手続きなので、画面で行う |
| `workers.dev` のサブドメイン | Cloudflareのプロバイダーに、作るためのリソースがない |
| 状態ファイル用のR2のバケットとキー | Terraformを動かす前に要る |
| Terraform用のトークン | Terraformが自分で使うもの |
| 公開用と書き出し用のトークン | Terraformでも作れるが、どんな権限のトークンでも作れる強い権限が要る。作った値も状態ファイルに残る |
| Workers BuildsとGitHubの接続 | プロバイダーに作るためのリソースがない。GitHubでの許可も画面で行う |
| GoogleのOAuthクライアント | 1回だけの作業のために、Google Cloud用の認証とプロバイダーを増やさない |
| Workerのシークレット | Workerの入れ物のリソースでは登録できない。Terraformの出力を、コマンドで渡す |

### 状態ファイルの保存先

Terraformは、作ったものの一覧を状態ファイルに記録します。ここには、許可するメールアドレスとGoogleのシークレットが、読める形で入ります。

| 案 | 長所 | 短所 |
| --- | --- | --- |
| 非公開のR2バケット（採用） | 新しいサービスの登録が要らない。[保存のときに暗号化され、同時の適用も防げる](https://developers.cloudflare.com/terraform/advanced-topics/remote-backend/)。無料枠に収まる | 前の版が残らない。バケットは手で作る |
| HCP Terraform | [500リソースまで無料](https://developer.hashicorp.com/terraform/cloud-docs/overview)。前の版が残る | アカウントとトークンが1つ増え、メールアドレスとシークレットを別の会社にも預けることになる |
| Macの中のファイル | 準備が要らない | Macが壊れると失う。暗号化や同時の適用への備えを自分で用意する |
| Gitのリポジトリ | - | 公開リポジトリなので使えない |

バケット「lifelog-tfstate」は、公開の設定をせず、Terraform用のトークンで読み書きします。状態ファイルを失っても、CloudflareにあるD1やAccessは消えません。どのリソースも[取り込み（import）](https://developer.hashicorp.com/terraform/language/import)ができるので、状態を作り直せます。

### 適用する場所

| 案 | 長所 | 短所 |
| --- | --- | --- |
| 利用者のMac（採用） | 強いトークンとメールアドレスをGitHubに置かない。適用の前に、差分を自分の目で見られる | マージした後に、手で適用する |
| GitHub Actions | マージで自動的に適用できる | Accessを変えられるトークンをGitHubに置く。公開リポジトリなので、差分のログを誰でも読める |

Terraformの `sensitive` だけでは、ログから値を隠しきれません。2026-12-30に仮の値で試したところ、入力した値は `(sensitive value)` と出ましたが、適用の後に読み直した値は、次の `plan` にそのまま出ました。保存した `plan` のファイルにも、値が読める形で入っていました。

そこで、次のようにします。

- `plan` と `apply` はMacだけで行います。表示された内容は、PR、issue、チャットに貼りません。
- `plan` をファイルに保存しません。
- CIでは、書式、構文、仮の値を使ったテストだけを行います。トークンも状態ファイルも使いません。
- 変えるときは、PRをマージしてから、Macで `main` を適用します。

### 値の置き場所

MacのKeychainに入れるのは、Terraform用のAPIトークンだけです。アカウントIDはCloudflareから読み取り、状態ファイルを置くR2のキーは[トークンから求めます](https://developers.cloudflare.com/r2/api/tokens/#get-s3-api-credentials-from-an-api-token)。`scripts/terraform.sh` が読み出し、環境変数でTerraformに渡します。作業フォルダにはファイルを作らないので、誤ってコミットすることがありません。

許可するメールアドレスと、GoogleのクライアントIDとシークレットは、Terraformに渡しません。Terraformは仮の値で箱だけを作り、利用者がCloudflareの管理画面で値を入れます。Terraformはこの2か所の変更を無視するので、適用しても仮の値には戻りません。その代わり、手で変えたことは差分に出ません。

## ログイン

### 許可するアカウント

許可する3つのメールアドレスはAccessのポリシーに置きます。ポリシーはTerraformで作り、アドレスは利用者が管理画面で入れます。入れるまでは、だれもログインできません。リポジトリ、issue、PR、GitHubの設定には書きません。

| 案 | 長所 | 短所 |
| --- | --- | --- |
| Accessのポリシー（採用） | アプリが動く前に止まる。自前の確認処理が要らない | Cloudflareの管理画面に入れる人と、Terraformの状態ファイルを読める人には見える |
| Workersのシークレット、Secrets Store | 保存した値を後から表示できない | Accessとは別に、許可を確かめる処理を自分で書く。Accessの一覧も必要なので、2か所を直すことになる |

APIはAccessの署名で確かめたメールアドレスを利用者の識別に使います。許可の一覧はAPIには持ちません。

### Accessの設定

次の値を `infra` に書きます。

| 設定 | 値 | 理由 |
| --- | --- | --- |
| 守る範囲 | Worker「lifelog」のすべての通信（`type = "worker"`） | [本番の `workers.dev`、プレビュー、後から足すドメインのすべてを守れる](https://developers.cloudflare.com/workers/configuration/cloudflare-access/) |
| ポリシー | Allow。Includeの「Emails」に3つのアドレス | 個人のアドレスを1つずつ許可する |
| ログイン方法 | Googleだけ | 標準で入っているCloudflareアカウントでのログインを使わない |
| Apply instant authentication | 切る | ログアウトした直後に、自動でログインし直さないようにする |
| セッションの長さ | アプリとグローバルの両方を30日（`720h`） | [1か月が最長](https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/session-management/)。なくしたスマホは管理画面から切れる |
| CookieのHttpOnly | 入れる | 画面のスクリプトからCookieを読めないようにする |
| CookieのSameSite | Lax | ほかのサイトからの書き込みにCookieを付けない |

Zero Trustの組織は、登録したときに作られます。Terraformでは、それを取り込んでからセッションの長さだけを変えます。

### Googleの準備

Google CloudでOAuthクライアントを1つ作り、クライアントIDとシークレットを、Terraformが作ったAccessのログイン方法に管理画面で入れます。Google Workspaceの契約は要りません。手順は[Cloudflareの資料](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/google/)のとおりです。

同意画面の公開状態は「テスト」のままで構いません。Googleは、名前、メールアドレス、プロフィールだけを使うアプリを、[テストユーザーの登録と7日間の期限の対象から外しています](https://support.google.com/cloud/answer/15549945)。

### APIでの検証

Accessを通っていないリクエストに備えて、APIでも `Cf-Access-Jwt-Assertion` ヘッダーの署名を確かめます。検証には `@hono/cloudflare-access` 0.4.2を使います。

2026-12-30に、Hono 5.0.6と組み合わせて動かした結果は次のとおりです。

| 渡したもの | 結果 |
| --- | --- |
| 正しい署名 | 通る |
| 署名なし、別の鍵の署名、期限切れ | 401 |
| 発行元が違う、AUDが違う、AUDがない | 401 |
| **設定のAUDが空文字** | **どのAUDでも通る**（警告が出るだけ） |

最後の行があるので、設定の確認はLifeLogの側で行います。

- チーム名かAUDがないか空のときは、`/api` のすべてのリクエストを401で断ります。`/api/health` も同じです。
- ミドルウェアが返す英語の応答は使わず、ほかのAPIと同じ `unauthenticated` のエラーにそろえます。
- 署名が正しくても、メールアドレスがなければ401にします。
- 鍵の取得に失敗したときは500を返します。通すことはありません。
- 検証の処理はWorkerの起動ごとに1つだけ作ります。リクエストごとに作ると、毎回鍵を取りに行くためです。

`ctx.access` は使いません。12月29日の調査のとおり、[静的アセットのあるWorkerには `ctx.access` が渡らない](https://developers.cloudflare.com/workers/configuration/cloudflare-access/#ctxaccess-limitations)と、今の公式資料にも書かれています。Accessによる保護そのものは、静的アセットにも働きます。

チーム名とAUDは、Workerのシークレット `ACCESS_TEAM_NAME` と `ACCESS_AUD` に置きます。知られても入れるようになる値ではありませんが、公開リポジトリに環境の情報を増やさないためです。

### ローカル用のログイン

本番で使えないように、3つの条件を重ねます。

1. `LOCAL_LOGIN` は `wrangler.jsonc` に書かず、`pnpm dev` と `pnpm preview` の引数だけで渡します（今のまま）。
2. `LOCAL_LOGIN` があっても、`localhost` か `127.0.0.1` で開いたとき以外は使えません（今のまま）。公開したWorkerにはこの名前では届きません。そのときはAccessの検証に進みます。
3. `wrangler.jsonc` に `LOCAL_LOGIN` があれば、公開を止めます。管理画面で変数を足しても、次の公開で消えます（`keep_vars` を使わないため）。

### 画面の動き

Accessの期限が切れると、APIのリクエストは標準ではログイン画面へ転送されます。画面は次のように扱います。

- すべてのAPIのリクエストに `X-Requested-With: XMLHttpRequest` を付けます。[Accessは、このヘッダーがあれば401を返します](https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/session-management/#ajax)。
- 転送は追いません。LifeLogのAPIは転送を返さないので、転送が返ったらログイン切れとみなします。
- アプリを開いたときに切れていれば、画面のHTMLを読む前にAccessのログイン画面が出ます。

| 場面 | 画面の動き |
| --- | --- |
| 入力の途中で切れた | 今と同じ画面を重ね、「新しいタブでログイン」を出す。ログインが済んで元の画面に戻ると、入力が残ったまま続けられる |
| 新しいタブでログインできない | 「続きから使う」と「入力を捨ててログインし直す」も出す |
| 別のアカウントでログインした | 今と同じように、前の人の入力と記録を捨てる |
| 開いたまま、記録を読む前に切れた | 「ログイン」のボタンを出し、ページを読み込み直す |
| ログアウトした | `/cdn-cgi/access/logout` に移り、Accessのログインを終わらせてから、ログイン画面に戻る |

ローカルかどうかは、今と同じく `/api/local-login/users` の応答で見分けます。401か404ならAccessのログインとみなします。

### ホーム画面に追加したとき

- Service Workerは入れません。画面のHTMLを端末に保存しないので、期限が切れると、開いたときに必ずAccessのログインに進みます。
- manifestはCookieを付けて読む指定が入っています（#63）。
- iPhoneのホーム画面から開いたアプリで、Googleのログインから戻れるかと、「新しいタブ」がどう開くかは、公式資料では決まりません。実機で確かめます。戻れなければ、ブラウザの枠付きで開く設定（`display: browser`）に変える案を、利用者に相談します。

## 自動の公開

### 方法

CloudflareのAPIには、GitHub Actionsから短い期限の認証（OIDC、WIF）で入る方法が、公式資料に見つかりません。[公式の手順](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/)は、APIトークンをGitHubのシークレットに置く方法だけです。そこで、公開の部分をCloudflareの中で動かします。

| 案 | 長所 | 短所 |
| --- | --- | --- |
| テストはGitHub Actions、公開はWorkers Builds（採用） | GitHubにトークンを置かない。公開のログもGitHubに出ない | Cloudflareに、このリポジトリに書き込めるGitHub Appを入れる。アカウントIDがGitHubのチェックに出る |
| すべてGitHub Actions | テストと公開を1か所で見られる。GitHub Appが要らない | 公開用のトークンをGitHubのシークレットに置く |

Workers Buildsには、GitHubのCIの結果を待つ設定が見つかりませんでした。そのため、公開専用の `production` ブランチを使います。CIがすべて成功したときだけ、CIが `main` の内容をこのブランチに反映します。Workers Buildsは `production` だけを見ます。

採用した案では、次の2点を受け入れることになります。

- **GitHub Appの権限:** 「Cloudflare Workers and Pages」は、コード、PR、チェック、デプロイ、リポジトリの設定への書き込みを求めます（2026-12-30にGitHubのAPIで確認）。見せるリポジトリを、このリポジトリだけにします。
- **アカウントIDの公開:** GitHubのチェックに、管理画面へのリンクが付きます。このリンクにCloudflareのアカウントIDが入り、公開リポジトリなので誰でも見られます。IDだけではログインも操作もできません。

### 流れ

GitHub Actionsで行うこと:

1. lint、単体テスト、E2Eを動かす。同じ内容で成功したCIがあれば省略する。
2. すべて成功したら、`main` のそのコミットまでを `production` に反映する。新しい内容を足すだけで、戻さない。古いCIが後から終わっても、前のバージョンは公開されない。

ブランチに反映するときは、実行のたびにGitHubが作る `GITHUB_TOKEN` を使います。保存しておくシークレットは要りません。`GITHUB_TOKEN` でのpushは[GitHub Actionsのほかの実行を始めません](https://docs.github.com/en/actions/concepts/security/github_token)が、GitHub Appへの通知が止まるとは書かれていません。Workers Buildsが動くことは、最初の公開で確かめます。動かなければ、Workers Buildsが `main` を直接見る形にし、CIが成功しないとマージできないように `main` を保護します。

Workers Buildsで行うこと:

1. 画面をビルドする。
2. D1の今の位置（ブックマーク）を、ログに書く。
3. マイグレーションを当てる。
4. Workerを公開する。
5. ログインしていない状態で `/` と `/api/me` を呼び、断られることを確かめる。

2から5は、公開コマンド1つにまとめます。途中で失敗したら、その先には進みません。無料プランで同時に動くビルドは1つなので、公開が重なることもありません。

ほかのブランチやPRではビルドしないように、プレビューのビルドを切ります。フォークからのPRのコードが、トークンのある場所で動くことはありません。

### 失敗したとき

| 失敗した所 | 本番の状態 | 戻し方 |
| --- | --- | --- |
| テスト | 前のバージョンのまま | 直してマージする |
| マイグレーション | [失敗したファイルは取り消され、その前までは残る](https://developers.cloudflare.com/workers/wrangler/commands/d1/#d1-migrations-apply)。Workerは前のバージョンのまま | 直してマージする |
| Workerの公開 | テーブルは新しく、Workerは前のバージョン | 管理画面で、ビルドをやり直す |
| 公開した後に不具合が見つかった | 新しいバージョン | 管理画面のRollbackで前のバージョンに戻し、続けて取り消しのPRをマージする |
| データがおかしくなった | - | D1を、公開の前に記録したブックマークの時点に戻す。それより後の記録は消えるので、利用者が決める |

テーブルだけが新しい状態でも前のバージョンが動くように、マイグレーションには次の決まりを設け、`docs/coding-rules.md` に書きます。

- 1つのPRでは、前のバージョンが動き続ける変更だけをする（表や、空でもよい列を足すなど）。
- 列や表を消す、名前を変える、条件を厳しくする変更は、それを使わないバージョンを公開した後に、別のPRで行う。

本番のD1は空の状態から始まります。予定の表を作り直す `0004` も、空の表に対して動くので、記録が消える心配はありません。家計簿の「払った人」をなくす変更も、最初の公開より前に `main` に入れれば同じです。公開の後に入れると、上の決まりに従って2回に分ける必要があります。

### トークンと設定の置き場所

| 名前 | 置き場所 | 内容 |
| --- | --- | --- |
| 公開用のAPIトークン | Workers Buildsの設定 | 権限は「Workers Scripts: Edit」「D1: Edit」「Account Settings: Read」「User Details: Read」「Memberships: Read」だけ |
| `APP_URL` | Workers Buildsのビルド用の変数（シークレット） | 公開の後の確認に使う。末尾に `/` を付けない |
| `ACCESS_TEAM_NAME`、`ACCESS_AUD` | Worker「lifelog」のシークレット | 公開し直しても残る |
| D1の `database_id` | `wrangler.jsonc` | これだけでは読み書きできない値なので、リポジトリに書く |

公開用のトークンは、Workers Buildsが自動で作ったものの権限を直して使います。自分で作ったトークンは、Workers Buildsの一覧に出ませんでした。自動で作られたままだと、[D1の権限がなく、R2への書き込みの権限があります](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/#api-token)。R2の権限があると、Terraformの状態ファイルとバックアップを読めてしまいます。

次の値は、Macか、使うWorkerにだけ置きます。

| 名前 | 置き場所 | 内容 |
| --- | --- | --- |
| Terraform用のAPIトークン | MacのKeychain | 権限は「D1: Edit」「Workers R2 Storage: Edit」「Access: Apps and Policies: Edit」「Access: Organizations, Identity Providers, and Groups: Edit」「Workers Scripts: Edit」。期限は90日。切れたら、次に使うときに作り直す |
| 書き出し用のトークン | Worker「lifelog-backup」のシークレット | 権限はD1だけ |
| 許可するメールアドレス、GoogleのクライアントIDとシークレット | CloudflareのAccess | 管理画面で入れる |

Terraform用のトークンはログインの許可を変えられるので、公開用のトークンと分けます。

公開用のトークンにはAccessの権限を付けないので、漏れてもログインの許可は変えられません。

GitHubには、CloudflareやGoogleのトークンとシークレットを1つも置きません。公開のログはCloudflareの管理画面だけに残ります。

## 公開するWorkerの設定

- `workers_dev` を `true`、`preview_urls` を `false` にします。バージョンごとのURLは使わないので、作りません。
- 画面に、CSPなどのヘッダーを付けます。値は計画に書きます。
- ログは、エラーだけを残します。リクエストごとのログは切ります。リクエストのヘッダーに、メールアドレスが入るためです。

### 招待リンク

招待の文字列は、ページのURLに入ります。残る場所を確かめました。

- Workerのログには残りません。招待のページは静的アセットとして返り、Workerが動きません。APIには本文で渡します。
- [リクエストごとのAccessのログは、Enterpriseだけの機能です](https://developers.cloudflare.com/cloudflare-one/insights/logs/dashboard-logs/access-authentication-logs/#per-request-logs)。
- ログインの記録は、[無料プランでは24時間で消えます](https://developers.cloudflare.com/cloudflare-one/insights/logs/)。見られるのは、Cloudflareのアカウントに入れる人だけです。

リンクは1回だけ使えて、7日で切れます。許可した3アカウントでなければ、リンクがあっても開けません。追加の対策はしません。

## バックアップ

1. **D1のTime Travel:** 設定なしで常に動きます。[無料プランでは、過去7日間の好きな時点に戻せます](https://developers.cloudflare.com/d1/reference/time-travel/)。
2. **週1回のコピー:** 毎週日曜の午前4時（日本時間）に、D1の中身をSQLで書き出し、R2に保存します。90日たったものは自動で消します。

コピーには、Cloudflareの[Workflowsの例](https://developers.cloudflare.com/workflows/examples/backup-d1/)と同じ方法を使います。D1を書き出すトークンをアプリに渡さないように、別のWorker「lifelog-backup」にし、URLは付けません。

例ではWorkflowsの `schedules` で動かしていますが、Wrangler 4.177.0には、これが有料プランだけの機能だというエラーが入っています。無料プランでも[5つまで使えるCron Triggers](https://developers.cloudflare.com/workers/platform/limits/)でWorkerを起こし、そこからWorkflowsを始めます。書き出している間は、アプリの読み書きが少し待たされます。

GitHub Actionsの定期実行は使いません。書き出し用のトークンをGitHubに置くことになるうえ、公開リポジトリでは、[60日間動きがないと自動で止まる](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)ためです。

コピーは同じCloudflareのアカウントの中にあるので、アカウントそのものを失ったときには使えません。コピーに失敗しても通知は来ないので、確かめ方を手順書に書きます。

## 費用

すべて無料プランで始めます。

| 対象 | 無料の範囲 | LifeLogでの見込み |
| --- | --- | --- |
| Access | 50人まで | 3人 |
| Workers | 1日10万リクエスト。画面のファイルは数えない | 二人なら十分に収まる |
| WorkersのCPU | 1リクエスト10ミリ秒 | 署名の検証が加わるので、公開した環境で測る |
| D1 | 1日に読み取り500万行、書き込み10万行。1つのDBは500MBまで | 十分に収まる |
| R2 | 10GBまで | 十分に収まる |
| Workers Builds | [月3,000分、同時に1つ、1回20分まで](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/) | 1回5分かかっても、月600回まで公開できる |

- 無料プランでも、[Zero Trustの登録には支払い方法の入力が必要です](https://developers.cloudflare.com/cloudflare-one/setup/)。R2にも登録の手続きがあります。
- CPUの上限を超えると、そのリクエストはエラーになります。続くようなら、月5ドルのWorkers Paidに変えるかを利用者に相談します。

## 利用者が行うこと

パスワード、トークン、シークレットの入力は、利用者が行います。クリックする場所まで書いた手順書を `docs/deploy.md` に作ります。

**最初に1回だけ、手作業で行うもの**

1. 今あるCloudflareのアカウントで、2段階認証が有効かを確かめる。
2. `workers.dev` のサブドメインを決める。URLに入るので、氏名やメールアドレスとわかる名前は避ける。
3. Zero Trustの無料プランに登録し、チーム名を決める。支払い方法の入力が要る。
4. R2に登録し、状態ファイル用のバケット「lifelog-tfstate」を作る。
5. Terraform用のトークンを作る。
6. Terraform用のトークンを、MacのKeychainに入れる。

**手順どおりにコマンドを動かすもの**

7. Terraformを1回適用する。D1、R2のバケット、Workerの入れ物、Googleでのログインと許可の箱がまとめてできる。`database_id` を伝える。
8. Google CloudでOAuthクライアントを作り、その値と3つのメールアドレスを、Cloudflareの管理画面で入れる。
9. 2つのWorkerに仮のプログラムを入れてから、管理画面で、Worker「lifelog」とこのリポジトリをつなぐ。見せるリポジトリはこの1つだけにし、`production` ブランチとアプリのURLを設定して、自動で作られた公開用のトークンの権限を直す。
10. `database_id` を入れるPRをマージする。これが最初の公開になる。
11. チーム名とAUDを、Workerのシークレットに登録する。

**確かめるもの**

12. 3つのアカウントと、許可していないアカウントで試す。
13. iPhoneで確かめる（#112）。
14. 書き出し用のトークンを作って登録し、Worker「lifelog-backup」もリポジトリとつないで、バックアップを確かめる。

Accessの設定が先に済むので、最初の公開のときから、許可した3つのアカウントでなければ画面も開けません。11が済むまでは、許可したアカウントで開いても、APIはすべて断ります。

## 受け入れ条件

- [ ] 許可した3つのアカウントで開ける
- [ ] 許可していないGoogleアカウントでは開けない
- [ ] Accessを通らずにAPIを呼んでも、データを読み書きできない
- [ ] 署名、発行元、有効期限、AUDのどれかが正しくないと、APIが断る
- [ ] チーム名かAUDの設定がないと、APIがすべてのリクエストを断る
- [ ] 本番で仮ログインを使えない
- [ ] 入力の途中でAccessの期限が切れても、ログインし直せば入力が残っている
- [ ] ログアウトすると、Accessのログインも終わる
- [ ] 二人のスマホで、片方の変更がもう片方に表示される
- [ ] テストが失敗した変更は公開されない
- [ ] GitHubに、Cloudflareのトークンやシークレットが1つもない
- [ ] GitHubのログとチェックに、URL、メールアドレス、トークンが出ない
- [ ] 書き出したコピーから、別のD1に復元できる
- [ ] 適用の後に `plan` をもう一度動かすと、差分がない
- [ ] リポジトリ、PR、CIのログに、状態ファイルの中身、メールアドレス、シークレットがない

## 公開した環境で確かめること

- 期限が切れたAPIのリクエストに、Accessが401を返すこと
- 静的アセットのあるWorkerに、`Cf-Access-Jwt-Assertion` が届くこと
- iPhoneのホーム画面から開いたアプリで、ログインとログインのやり直しができること
- 許可した人のリクエストで、CPUの時間が10ミリ秒に収まること
- CIが `main` の内容を `production` ブランチに反映すると、Workers Buildsが動くこと
- Workers BuildsのCorepackで、pnpm 12が起動すること（0.34.0では起動せず、2026-12-30の最新版では起動した。動かないときの設定は `docs/deploy.md` に書く）
- 公開用のトークンの権限と、Terraform用のトークンの5つの権限で足りること
- コードを公開する前のWorkerにAccessを設定でき、最初の公開の直後から働くこと
- 公開の後にTerraformの `plan` を動かしても、差分が出ないこと
- Zero Trustの組織を取り込んで適用しても、セッションの長さのほかは変わらないこと
- それまでに作ったすべてのマイグレーションが、本番のD1ですべて成功すること
