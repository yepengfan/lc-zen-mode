resource "google_project" "bootstrap" {
  name            = "LC Zen Mode bootstrap"
  project_id      = var.project_id
  billing_account = var.billing_account
  deletion_policy = "PREVENT"

  lifecycle {
    prevent_destroy = true

    postcondition {
      condition     = (self.org_id == null || self.org_id == "") && (self.folder_id == null || self.folder_id == "")
      error_message = "The bootstrap project must have no organization or folder parent. Stop and review the project placement before provisioning anything else."
    }
  }
}

resource "google_project_service" "bootstrap" {
  for_each = toset([
    "cloudbilling.googleapis.com",
    "cloudresourcemanager.googleapis.com",
    "compute.googleapis.com",
    "iam.googleapis.com",
    "serviceusage.googleapis.com",
    "storage.googleapis.com",
  ])

  project            = google_project.bootstrap.project_id
  service            = each.key
  disable_on_destroy = false
}

resource "google_storage_bucket" "state" {
  project                     = google_project.bootstrap.project_id
  name                        = var.state_bucket_name
  location                    = var.state_bucket_location
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false

  versioning {
    enabled = true
  }

  lifecycle {
    prevent_destroy = true
  }

  depends_on = [google_project_service.bootstrap["storage.googleapis.com"]]
}
