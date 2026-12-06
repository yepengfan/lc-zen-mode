output "cws_workload_identity_provider" {
  description = "Value for the GitHub production secret CWS_WORKLOAD_IDENTITY_PROVIDER."
  value       = google_iam_workload_identity_pool_provider.github.name
}

output "cws_service_account" {
  description = "Email for the Chrome Web Store publisher linkage and the GitHub production secret CWS_SERVICE_ACCOUNT."
  value       = google_service_account.release.email
}

output "release_state_bucket" {
  description = "Bucket for this root's migrated GCS backend."
  value       = google_storage_bucket.release_state.name
}
