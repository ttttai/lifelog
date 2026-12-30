#!/bin/bash
# Keychainのトークンを読んで、infraのTerraformを動かす。使い方はdocs/deploy.md。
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

token="$(security find-generic-password -s "$service" -a api-token -w 2>/dev/null)" || token=""
[ -n "$token" ] || fail "Keychainの「$service」に、api-tokenがありません。"

# Cloudflareから読み取る。トークンは、ほかのプログラムから見えるコマンドの引数には書かない。
ask() {
  printf 'header = "Authorization: Bearer %s"\n' "$token" |
    curl --silent --show-error --fail --max-time 20 --config - "https://api.cloudflare.com/client/v4$1" |
    jq --raw-output "$2"
}

token_id="$(ask /user/tokens/verify '.result | select(.status == "active").id')" || token_id=""
[ -n "$token_id" ] || fail "トークンを確かめられません。期限が切れていないかを確かめてください。"
account_id="$(ask /accounts '.result | select(length == 1)[0].id')" || account_id=""
[ -n "$account_id" ] || fail "アカウントを1つに決められません。トークンの対象を、自分のアカウントだけにしてください。"

export CLOUDFLARE_API_TOKEN="$token"
export TF_VAR_account_id="$account_id"
# 状態ファイルを置くR2のキーは、トークンから求める。
# https://developers.cloudflare.com/r2/api/tokens/#get-s3-api-credentials-from-an-api-token
export AWS_ENDPOINT_URL_S3="https://$account_id.r2.cloudflarestorage.com"
export AWS_ACCESS_KEY_ID="$token_id"
AWS_SECRET_ACCESS_KEY="$(printf '%s' "$token" | shasum -a 256 | cut -d ' ' -f 1)"
export AWS_SECRET_ACCESS_KEY

exec terraform -chdir="$root/infra" "$@"
