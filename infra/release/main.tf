resource "google_project" "release" {
  name            = "LC Zen Mode releases"
  project_id      = var.project_id
  billing_account = var.billing_account
  org_id          = try(regex("^organizations/([0-9]+)$", var.project_parent)[0], null)
  folder_id       = try(regex("^folders/[0-9]+$", var.project_parent), null)
  deletion_policy = "PREVENT"

  lifecycle {
    prevent_destroy = true

    postcondition {
      condition = (
        var.project_parent != null ||
        ((self.org_id == null || self.org_id == "") && (self.folder_id == null || self.folder_id == ""))
      )
      error_message = "The release project unexpectedly has a parent. Review inherited access before provisioning further."
    }
  }
}

resource "google_project_service" "release" {
  for_each = toset([
    "chromewebstore.googleapis.com",
    "cloudresourcemanager.googleapis.com",
    "iam.googleapis.com",
    "iamcredentials.googleapis.com",
    "storage.googleapis.com",
    "sts.googleapis.com",
  ])

  project            = google_project.release.project_id
  service            = each.key
  disable_on_destroy = false
}

resource "google_service_account" "release" {
  project      = google_project.release.project_id
  account_id   = "chrome-web-store-release"
  display_name = "LC Zen Mode Chrome Web Store release"

  depends_on = [google_project_service.release["iam.googleapis.com"]]
}

resource "google_iam_workload_identity_pool" "release" {
  project                   = google_project.release.project_id
  workload_identity_pool_id = "lc-zen-mode-release"
  display_name              = "LC Zen Mode release"

  depends_on = [google_project_service.release["iam.googleapis.com"]]
}

resource "google_iam_workload_identity_pool_provider" "github" {
  project                            = google_project.release.project_id
  workload_identity_pool_id          = google_iam_workload_identity_pool.release.workload_identity_pool_id
  workload_identity_pool_provider_id = "github"
  display_name                       = "GitHub release workflow"

  attribute_mapping = {
    "google.subject" = "assertion.repository_id"
  }

  attribute_condition = <<-CEL
    assertion.repository_owner_id == '${var.github_owner_id}' &&
    assertion.repository_id == '${var.github_repository_id}' &&
    assertion.ref == 'refs/heads/main' &&
    (assertion.event_name == 'workflow_dispatch' || assertion.event_name == 'workflow_run') &&
    assertion.workflow_ref == 'yepengfan/lc-zen-mode/.github/workflows/release.yml@refs/heads/main' &&
    assertion.environment == 'production'
  CEL

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }
}

resource "google_service_account_iam_member" "release" {
  service_account_id = google_service_account.release.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principal://iam.googleapis.com/${google_iam_workload_identity_pool.release.name}/subject/${var.github_repository_id}"

  depends_on = [google_iam_workload_identity_pool_provider.github]
}
