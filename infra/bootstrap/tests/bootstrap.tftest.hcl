mock_provider "google" {}

variables {
  project_id            = "example-bootstrap-project"
  billing_account       = "000000-000000-000000"
  state_bucket_name     = "example-private-state-bucket"
  state_bucket_location = "US"
}

run "initial_bootstrap" {
  command = plan

  assert {
    condition = (
      google_project.bootstrap.project_id == var.project_id &&
      google_project.bootstrap.deletion_policy == "PREVENT" &&
      (google_project.bootstrap.org_id == null || google_project.bootstrap.org_id == "") &&
      (google_project.bootstrap.folder_id == null || google_project.bootstrap.folder_id == "")
    )
    error_message = "The bootstrap project must be separate, protected, and have no parent."
  }

  assert {
    condition = toset([
      for service in google_project_service.bootstrap : service.service
      if service.project == var.project_id && !service.disable_on_destroy
      ]) == toset([
      "cloudbilling.googleapis.com",
      "cloudresourcemanager.googleapis.com",
      "compute.googleapis.com",
      "iam.googleapis.com",
      "serviceusage.googleapis.com",
      "storage.googleapis.com",
    ])
    error_message = "The quota project must enable the APIs required by the bootstrap and release roots."
  }

  assert {
    condition = (
      google_storage_bucket.state.project == var.project_id &&
      google_storage_bucket.state.name == var.state_bucket_name &&
      google_storage_bucket.state.location == var.state_bucket_location &&
      google_storage_bucket.state.uniform_bucket_level_access &&
      google_storage_bucket.state.public_access_prevention == "enforced" &&
      google_storage_bucket.state.versioning[0].enabled &&
      !google_storage_bucket.state.force_destroy
    )
    error_message = "Terraform state needs a private, versioned bucket with uniform access and no force deletion."
  }

  assert {
    condition = (
      output.bootstrap_project_id == var.project_id &&
      output.state_bucket == var.state_bucket_name &&
      output.bootstrap_state_prefix == "lc-zen-mode/bootstrap"
    )
    error_message = "The two roots must share the bucket while keeping the bootstrap state at its dedicated prefix."
  }
}
