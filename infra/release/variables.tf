variable "project_id" {
  description = "New, globally unique GCP project ID dedicated to LC Zen Mode releases."
  type        = string
  nullable    = false

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{4,28}[a-z0-9]$", var.project_id))
    error_message = "Use a new GCP project ID of 6 to 30 lowercase letters, digits, or hyphens that starts with a letter and ends with a letter or digit."
  }
}

variable "bootstrap_project_id" {
  description = "Existing GCP project that supplies quota for the Terraform Google provider."
  type        = string
  nullable    = false

  validation {
    condition     = var.bootstrap_project_id != var.project_id
    error_message = "The bootstrap project must be separate from the new release project."
  }
}

variable "project_parent" {
  description = "Optional project parent as organizations/NUMBER or folders/NUMBER. Leave null when creating without an organization."
  type        = string
  default     = null

  validation {
    condition     = var.project_parent == null || can(regex("^(organizations|folders)/[1-9][0-9]*$", var.project_parent))
    error_message = "Set project_parent to organizations/NUMBER or folders/NUMBER, or omit it."
  }
}

variable "billing_account" {
  description = "Active Cloud Billing account ID for the new release project."
  type        = string
  nullable    = false
  sensitive   = true
}

variable "state_operator_email" {
  description = "Approved human Terraform operator's Google account email for bucket and backend access."
  type        = string
  nullable    = false

  validation {
    condition     = can(regex("^[^@[:space:]:]+@[^@[:space:]:]+\\.[^@[:space:]:]+$", var.state_operator_email)) && !endswith(lower(var.state_operator_email), ".gserviceaccount.com")
    error_message = "Provide the approved Google user account email."
  }
}

variable "state_bucket_location" {
  description = "GCS location approved for storing Terraform state."
  type        = string
  default     = "AUSTRALIA-SOUTHEAST1"
  nullable    = false

  validation {
    condition     = trimspace(var.state_bucket_location) != ""
    error_message = "Choose an approved GCS location for state."
  }
}

variable "github_owner_id" {
  description = "Numeric GitHub owner ID from the lc-zen-mode repository API, also used for RELEASE_OWNER_ID."
  type        = string
  nullable    = false

  validation {
    condition     = can(regex("^[1-9][0-9]*$", var.github_owner_id))
    error_message = "Use the numeric GitHub owner ID."
  }
}

variable "github_repository_id" {
  description = "Numeric GitHub repository ID from the lc-zen-mode repository API, also used for RELEASE_REPOSITORY_ID."
  type        = string
  nullable    = false

  validation {
    condition     = can(regex("^[1-9][0-9]*$", var.github_repository_id))
    error_message = "Use the numeric GitHub repository ID."
  }
}
