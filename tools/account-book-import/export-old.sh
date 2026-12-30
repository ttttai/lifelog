#!/bin/bash
# 「わが家計」のデータベースを読むだけで、old.jsonと、全体のコピーを作る。使い方はREADME.md。
set -euo pipefail
umask 077

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
out="${LIFELOG_IMPORT_DIR:-$HOME/lifelog-import}"
# 取り込みが終わって作業用のファイルを消しても残るように、コピーは別のフォルダに置く。
backup="${ACCOUNT_BOOK_BACKUP_DIR:-$HOME/account-book-backup}"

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

for dir in "$out" "$backup"; do
  mkdir -p "$dir"
  chmod 700 "$dir"
  if git -C "$dir" rev-parse --git-dir >/dev/null 2>&1; then
    fail "家計の記録が入るので、Gitのリポジトリの中には置けません: $dir"
  fi
done

# 途中で止まったファイルを、できあがったものと間違えないようにする。
trap 'rm -f "$out/old.json.partial" "$backup/account-book.sql.partial"' EXIT

# 接続情報は、ほかのプログラムから見えるコマンドの引数には書かず、名前だけを渡す。
# エラーには接続先や利用者の名前が入ることがあるので、画面には出さない。
save() { # 名前、保存先、Dockerの中で動かすコマンド
  if ! docker run --rm -i -e PROD_DB_URL postgres:17 sh -c "$3" \
    >"$2.partial" 2>"$out/export-error.txt"; then
    fail "$1に失敗しました。理由は $out/export-error.txt にあります。Docker Desktopが起動しているかも確かめてください。"
  fi
  [ -s "$2.partial" ] || fail "$1の内容が空です。"
  mv "$2.partial" "$2"
  rm -f "$out/export-error.txt"
  echo "$1ができました: $2"
}

save "取り出し" "$out/old.json" \
  'psql "$PROD_DB_URL" --no-psqlrc --quiet --tuples-only --no-align --set ON_ERROR_STOP=1' \
  <"$here/export-old.sql"
# 「わが家計」の表は、この2つのスキーマにすべて入っている。
save "全体のコピー" "$backup/account-book.sql" \
  'pg_dump "$PROD_DB_URL" --schema=public --schema=app_private --no-owner' \
  </dev/null
