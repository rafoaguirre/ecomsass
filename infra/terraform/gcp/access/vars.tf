variable "project_id" {
  type        = string
  description = "GCP project ID for the demo stack."
}

variable "region" {
  type        = string
  default     = "us-central1"
  description = "Free-tier eligible region."
}

variable "github_repository" {
  type        = string
  description = "Owner/repo for GitHub Actions OIDC, e.g. user/ecomsaas."
}

variable "github_allowed_refs" {
  type        = list(string)
  default     = []
  description = "Allowed Git refs for GitHub OIDC impersonation. Empty (the default) means any branch is allowed, relying on the workflow-path pin in main.tf to restrict which workflow file can authenticate."
}

variable "github_allowed_workflow_refs" {
  type        = list(string)
  default     = []
  description = "Optional allowlist of fully-qualified workflow file refs (e.g. owner/repo/.github/workflows/deploy.yml@refs/heads/main). Empty (the default) means trust is governed by the workflow-path pin (any ref of deploy.yml is accepted)."
}
