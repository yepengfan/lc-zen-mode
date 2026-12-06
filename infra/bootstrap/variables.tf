variable "project_id" {
  description = "New, globally unique GCP project ID for release infrastructure quota and state."
  type        = string
  nullable    = false

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{4,28}[a-z0-9]$", var.project_id))
    error_message = "Use a new GCP project ID of 6 to 30 lowercase letters, digits, or hyphens that starts with a letter and ends with a letter or digit."
  }
}

variable "billing_account" {
  description = "Active Cloud Billing account ID for the bootstrap project."
  type        = string
  nullable    = false
  sensitive   = true
}

variable "state_bucket_name" {
  description = "New, globally unique GCS bucket name for Terraform state."
  type        = string
  nullable    = false

  validation {
    condition     = can(regex("^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$", var.state_bucket_name))
    error_message = "Use a globally unique state bucket name of 3 to 63 lowercase letters, digits, or hyphens, beginning and ending with a letter or digit."
  }
}

variable "state_bucket_location" {
  description = "GCS location approved for storing Terraform state."
  type        = string
  nullable    = false

  validation {
    condition     = trimspace(var.state_bucket_location) != ""
    error_message = "Choose an approved GCS location for the Terraform state bucket."
  }
}
