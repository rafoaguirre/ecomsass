provider "google" {
  project = var.project_id
  region  = var.region
}

provider "cloudflare" {
  api_token = var.cloudflare_api_token
}

data "terraform_remote_state" "access" {
  backend = "remote"
  config = {
    organization = "rafoaguirre"
    workspaces = {
      name = "ecomsaas-gcp-access-demo"
    }
  }
}

data "terraform_remote_state" "data" {
  backend = "remote"
  config = {
    organization = "rafoaguirre"
    workspaces = {
      name = "ecomsaas-gcp-data-demo"
    }
  }
}

locals {
  registry_url      = data.terraform_remote_state.data.outputs.registry_url
  bootstrap         = data.terraform_remote_state.data.outputs.bootstrap_secret_names
  api_public_domain = "api.${var.public_base_domain}"

  api_image = "${local.registry_url}/api:${var.api_image_tag}"

  api_sa       = data.terraform_remote_state.access.outputs.api_runtime_service_account_email
  scheduler_sa = data.terraform_remote_state.access.outputs.scheduler_invoker_service_account_email

  runtime_env = merge(
    var.shared_env,
    {
      NODE_ENV                 = "production"
      ENVIRONMENT              = "demo"
      SECRETS_PROVIDER         = "infisical"
      INFISICAL_PROJECT_ID     = var.infisical_project_id
      INFISICAL_ENVIRONMENT    = var.infisical_environment
      INFISICAL_SECRET_PATH    = var.infisical_secret_path
      AUTOMATION_INVOKER_EMAIL = local.scheduler_sa
    },
    var.infisical_site_url != "" ? { INFISICAL_SITE_URL = var.infisical_site_url } : {}
  )
}

module "api" {
  source = "../../modules/cloud_run_service"

  project_id            = var.project_id
  location              = var.region
  name                  = "ecomsaas-api"
  image                 = local.api_image
  service_account_email = local.api_sa
  min_instances         = 0
  max_instances         = 2
  cpu                   = "1"
  memory                = "512Mi"
  container_port        = 3000
  allow_unauthenticated = true

  env = local.runtime_env

  secret_env = {
    INFISICAL_CLIENT_ID     = local.bootstrap["INFISICAL_CLIENT_ID"]
    INFISICAL_CLIENT_SECRET = local.bootstrap["INFISICAL_CLIENT_SECRET"]
  }
}

resource "google_cloud_run_v2_service_iam_member" "deployer_developer" {
  project  = var.project_id
  location = var.region
  name     = module.api.name
  role     = "roles/run.developer"
  member   = "serviceAccount:${data.terraform_remote_state.access.outputs.deployer_service_account_email}"
}

# Scheduler -> API HTTP triggers ---------------------------------------------
resource "google_cloud_scheduler_job" "jobs" {
  for_each = var.scheduler_jobs

  project   = var.project_id
  region    = var.region
  name      = "ecomsaas-${each.key}"
  schedule  = each.value.schedule
  time_zone = "UTC"

  http_target {
    http_method = "POST"
    uri         = "${module.api.url}${each.value.path}"

    oidc_token {
      service_account_email = local.scheduler_sa
      audience              = trimsuffix(module.api.url, "/")
    }
  }

  retry_config {
    retry_count          = 3
    min_backoff_duration = "30s"
    max_backoff_duration = "5m"
  }
}

resource "google_cloud_run_v2_service_iam_member" "scheduler_invoker" {
  project  = var.project_id
  location = var.region
  name     = module.api.name
  role     = "roles/run.invoker"
  member   = "serviceAccount:${local.scheduler_sa}"
}

# DNS -------------------------------------------------------------------------
module "dns" {
  source = "../../modules/cloudflare_dns"

  zone_id = var.cloudflare_zone_id
  records = [
    {
      name    = local.api_public_domain
      type    = "CNAME"
      value   = replace(replace(module.api.url, "https://", ""), "/", "")
      proxied = true
    },
  ]
}
