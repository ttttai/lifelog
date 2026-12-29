# AGENTS.md

LifeLogで作業するエージェント向けのルールです。アプリの概要と技術構成は [README.md](README.md) を参照してください。

## 進め方

1. **仕様を固める**: 実装の前に grill me（`grilling` スキル）で利用者に質問し、未決定の点をなくす。
2. **記録する**: superpowersでspecとplanを作り、どちらもGitにコミットする。specは `docs/superpowers/specs`、planは `docs/superpowers/plans` に置く。
3. **issueを切る**: 作業はissueを起点に進める。親issueの下にsub-issueを作り、1つのsub-issueを1つのPRにする。
4. **実装する**: superpowersを使い、planに沿って実装し、動作を確認する。
5. **レビューする**: superpowersでレビューする。
6. **PRを作る**: 下の「PRの書き方」に従う。
7. **Codexのレビューに対応する**: 下の「Codexのレビュー」に従う。
8. **マージする**: 利用者が行う。

## issueの書き方

issueは、それだけ読めば何を作るかが決まる詳しさで書く。仕様書にないことは推測で決めず、「未決定の点」に書いて利用者に確認する。

題名は、どの段階の作業かがわかる形にする。

- 親issue: 「番号. 名前」（例: 「2. 利用者とグループ」）
- sub-issue: 「[番号. 親issueの名前] 作業の内容」（例: 「[2. 利用者とグループ] ログイン画面を作る」）

## PRの書き方

本文は次の4セクションで構成する。

- **背景**: なぜ変更が必要か
- **変更内容**: 何を変えたか
- **受け入れ条件**: 何を満たせば完了か
- **確認したこと**: 実際に行った確認とその結果

文章は [yomiyasu](https://github.com/nanaism/yomiyasu) スキルで推敲し、わかりやすい日本語にする。

画面のキャプチャと、画面の遷移を示すGIFまたは動画を本文に添付する。画面に影響しない変更では、その旨を書く。

画像、GIF、動画は `pr-assets` ブランチに置き、本文から参照する。

## PRの積み方

GitHubの[Stacked PRs](https://docs.github.com/en/pull-requests/reference/stacked-pull-requests)を使う。

- sub-issueごとのPRは、1つ下のPR（直前のsub-issueのPR）のブランチをマージ先にし、同じスタックに加える。
- 本文に、前後のPRを書く。
- スタックの中の履歴は一直線にする。下のPRを直したら、上のブランチはマージせずにrebaseし、`--force-with-lease` でpushしてCIを通し直す。
- マージはスタックの下から行う。スタックに入っていないPRは、`main` 以外のブランチにマージしない。

## Codexのレビュー

PRでCodexのレビューを受け、指摘に対応する。Codexとの往復は2回までとする。意見が割れたら利用者が判断する。

## コメントの言語

コードのコメントと、issueやPRに書くコメントは日本語にする。

## 設計

構成とコーディングルールは [docs/coding-rules.md](docs/coding-rules.md) を参照してください。

## Code Review Rules

- レビューの指摘と要約は日本語で書く。
- コードのコメントは日本語で書く。
- `application` と `packages/domain` はHonoやD1に依存させない。
- `presentation` から `infrastructure` を直接呼び出さず、`application` を経由する。
- 業務ルールは `packages/domain` に置き、`presentation` と `infrastructure` には書かない。
