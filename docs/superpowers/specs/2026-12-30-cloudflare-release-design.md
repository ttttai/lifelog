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
| ログイン | Cloudflare AccessとGoogle認証。3アカウントだけを許可する | 決定 |
| 許可するアカウントの置き場所 | Accessのポリシー | 提案。計画の確認のときに確定する |
| ログインし直す間隔 | 1か月 | 決定 |
| バックアップ | D1の復元機能と、R2への週1回のコピー | 決定 |
| Cloudflareの設定の管理 | Wranglerと手順書。Terraformは使わない | 提案。計画の確認のときに確定する |
| iPhoneの実機での確認（#112） | 公開の直後に、テスト用アカウントで行う | 決定 |

Cloudflareのアカウントとテスト用のGoogleアカウントは、どちらもすでにあります。

## 全体の構成

### 使うサービスとつながり

```mermaid
flowchart TB
    phone["二人のスマホ<br/>ブラウザ、ホーム画面のアプリ"]
    google["Google<br/>本人確認"]

    subgraph cf["Cloudflare（無料プラン）"]
        access["Access<br/>許可した3アカウントだけ通す"]
        subgraph app["Worker「lifelog」（workers.devのURL）"]
            assets["静的アセット<br/>Reactの画面"]
            api["Hono<br/>/api の処理"]
        end
        db[("D1「lifelog」<br/>予定、Todo、家計簿")]
        backup["Worker「lifelog-backup」<br/>Workflows、週1回、URLなし"]
        r2[("R2<br/>コピーを90日保存")]
    end

    subgraph gh["GitHub"]
        actions["GitHub Actions<br/>テストと公開"]
    end

    phone -->|HTTPS| access
    access <-->|ログイン| google
    access -->|画面| assets
    access -->|"API（署名付き）"| api
    api -->|読み書き| db
    backup -->|書き出し| db
    backup -->|保存| r2
    actions -->|"1. マイグレーション"| db
    actions -->|"2. 公開"| app
```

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
    merge["mainへマージ"] --> test["lint、単体テスト、E2E"]
    test -->|成功| mark["D1の今の位置を記録"]
    test -->|失敗| stop["公開しない"]
    mark --> migrate["D1のマイグレーション"]
    migrate --> deploy["Workerを公開"]
    deploy --> check["ログインなしで断られるか確認"]
```

## Cloudflareの設定の管理

TerraformのようなIaC（設定をコードで管理する方法）は、最初の公開では使いません。これは提案で、計画の確認のときに確定します。

| 対象 | 管理の方法 |
| --- | --- |
| Workerの設定、D1とR2とのつながり、週1回の予定 | `wrangler.jsonc`（リポジトリ） |
| テーブルの形 | Drizzleのマイグレーション（リポジトリ） |
| 公開の手順 | GitHub Actionsのワークフロー（リポジトリ） |
| D1とR2の作成、Access、Googleのログインの設定、トークン | 管理画面。手順と設定値は `docs/deploy.md` に書く。メールアドレスなどの値は書かない |

| 案 | 長所 | 短所 |
| --- | --- | --- |
| Wranglerと手順書（採用） | 仕組みを増やさずに済む。よく変わるものは、すべてリポジトリで管理できる | Accessの設定の変更がGitに残らない。作り直すときは手作業になる |
| D1、R2、AccessだけをTerraformにする | 設定の差分をレビューでき、同じ環境を作り直せる | 状態ファイルに、許可するメールアドレスとGoogleのシークレットが入るので、非公開の保存先が要る。Accessを変えられる強いトークンも要る |
| WorkerもTerraformにする | すべてを1か所で管理できる | [ビルドはWranglerなどで別に行い、設定をTerraformにも写す必要がある](https://developers.cloudflare.com/workers/platform/infrastructure-as-code/) |

環境が1つで、管理画面で作るものは数個だけです。一度作ればほとんど変わらないので、Terraformの準備と保守の手間に見合いません。検証用の環境を足すときや、Accessの設定をよく変えるようになったときに、2つ目の案を検討します。[Terraformのプロバイダーは、Worker単位のAccessに対応しています](https://github.com/cloudflare/terraform-provider-cloudflare/blob/main/docs/resources/zero_trust_access_application.md)。今ある設定は、後から取り込めます。

## ログイン

### 許可するアカウント

許可する3つのメールアドレスはAccessのポリシーに置きます。リポジトリ、issue、PR、GitHubの設定には書きません。

| 案 | 長所 | 短所 |
| --- | --- | --- |
| Accessのポリシー（採用） | アプリが動く前に止まる。画面の操作だけで変えられる。自前の確認処理が要らない | Cloudflareの管理画面に入れる人には見える |
| Workersのシークレット、Secrets Store | 保存した値を後から表示できない | Accessとは別に、許可を確かめる処理を自分で書く。Accessの一覧も必要なので、2か所を直すことになる |

APIはAccessの署名で確かめたメールアドレスを利用者の識別に使います。許可の一覧はAPIには持ちません。

### Accessの設定

| 設定 | 値 | 理由 |
| --- | --- | --- |
| 守る範囲 | Worker「lifelog」の「All traffic」 | [本番の `workers.dev`、プレビュー、後から足すドメインのすべてを守れる](https://developers.cloudflare.com/workers/configuration/cloudflare-access/) |
| ポリシー | Allow。Includeの「Emails」に3つのアドレス | 個人のアドレスを1つずつ許可する |
| ログイン方法 | Googleだけ | 標準で入っているCloudflareアカウントでのログインを使わない |
| Apply instant authentication | 切る | ログアウトした直後に、自動でログインし直さないようにする |
| セッションの長さ | アプリとグローバルの両方を1か月 | [1か月が最長](https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/session-management/)。なくしたスマホは管理画面から切れる |
| CookieのHttpOnly | 入れる | 画面のスクリプトからCookieを読めないようにする |
| CookieのSameSite | Lax | ほかのサイトからの書き込みにCookieを付けない |

Workerの画面からAccessを有効にするとき、選べるのは「Cloudflareアカウントのメンバー」か「メールのドメイン」だけです。いったん前者で有効にし、続けてZero Trustの画面で3つのアドレスに置き換えます。

### Googleの準備

Google CloudでOAuthクライアントを1つ作り、クライアントIDとシークレットをAccessに登録します。Google Workspaceの契約は要りません。手順は[Cloudflareの資料](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/google/)のとおりです。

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

| 案 | 長所 | 短所 |
| --- | --- | --- |
| GitHub Actions（採用） | 今のCIのテストがすべて通った後に公開できる。マイグレーションとの順番も決められる。公開リポジトリなので無料 | Cloudflareのトークンを、GitHubに置く必要がある |
| Workers Builds | GitHubにトークンを置かなくてよい | 今のCIとは別に動くので、テストの結果を待たせるには、テストを2か所で動かすか、呼び出しの仕組みを足す必要がある |

### 流れ

`main` へのpushで動くCIに `deploy` ジョブを足します。公開するのは、lint、単体テスト、E2Eがすべて成功したときか、同じ内容で成功したCIがあって省略されたときだけです。

1. そのコミットが今の `main` の先頭かを確かめる。違えば公開しない。古いCIが後から終わっても、前のバージョンに戻さないためです。
2. 画面をビルドする。
3. D1の今の位置（ブックマーク）を、ジョブの結果に書く。
4. マイグレーションを当てる。
5. Workerを公開する。
6. ログインしていない状態で `/api/me` を呼び、断られることを確かめる。

公開は1つずつ行い、途中では取り消しません。

### 失敗したとき

| 失敗した所 | 本番の状態 | 戻し方 |
| --- | --- | --- |
| テスト | 前のバージョンのまま | 直してマージする |
| マイグレーション | [失敗したファイルは取り消され、その前までは残る](https://developers.cloudflare.com/workers/wrangler/commands/d1/#d1-migrations-apply)。Workerは前のバージョンのまま | 直してマージする |
| Workerの公開 | テーブルは新しく、Workerは前のバージョン | ジョブをやり直す |
| 公開した後に不具合が見つかった | 新しいバージョン | 管理画面のRollbackで前のバージョンに戻し、続けて取り消しのPRをマージする |
| データがおかしくなった | - | D1を、手順3のブックマークの時点に戻す。それより後の記録は消えるので、利用者が決める |

テーブルだけが新しい状態でも前のバージョンが動くように、マイグレーションには次の決まりを設け、`docs/coding-rules.md` に書きます。

- 1つのPRでは、前のバージョンが動き続ける変更だけをする（表や、空でもよい列を足すなど）。
- 列や表を消す、名前を変える、条件を厳しくする変更は、それを使わないバージョンを公開した後に、別のPRで行う。

本番のD1は空の状態から始まります。予定の表を作り直す `0004` も、空の表に対して動くので、記録が消える心配はありません。家計簿の「払った人」をなくす変更も、最初の公開より前に `main` に入れれば同じです。公開の後に入れると、上の決まりに従って2回に分ける必要があります。

### トークンと設定の置き場所

| 名前 | 置き場所 | 内容 |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | GitHubのEnvironment「production」のシークレット | 権限は「Workers Scripts: Edit」と「D1: Edit」だけ。期限は1年 |
| `CLOUDFLARE_ACCOUNT_ID` | 同上 | 公開のログで伏せるため、シークレットにする |
| `APP_URL` | 同上 | 同上。末尾に `/` を付けない |
| `DEPLOY_ENABLED` | GitHubのリポジトリの変数 | `true` のときだけ公開する。準備が済むまでは作らない |
| `ACCESS_TEAM_NAME`、`ACCESS_AUD` | Worker「lifelog」のシークレット | 公開し直しても残る |
| D1の `database_id` | `wrangler.jsonc` | これだけでは読み書きできない値なので、リポジトリに書く |

Environmentは `main` からだけ使えるようにします。PRのCIからはシークレットを読めません。トークンにAccessの権限を付けないので、GitHubから漏れてもログインの許可は変えられません。

リポジトリとCIのログは誰でも読めます。公開のジョブでは、URLとホスト名が伏せられることを確かめます。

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

コピーには、Cloudflareの[Workflowsの例](https://developers.cloudflare.com/workflows/examples/backup-d1/)と同じ方法を使います。D1を書き出すトークンをアプリに渡さないように、別のWorker「lifelog-backup」にし、URLは付けません。書き出している間は、アプリの読み書きが少し待たされます。

GitHub Actionsの定期実行は使いません。公開リポジトリでは、[60日間動きがないと自動で止まる](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)ためです。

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

- 無料プランでも、[Zero Trustの登録には支払い方法の入力が必要です](https://developers.cloudflare.com/cloudflare-one/setup/)。R2にも登録の手続きがあります。
- CPUの上限を超えると、そのリクエストはエラーになります。続くようなら、月5ドルのWorkers Paidに変えるかを利用者に相談します。

## 利用者が行うこと

パスワード、トークン、シークレットの入力は、利用者が行います。クリックする場所まで書いた手順書を `docs/deploy.md` に作ります。

1. 今あるCloudflareのアカウントで、2段階認証が有効かを確かめる。
2. `workers.dev` のサブドメインを決める。URLに入るので、氏名やメールアドレスとわかる名前は避ける。
3. Zero Trustの無料プランに登録し、チーム名を決める。
4. D1のデータベース「lifelog」を作り、`database_id` を伝える。
5. 公開用のトークンを作る。
6. GitHubに、Environment「production」、3つのシークレット、変数 `DEPLOY_ENABLED` を登録する。
7. 最初の公開が終わったら、Google CloudでOAuthクライアントを作り、Accessに登録する。
8. WorkerのAccessを有効にし、3つのメールアドレスを登録する。
9. チーム名とAUDを、Workerのシークレットに登録する。
10. 3つのアカウントと、許可していないアカウントで試す。
11. iPhoneで確かめる（#112）。
12. R2に登録し、バケットと書き出し用のトークンを作る。

7から9が済むまで、画面の外枠は誰でも開けますが、APIはすべて断ります。画面のコードはもともと公開されているので、見えて困るものはありません。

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
- [ ] 公開のログに、URL、アカウントID、メールアドレスが出ない
- [ ] 書き出したコピーから、別のD1に復元できる

## 公開した環境で確かめること

- 期限が切れたAPIのリクエストに、Accessが401を返すこと
- 静的アセットのあるWorkerに、`Cf-Access-Jwt-Assertion` が届くこと
- iPhoneのホーム画面から開いたアプリで、ログインとログインのやり直しができること
- 許可した人のリクエストで、CPUの時間が10ミリ秒に収まること
- 公開用のトークンの2つの権限で足りること
- それまでに作ったすべてのマイグレーションが、本番のD1ですべて成功すること
