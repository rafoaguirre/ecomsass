terraform {
  required_version = "~> 1.5.5"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 5.0"
    }
  }
}

# Lightweight wrapper to declare bootstrap secrets only (e.g. the Infisical
# machine-identity client ID/secret pair). App secrets live in Infisical itself.

variable "project_id" {
  type = string
}

variable "secrets" {
  description = "Map of secret name => optional initial value. Use null to create the secret container only."
  type        = map(string)
  default     = {}
}

variable "labels" {
  type    = map(string)
  default = {}
}

resource "google_secret_manager_secret" "this" {
  for_each = var.secrets

  project   = var.project_id
  secret_id = each.key
  labels    = var.labels

  replication {
    auto {}
  }
}

resource "google_secret_manager_secret_version" "initial" {
  for_each = { for k, v in var.secrets : k => v if length(v) > 0 }

  secret      = google_secret_manager_secret.this[each.key].id
  secret_data = each.value
}

output "secret_ids" {
  value = { for k, s in google_secret_manager_secret.this : k => s.secret_id }
}

output "secret_resource_ids" {
  value = { for k, s in google_secret_manager_secret.this : k => s.id }
}
