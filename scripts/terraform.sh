#!/bin/bash
# Keychainの値を読んで、infraのTerraformを動かす。使い方はdocs/deploy.md。
set -euo pipefail

service="lifelog-terraform"
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

fail() {
  echo "$1" >&2
  exit 1
}

command="${1:-}"
case "$command" in
init | plan | apply | output | import) ;;
*) fail "使い方: scripts/terraform.sh <init|plan|apply|output|import> [引数...]" ;;
esac

# planの表示には、メールアドレスやシークレットが出ることがある。公開リポジトリのCIでは動かさない。
[ -z "${CI:-}" ] || fail "CIでは動かせません。Macで動かしてください。"

for argument in "$@"; do
  case "$argument" in
  -out | -out=* | --out | --out=*) fail "planの内容にはシークレットが入るので、ファイルに保存できません。" ;;
  -auto-approve* | --auto-approve*) fail "差分を見てから適用するため、確認は省けません。" ;;
  -destroy* | --destroy*) fail "まとめて消す操作はできません。" ;;
  esac
done

if [ "$command" = apply ] || [ "$command" = import ]; then
  git -C "$root" fetch --quiet origin main
  [ -z "$(git -C "$root" status --porcelain)" ] || fail "コミットしていない変更があります。mainの内容だけを適用してください。"
  [ "$(git -C "$root" rev-parse HEAD)" = "$(git -C "$root" rev-parse FETCH_HEAD)" ] ||
    fail "今のコミットがmainの最新と違います。mainに切り替えて、git pullしてください。"
fi

missing=""
# 結果はvalueに入れる。$(...)の中で止めても、呼び出し元は止まらないため。
read_secret() {
  value="$(security find-generic-password -s "$service" -a "$1" -w 2>/dev/null)" || value=""
  [ -n "$value" ] || missing="$missing $1"
}

read_secret api-token && export CLOUDFLARE_API_TOKEN="$value"
read_secret state-key-id && export AWS_ACCESS_KEY_ID="$value"
read_secret state-key-secret && export AWS_SECRET_ACCESS_KEY="$value"
read_secret account-id && export TF_VAR_account_id="$value"
export AWS_ENDPOINT_URL_S3="https://$value.r2.cloudflarestorage.com"
read_secret team-name && export TF_VAR_team_name="$value"
read_secret allowed-emails && export TF_VAR_allowed_emails="$value"
read_secret google-client-id && export TF_VAR_google_client_id="$value"
read_secret google-client-secret && export TF_VAR_google_client_secret="$value"

[ -z "$missing" ] || fail "Keychainの「$service」に、次の値がありません:$missing"

exec terraform -chdir="$root/infra" "$@"
