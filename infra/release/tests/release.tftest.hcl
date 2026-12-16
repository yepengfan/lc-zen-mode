mock_provider "google" {
  override_during = plan

  mock_resource "google_iam_workload_identity_pool" {
    defaults = {
      name = "projects/123456789000/locations/global/workloadIdentityPools/lc-zen-mode-release"
    }
  }

  mock_resource "google_iam_workload_identity_pool_provider" {
    defaults = {
      name = "projects/123456789000/locations/global/workloadIdentityPools/lc-zen-mode-release/providers/github"
    }
  }

  mock_resource "google_service_account" {
    defaults = {
      name  = "projects/example-release-project/serviceAccounts/chrome-web-store-release@example-release-project.iam.gserviceaccount.com"
      email = "chrome-web-store-release@example-release-project.iam.gserviceaccount.com"
    }
  }
}

variables {
  project_id           = "example-release-project"
  bootstrap_project_id = "example-bootstrap-project"
  billing_account      = "000000-000000-000000"
  github_owner_id      = "12345"
  github_repository_id = "67890"
  state_operator_email = "operator@example.com"
}

run "release_identity" {
  command = plan

  assert {
    condition = (
      google_project.release.project_id == var.project_id &&
      google_project.release.deletion_policy == "PREVENT" &&
      toset([for service in google_project_service.release : service.service if service.project == var.project_id]) == toset([
        "chromewebstore.googleapis.com",
        "cloudresourcemanager.googleapis.com",
        "iam.googleapis.com",
        "iamcredentials.googleapis.com",
        "storage.googleapis.com",
        "sts.googleapis.com",
      ])
    )
    error_message = "The new protected project must contain the expected release APIs."
  }

  assert {
    condition = (
      google_storage_bucket.release_state.project == google_project.release.project_id &&
      google_storage_bucket.release_state.name == "${var.project_id}-tfstate" &&
      google_storage_bucket.release_state.location == "AUSTRALIA-SOUTHEAST1" &&
      google_storage_bucket.release_state.uniform_bucket_level_access &&
      google_storage_bucket.release_state.public_access_prevention == "enforced" &&
      google_storage_bucket.release_state.versioning[0].enabled &&
      google_storage_bucket.release_state.soft_delete_policy[0].retention_duration_seconds == 604800 &&
      !google_storage_bucket.release_state.force_destroy &&
      output.release_state_bucket == google_storage_bucket.release_state.name
    )
    error_message = "Release state needs a dedicated private, versioned bucket in the managed release project."
  }

  assert {
    condition = (
      google_storage_bucket_iam_policy.release_state.bucket == google_storage_bucket.release_state.name &&
      jsondecode(google_storage_bucket_iam_policy.release_state.policy_data).bindings == jsondecode(jsonencode([
        { role = "roles/storage.legacyBucketOwner", members = ["user:operator@example.com"] },
        { role = "roles/storage.objectUser", members = ["user:operator@example.com"] },
      ]))
    )
    error_message = "The authoritative bucket policy must grant direct access only to the approved operator."
  }

  assert {
    condition = (
      google_service_account.release.project == var.project_id &&
      google_iam_workload_identity_pool.release.project == var.project_id &&
      google_iam_workload_identity_pool_provider.github.project == var.project_id &&
      google_iam_workload_identity_pool_provider.github.workload_identity_pool_id == google_iam_workload_identity_pool.release.workload_identity_pool_id &&
      google_iam_workload_identity_pool_provider.github.oidc[0].issuer_uri == "https://token.actions.githubusercontent.com" &&
      length(coalesce(google_iam_workload_identity_pool_provider.github.oidc[0].allowed_audiences, [])) == 0 &&
      google_iam_workload_identity_pool_provider.github.attribute_mapping == tomap({ "google.subject" = "assertion.repository_id" }) &&
      google_iam_workload_identity_pool_provider.github.attribute_condition == <<-CEL
        assertion.repository_owner_id == '12345' &&
        assertion.repository_id == '67890' &&
        assertion.ref == 'refs/heads/main' &&
        (assertion.event_name == 'workflow_dispatch' || assertion.event_name == 'workflow_run') &&
        assertion.workflow_ref == 'yepengfan/lc-zen-mode/.github/workflows/release.yml@refs/heads/main' &&
        assertion.environment == 'production'
      CEL
    )
    error_message = "The dedicated GitHub provider must match the exact release workflow trust policy."
  }

  assert {
    condition = (
      google_service_account_iam_member.release.service_account_id == google_service_account.release.name &&
      google_service_account_iam_member.release.role == "roles/iam.workloadIdentityUser" &&
      google_service_account_iam_member.release.member == "principal://iam.googleapis.com/projects/123456789000/locations/global/workloadIdentityPools/lc-zen-mode-release/subject/67890"
    )
    error_message = "Only the intended pool subject may impersonate the release service account through this grant."
  }

  assert {
    condition = (
      output.cws_workload_identity_provider == "projects/123456789000/locations/global/workloadIdentityPools/lc-zen-mode-release/providers/github" &&
      output.cws_service_account == "chrome-web-store-release@example-release-project.iam.gserviceaccount.com"
    )
    error_message = "GitHub and the Chrome publisher must receive the provider resource name and the service account email."
  }
}
