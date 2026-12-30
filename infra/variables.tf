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
