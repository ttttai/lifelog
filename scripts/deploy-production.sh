#!/bin/bash
# Workers Buildsが、productionブランチを公開するときに動かす。設定はdocs/deploy.md。
# pnpm deploy:productionから呼び、apps/apiをカレントディレクトリにする。
set -euo pipefail

fail() {
  echo "$1" >&2
  exit 1
}

[ "${WORKERS_CI_BRANCH:-}" = production ] || fail "productionブランチのビルドだけで動かせます。"
# URLはログに出さない。
[[ "${APP_URL:-}" =~ ^https://[^/]+$ ]] || fail "ビルド用の変数APP_URLに、アプリのURLを末尾の/なしで入れてください。"

echo "--- 設定を確かめる"
pnpm -w run check:deploy

echo "--- 公開する前のD1の位置を残す。データを戻すときに使う"
wrangler d1 time-travel info lifelog

echo "--- テーブルを変える"
wrangler d1 migrations apply lifelog --remote

echo "--- Workerを公開する"
wrangler deploy

echo "--- ログインしていない人が開けないことを確かめる"
for path in / /api/me; do
  # URLを有効にした直後は、反映されるまで404が返る。1分まで待つ。
  for _ in {1..12}; do
    status="$(curl --silent --output /dev/null --write-out '%{http_code}' --max-time 20 --retry 3 --user-agent lifelog-deploy-check "$APP_URL$path")" || status="000"
    [ "$status" = 404 ] || break
    sleep 5
  done
  case "$status" in
  302 | 401) echo "$path: $status" ;;
  *) fail "$path が $status を返しました。Accessが働いていないおそれがあります。すぐにdocs/deploy.mdの「ログインしなくても開けるとき」を見てください。" ;;
  esac
done
