# AGENTS.md

LifeLogで作業するエージェント向けのルールです。アプリの概要と技術構成は [README.md](README.md) を参照してください。

## 進め方

1. **仕様を固める**: 実装の前に grill me（`grilling` スキル）で利用者に質問し、未決定の点をなくす。
2. **記録する**: superpowersでspecとplanを作り、どちらもGitにコミットする。
3. **issueを切る**: 作業はissueを起点に進める。大きいものはsub-issueに分ける。
4. **実装する**: superpowersを使い、planに沿って進める。
5. **PRを作る**: 下の「PRの書き方」に従う。

## PRの書き方

本文は次の4セクションで構成する。

- **背景**: なぜ変更が必要か
- **変更内容**: 何を変えたか
- **受け入れ条件**: 何を満たせば完了か
- **確認したこと**: 実際に行った確認とその結果

文章は [yomiyasu](https://github.com/nanaism/yomiyasu) スキルで推敲し、わかりやすい日本語にする。

画面のキャプチャと、画面の遷移を示すGIFまたは動画を本文に添付する。画面に影響しない変更では、その旨を書く。

## 設計

APIは機能ごとにフォルダを分け、その中を3層にする。

- `presentation`: リクエストを受け取り、入力を検証し、レスポンスを返す
- `application`: 処理の流れを組み立てる。一般にservice層と呼ばれる役割はここが担う
- `infrastructure`: D1への保存など、外部とのやり取りを行う

割り勘の計算などの業務ルールは `packages/domain` に置く。

家計簿の機能名は `account-book` とする。ファイル名は `create-expense.ts` のように、何をするかがわかる名前にする。

## Code Review Rules

- `application` と `packages/domain` はHonoやD1に依存させない。
- `presentation` から `infrastructure` を直接呼び出さず、`application` を経由する。
- 業務ルールは `packages/domain` に置き、`presentation` と `infrastructure` には書かない。
