terraform {
  required_version = "~> 1.5.5"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 5.0"
    }
  }
}

variable "project_id" {
  type = string
}

variable "location" {
  type        = string
  description = "Region for the Artifact Registry repository (e.g. us-central1)."
}

variable "repository_id" {
  type        = string
  description = "Repository ID, e.g. ecomsaas-images."
}

variable "description" {
  type    = string
  default = "Container images for EcomSaaS"
}

variable "labels" {
  type    = map(string)
  default = {}
}

# Aggressive retention to stay inside Artifact Registry's 0.5 GiB free quota.
variable "keep_recent_versions" {
  type        = number
  default     = 5
  description = "Number of most-recent image versions to retain per package."
}

resource "google_artifact_registry_repository" "this" {
  project       = var.project_id
  location      = var.location
  repository_id = var.repository_id
  description   = var.description
  format        = "DOCKER"
  labels        = var.labels

  cleanup_policies {
    id     = "keep-recent"
    action = "KEEP"
    most_recent_versions {
      keep_count = var.keep_recent_versions
    }
  }

  cleanup_policies {
    id     = "delete-untagged"
    action = "DELETE"
    condition {
      tag_state  = "UNTAGGED"
      older_than = "604800s" # 7 days
    }
  }
}

output "repository_id" {
  value = google_artifact_registry_repository.this.repository_id
}

output "repository_url" {
  value = "${var.location}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.this.repository_id}"
}
