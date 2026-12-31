locals {
  # Cloudflareの上限の1か月。
  session_duration = "720h"
}

# Zero Trustに登録したときに作られるので、作らずに取り込む。
import {
  to = cloudflare_zero_trust_organization.this
  id = var.account_id
}

resource "cloudflare_zero_trust_organization" "this" {
  account_id       = var.account_id
  session_duration = local.session_duration

  # 使っていないサービストークンの扱い。無効のままにする。3つとも書かないと、Cloudflareが変更を断る。
  service_token_inactivity = {
    enabled                   = false
    action                    = "disable"
    inactivity_threshold_days = 30
  }

  lifecycle {
    prevent_destroy = true
    # セッションの長さのほかは、登録したときのまま使う。書かないと、値を消す差分が出る。
    ignore_changes = [
      auth_domain,
      name,
      deny_unmatched_requests,
      deny_unmatched_requests_exempted_zone_names,
    ]
  }
}

data "cloudflare_zero_trust_organization" "this" {
  account_id = var.account_id
}

resource "cloudflare_zero_trust_access_identity_provider" "google" {
  account_id = var.account_id
  name       = "Google"
  type       = "google"

  # 箱だけを作る。値は管理画面で入れる（docs/deploy.md）。
  # ほかの項目を変えて適用すると、仮の値に戻ることがある。そのときは入れ直す。
  config = {
    client_id     = "set-in-dashboard"
    client_secret = "set-in-dashboard"
  }

  lifecycle {
    ignore_changes = [config]
  }
}

resource "cloudflare_zero_trust_access_policy" "family" {
  account_id = var.account_id
  name       = "LifeLogを使う人"
  decision   = "allow"

  # 許可するアドレスは管理画面で入れる（docs/deploy.md）。入れるまでは、だれもログインできない。
  include = [{ email = { email = "nobody@example.com" } }]

  lifecycle {
    ignore_changes = [include]
  }
}

resource "cloudflare_zero_trust_access_application" "lifelog" {
  account_id = var.account_id
  name       = "LifeLog"
  type       = "self_hosted"

  # URLではなくWorkerを守る。後からドメインを足しても、守られないURLができない。
  destinations = [{
    type      = "worker"
    worker_id = cloudflare_worker.lifelog.id

    # LINEはログインできないので、受け口だけを誰でも呼べるようにする。Workerが署名を確かめる。
    # 下のパスは含まれない。ほかのパスは足さない。
    overrides = [{
      behavior     = "public"
      path_pattern = "/api/line/webhook"
    }]
  }]

  policies = [{
    id         = cloudflare_zero_trust_access_policy.family.id
    precedence = 1
  }]

  allowed_idps = [cloudflare_zero_trust_access_identity_provider.google.id]
  # trueにすると、ログアウトした直後に自動でログインし直してしまう。
  auto_redirect_to_identity  = false
  session_duration           = local.session_duration
  http_only_cookie_attribute = true
  same_site_cookie_attribute = "lax"

  lifecycle {
    # 消すと、画面が誰でも開けるようになる。
    prevent_destroy = true
  }
}
