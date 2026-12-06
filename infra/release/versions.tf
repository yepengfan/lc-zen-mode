terraform {
  required_version = ">= 1.14, < 2.0"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 7.24.0"
    }
  }

  backend "gcs" {}
}

provider "google" {
  billing_project       = var.bootstrap_project_id
  user_project_override = true
}
