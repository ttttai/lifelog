#!/bin/bash
# 「わが家計」のデータベースを読み取り専用で読み、old.jsonを作る。使い方はREADME.md。
set -euo pipefail
umask 077

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
out="${LIFELOG_IMPORT_DIR:-$HOME/lifelog-import}"

fail() {
  echo "$1" >&2
  exit 1
}

[ -z "${CI:-}" ] || fail "CIでは動かせません。Macで動かしてください。"
[ $# -eq 1 ] || fail "使い方: export-old.sh <わが家計のフォルダ>"
[ -f "$1/.env" ] || fail "「わが家計」のフォルダに .env がありません。"

PROD_DB_URL="$(sed -n 's/^PROD_DB_URL=//p' "$1/.env" | head -n 1)"
[ -n "$PROD_DB_URL" ] || fail ".env に PROD_DB_URL がありません。"
export PROD_DB_URL

mkdir -p "$out"
chmod 700 "$out"
if git -C "$out" rev-parse --git-dir >/dev/null 2>&1; then
  fail "家計の記録が入るので、Gitのリポジトリの中には置けません。"
fi

# 途中で止まったファイルを、old.jsonと間違えないようにする。
partial="$out/old.json.partial"
trap 'rm -f "$partial"' EXIT

# 接続情報は、ほかのプログラムから見えるコマンドの引数には書かず、名前だけを渡す。
# エラーには接続先や利用者の名前が入ることがあるので、画面には出さない。
if ! docker run --rm -i -e PROD_DB_URL postgres:17 sh -c \
  'psql "$PROD_DB_URL" --no-psqlrc --quiet --tuples-only --no-align --set ON_ERROR_STOP=1' \
  <"$here/export-old.sql" >"$partial" 2>"$out/export-error.txt"; then
  fail "取り出しに失敗しました。理由は $out/export-error.txt にあります。Docker Desktopが起動しているかも確かめてください。"
fi
[ -s "$partial" ] || fail "取り出した内容が空です。"

mv "$partial" "$out/old.json"
rm -f "$out/export-error.txt"
echo "取り出しました: $out/old.json"
