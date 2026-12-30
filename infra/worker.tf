# 入れ物だけを作る。コードを公開する前に、Accessで守るため。
# ignore_changesの5つは、wrangler deployが毎回書き込む。wrangler.jsoncだけに書き、ここには書かない。

resource "cloudflare_worker" "lifelog" {
  account_id = var.account_id
  name       = "lifelog"

  lifecycle {
    prevent_destroy = true
    ignore_changes  = [subdomain, observability, logpush, tail_consumers, tags]
  }
}

resource "cloudflare_worker" "backup" {
  account_id = var.account_id
  name       = "lifelog-backup"

  lifecycle {
    prevent_destroy = true
    ignore_changes  = [subdomain, observability, logpush, tail_consumers, tags]
  }
}
