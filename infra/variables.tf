# 値はMacのKeychainに入れ、scripts/terraform.shが渡す。ファイルには書かない。

variable "account_id" {
  description = "CloudflareのアカウントID"
  type        = string
}

variable "team_name" {
  description = "Zero Trustのチーム名。<チーム名>.cloudflareaccess.comの前の部分"
  type        = string
  sensitive   = true

  validation {
    condition     = can(regex("^[a-z0-9-]+$", var.team_name))
    error_message = "チーム名は、.cloudflareaccess.comより前の部分だけを、小文字で入れてください。"
  }
}

variable "allowed_emails" {
  description = "ログインを許可する3つのメールアドレス。コンマで区切る"
  type        = string
  sensitive   = true

  validation {
    condition = (
      length(split(",", var.allowed_emails)) == 3
      && length(distinct([for email in split(",", var.allowed_emails) : lower(trimspace(email))])) == 3
      && alltrue([for email in split(",", var.allowed_emails) : can(regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", trimspace(email)))])
    )
    error_message = "別々のメールアドレスを3つ、コンマで区切って入れてください。"
  }
}

variable "google_client_id" {
  description = "GoogleのOAuthクライアントID"
  type        = string
  sensitive   = true
}

variable "google_client_secret" {
  description = "GoogleのOAuthクライアントのシークレット"
  type        = string
  sensitive   = true
}
