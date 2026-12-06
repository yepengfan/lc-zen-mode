output "bootstrap_project_id" {
  description = "Value for bootstrap_project_id in infra/release."
  value       = google_project.bootstrap.project_id
}

output "state_bucket" {
  description = "Bucket for the bootstrap and release backend configurations, each with a distinct prefix."
  value       = google_storage_bucket.state.name
}

output "bootstrap_state_prefix" {
  description = "Dedicated GCS prefix for the bootstrap root's migrated state."
  value       = "lc-zen-mode/bootstrap"
}
