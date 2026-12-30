output "database_id" {
  description = "apps/api/wrangler.jsoncのdatabase_idに書く値"
  value       = cloudflare_d1_database.lifelog.id
}

output "account_id" {
  description = "Worker「lifelog-backup」のシークレットACCOUNT_IDに登録する値"
  value       = var.account_id
  sensitive   = true
}

output "access_aud" {
  description = "WorkerのシークレットACCESS_AUDに登録する値"
  value       = cloudflare_zero_trust_access_application.lifelog.aud
  sensitive   = true
}

output "access_team_name" {
  description = "WorkerのシークレットACCESS_TEAM_NAMEに登録する値"
  value       = trimsuffix(data.cloudflare_zero_trust_organization.this.auth_domain, ".cloudflareaccess.com")
  sensitive   = true
}
