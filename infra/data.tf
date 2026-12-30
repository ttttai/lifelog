resource "cloudflare_d1_database" "lifelog" {
  account_id            = var.account_id
  name                  = "lifelog"
  primary_location_hint = "apac"

  # 最初の値と同じ。書かないと、plan のたびに変更が出る。
  read_replication = {
    mode = "disabled"
  }

  lifecycle {
    # 作り直すと、すべての記録が消える。
    prevent_destroy = true
  }
}

resource "cloudflare_r2_bucket" "backup" {
  account_id = var.account_id
  name       = "lifelog-backup"
  location   = "apac"

  lifecycle {
    prevent_destroy = true
  }
}

resource "cloudflare_r2_bucket_lifecycle" "backup" {
  account_id  = var.account_id
  bucket_name = cloudflare_r2_bucket.backup.name

  rules = [{
    id         = "delete-after-90-days"
    enabled    = true
    conditions = { prefix = "" }
    delete_objects_transition = {
      condition = {
        type    = "Age"
        max_age = 90 * 24 * 60 * 60
      }
    }
  }]
}
