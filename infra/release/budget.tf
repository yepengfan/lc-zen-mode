data "google_billing_account" "release" {
  billing_account = var.billing_account
  lookup_projects = false

  lifecycle {
    postcondition {
      condition     = self.currency_code == "AUD"
      error_message = "The release budget requires a Cloud Billing account denominated in AUD."
    }
  }
}

# Omitting all_updates_rule uses the default billing IAM email recipients.
resource "google_billing_budget" "release" {
  billing_account = sensitive(data.google_billing_account.release.id)
  display_name    = "LC Zen Mode release project monthly spend"

  budget_filter {
    projects               = ["projects/${google_project.release.number}"]
    calendar_period        = "MONTH"
    credit_types_treatment = "INCLUDE_ALL_CREDITS"
  }

  amount {
    specified_amount {
      currency_code = "AUD"
      units         = "0"
      nanos         = 500000000
    }
  }

  threshold_rules {
    threshold_percent = 1
    spend_basis       = "CURRENT_SPEND"
  }
}
