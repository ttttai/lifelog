terraform {
  required_version = ">= 1.11"

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.30"
    }
  }

  # 状態ファイルには、許可するメールアドレスとGoogleのシークレットが読める形で入る。
  # 接続先のURLにはアカウントIDが入るので、scripts/terraform.shがAWS_ENDPOINT_URL_S3で渡す。
  backend "s3" {
    bucket       = "lifelog-tfstate"
    key          = "lifelog/terraform.tfstate"
    region       = "auto"
    use_lockfile = true

    # R2はAWSではないので、AWSだけの確認を省く。
    skip_credentials_validation = true
    skip_metadata_api_check     = true
    skip_region_validation      = true
    skip_requesting_account_id  = true
    skip_s3_checksum            = true
    use_path_style              = true
  }
}

# トークンはCLOUDFLARE_API_TOKENから読む。
provider "cloudflare" {}
