output "database_id" {
  description = "apps/api/wrangler.jsoncのdatabase_idに書く値"
  value       = cloudflare_d1_database.lifelog.id
}

output "access_aud" {
  description = "WorkerのシークレットACCESS_AUDに登録する値"
  value       = cloudflare_zero_trust_access_application.lifelog.aud
  sensitive   = true
}
