terraform {
  required_version = ">= 1.14, < 2.0"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 7.24.0"
    }
  }

  backend "local" {}
}

provider "google" {
  # Project creation and initial API enablement precede quota in the new project.
  user_project_override = false
}
