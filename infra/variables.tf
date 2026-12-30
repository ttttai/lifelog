# scripts/terraform.shがCloudflareから読み取って渡す。ファイルには書かない。

variable "account_id" {
  description = "CloudflareのアカウントID"
  type        = string
}
