# 仮の値だけを使い、Cloudflareにはつながない。
mock_provider "cloudflare" {
  override_during = plan
}

override_resource {
  target          = cloudflare_worker.lifelog
  override_during = plan
  values          = { id = "lifelog-worker-id" }
}

override_resource {
  target          = cloudflare_zero_trust_access_identity_provider.google
  override_during = plan
  values          = { id = "google-idp-id" }
}

override_resource {
  target          = cloudflare_zero_trust_access_policy.family
  override_during = plan
  values          = { id = "policy-id" }
}

variables {
  account_id           = "test-account"
  team_name            = "test-team"
  allowed_emails       = "user1@example.com, User2@example.com,user3@example.com"
  google_client_id     = "test-client-id"
  google_client_secret = "test-client-secret"
}

run "data" {
  command = plan

  assert {
    condition     = cloudflare_d1_database.lifelog.name == "lifelog" && cloudflare_d1_database.lifelog.primary_location_hint == "apac"
    error_message = "D1の名前か場所が違います。"
  }

  assert {
    condition     = cloudflare_r2_bucket.backup.name == "lifelog-backup" && cloudflare_r2_bucket.backup.location == "apac"
    error_message = "バックアップ用のバケットの名前か場所が違います。"
  }

  assert {
    condition     = cloudflare_r2_bucket_lifecycle.backup.bucket_name == "lifelog-backup"
    error_message = "90日で消す決まりが、別のバケットにかかっています。"
  }

  assert {
    condition = (
      length(cloudflare_r2_bucket_lifecycle.backup.rules) == 1
      && cloudflare_r2_bucket_lifecycle.backup.rules[0].enabled
      && cloudflare_r2_bucket_lifecycle.backup.rules[0].conditions.prefix == ""
      && cloudflare_r2_bucket_lifecycle.backup.rules[0].delete_objects_transition.condition.type == "Age"
      && cloudflare_r2_bucket_lifecycle.backup.rules[0].delete_objects_transition.condition.max_age == 90 * 24 * 60 * 60
    )
    error_message = "すべてのコピーを90日で消す決まりになっていません。"
  }
}

run "workers" {
  command = plan

  assert {
    condition     = cloudflare_worker.lifelog.name == "lifelog" && cloudflare_worker.backup.name == "lifelog-backup"
    error_message = "Workerの名前がwrangler.jsoncと違います。"
  }
}

run "access" {
  command = plan

  assert {
    condition = (
      length(cloudflare_zero_trust_access_application.lifelog.destinations) == 1
      && cloudflare_zero_trust_access_application.lifelog.destinations[0].type == "worker"
      && cloudflare_zero_trust_access_application.lifelog.destinations[0].worker_id == "lifelog-worker-id"
    )
    error_message = "Worker「lifelog」のすべての通信を守る設定になっていません。"
  }

  assert {
    condition = (
      cloudflare_zero_trust_access_policy.family.decision == "allow"
      && length(cloudflare_zero_trust_access_policy.family.include) == 3
      && toset([for rule in cloudflare_zero_trust_access_policy.family.include : rule.email.email]) == toset(["user1@example.com", "user2@example.com", "user3@example.com"])
    )
    error_message = "許可する人が、渡した3つのアドレスだけになっていません。"
  }

  assert {
    condition = (
      length(cloudflare_zero_trust_access_application.lifelog.policies) == 1
      && cloudflare_zero_trust_access_application.lifelog.policies[0].id == "policy-id"
    )
    error_message = "アプリのポリシーが1つだけになっていません。"
  }

  assert {
    condition = (
      cloudflare_zero_trust_access_identity_provider.google.type == "google"
      && cloudflare_zero_trust_access_application.lifelog.allowed_idps == toset(["google-idp-id"])
      && !cloudflare_zero_trust_access_application.lifelog.auto_redirect_to_identity
    )
    error_message = "ログイン方法がGoogleだけになっていないか、自動でログインし直す設定になっています。"
  }

  assert {
    condition = (
      cloudflare_zero_trust_access_application.lifelog.session_duration == "720h"
      && cloudflare_zero_trust_organization.this.session_duration == "720h"
    )
    error_message = "ログインの長さが30日になっていません。"
  }

  assert {
    condition = (
      cloudflare_zero_trust_access_application.lifelog.http_only_cookie_attribute
      && cloudflare_zero_trust_access_application.lifelog.same_site_cookie_attribute == "lax"
    )
    error_message = "Cookieの設定が違います。"
  }

  assert {
    condition     = nonsensitive(cloudflare_zero_trust_organization.this.auth_domain) == "test-team.cloudflareaccess.com"
    error_message = "組織のドメインが、チーム名と合っていません。"
  }
}

run "rejects_two_emails" {
  command = plan
  variables { allowed_emails = "user1@example.com,user2@example.com" }
  expect_failures = [var.allowed_emails]
}

run "rejects_four_emails" {
  command = plan
  variables { allowed_emails = "user1@example.com,user2@example.com,user3@example.com,user4@example.com" }
  expect_failures = [var.allowed_emails]
}

run "rejects_duplicated_email" {
  command = plan
  variables { allowed_emails = "user1@example.com,USER1@example.com,user3@example.com" }
  expect_failures = [var.allowed_emails]
}

run "rejects_value_without_at" {
  command = plan
  variables { allowed_emails = "user1@example.com,user2@example.com,user3" }
  expect_failures = [var.allowed_emails]
}

run "rejects_team_name_with_domain" {
  command = plan
  variables { team_name = "test-team.cloudflareaccess.com" }
  expect_failures = [var.team_name]
}
