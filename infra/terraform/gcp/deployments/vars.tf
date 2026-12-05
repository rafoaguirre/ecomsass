variable "project_id" {
  type = string
}

variable "region" {
  type        = string
  default     = "us-central1"
  description = "Cloud Run region (and worker VM region for free-tier eligibility)."
}

variable "zone" {
  type        = string
  default     = "us-central1-a"
  description = "Legacy demo zone input retained for compatibility with existing workspaces."
}

variable "api_image_tag" {
  type    = string
  default = "latest"
  # NOTE: this is only the bootstrap tag used the first time `terraform apply`
  # creates the Cloud Run service. Day-to-day image rollouts are owned by the
  # GitHub Actions deploy workflow (.github/workflows/deploy.yml), which calls
  # `gcloud run deploy --image <immutable-sha-tag>` and bypasses Terraform.
  # Treat any drift between this value and the live Cloud Run revision as
  # expected, not as something Terraform should "correct".
}

variable "worker_image_tag" {
  type    = string
  default = "latest"
}

variable "scheduler_jobs" {
  description = "Map of job name => cron schedule + relative URL invoked on the API."
  type = map(object({
    schedule = string
    path     = string
  }))
  default = {
    "payment-reconciliation" = {
      schedule = "0 * * * *"
      path     = "/internal/jobs/payment-reconciliation"
    }
    "low-stock-alert" = {
      schedule = "0 6 * * *"
      path     = "/internal/jobs/low-stock"
    }
    "stale-order-cleanup" = {
      schedule = "0 3 * * *"
      path     = "/internal/jobs/stale-orders"
    }
  }
}

# Cloudflare ------------------------------------------------------------------
variable "cloudflare_api_token" {
  type      = string
  sensitive = true
}

variable "cloudflare_zone_id" {
  type = string
}

variable "public_base_domain" {
  type        = string
  description = "Base public domain under which public apps are derived, e.g. ecomsaas.example.com. The API will use api.<base>."
}

variable "infisical_project_id" {
  type        = string
  description = "Infisical project ID used by the runtime bootstrap."
}

variable "infisical_environment" {
  type        = string
  default     = "demo"
  description = "Infisical environment slug used by the runtime bootstrap."
}

variable "infisical_secret_path" {
  type        = string
  default     = "/"
  description = "Infisical secret path loaded at runtime."
}

variable "infisical_site_url" {
  type        = string
  default     = ""
  description = "Optional Infisical site URL for self-hosted or non-default API endpoints."
}

# Non-secret env passthrough for both api and worker.
variable "shared_env" {
  type    = map(string)
  default = {}
}
