resource "google_storage_bucket" "release_state" {
  project                     = google_project.release.project_id
  name                        = "${google_project.release.project_id}-tfstate"
  location                    = var.state_bucket_location
  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false

  versioning {
    enabled = true
  }

  soft_delete_policy {
    retention_duration_seconds = 604800
  }

  lifecycle {
    prevent_destroy = true
  }

  depends_on = [google_project_service.release["storage.googleapis.com"]]
}

resource "google_storage_bucket_iam_policy" "release_state" {
  bucket = google_storage_bucket.release_state.name
  policy_data = jsonencode({
    bindings = [
      for role in ["roles/storage.legacyBucketOwner", "roles/storage.objectUser"] : {
        role    = role
        members = ["user:${var.state_operator_email}"]
      }
    ]
  })
}
