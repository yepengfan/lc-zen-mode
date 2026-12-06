mock_provider "google" {
  override_during = plan

  mock_data "google_billing_account" {
    defaults = {
      id            = "000000-000000-000000"
      currency_code = "AUD"
    }
  }

  mock_resource "google_project" {
    defaults = {
      number = "123456789000"
    }
  }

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

run "release_budget" {
  command = plan

  assert {
    condition = (
      data.google_billing_account.release.billing_account == google_project.release.billing_account &&
      google_billing_budget.release.billing_account == data.google_billing_account.release.id &&
      google_billing_budget.release.budget_filter[0].projects == toset(["projects/123456789000"]) &&
      google_billing_budget.release.budget_filter[0].calendar_period == "MONTH" &&
      google_billing_budget.release.budget_filter[0].credit_types_treatment == "INCLUDE_ALL_CREDITS"
    )
    error_message = "The monthly budget must cover only the release project on its billing account, with all credits included."
  }

  assert {
    condition = (
      google_billing_budget.release.amount[0].specified_amount[0].currency_code == "AUD" &&
      google_billing_budget.release.amount[0].specified_amount[0].units == "0" &&
      google_billing_budget.release.amount[0].specified_amount[0].nanos == 500000000 &&
      length(google_billing_budget.release.threshold_rules) == 1 &&
      one(google_billing_budget.release.threshold_rules).threshold_percent == 1 &&
      one(google_billing_budget.release.threshold_rules).spend_basis == "CURRENT_SPEND"
    )
    error_message = "The budget must alert only at 100% of AUD 0.50 in actual spend."
  }

  assert {
    condition     = length(google_billing_budget.release.all_updates_rule) == 0
    error_message = "Only the billing account's default IAM email recipients should receive budget alerts."
  }
}

run "reject_non_aud_billing_account" {
  command = plan

  override_data {
    target = data.google_billing_account.release
    values = {
      currency_code = "USD"
    }
  }

  expect_failures = [data.google_billing_account.release]
}

variables {
  project_id           = "example-release-project"
  bootstrap_project_id = "example-bootstrap-project"
  billing_account      = "000000-000000-000000"
  github_owner_id      = "12345"
  github_repository_id = "67890"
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
        "sts.googleapis.com",
      ])
    )
    error_message = "The new protected project must contain the expected release APIs."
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
        assertion.event_name == 'workflow_dispatch' &&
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
