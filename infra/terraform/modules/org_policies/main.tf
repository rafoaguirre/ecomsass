terraform {
  required_version = "~> 1.5.5"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 5.0"
    }
  }
}

# CIS-aligned project-level org policy baseline. Applied at project scope so
# the module is safe to use without org-level admin permissions.

variable "project_id" { type = string }

variable "boolean_constraints" {
  type        = map(bool)
  description = "Boolean org policies. true = enforce, false = explicitly disable."
  default = {
    "iam.disableServiceAccountKeyCreation" = true
    "iam.disableServiceAccountKeyUpload"   = true
    "compute.requireOsLogin"               = true
    "compute.skipDefaultNetworkCreation"   = true
    "compute.disableSerialPortAccess"      = true
    "storage.uniformBucketLevelAccess"     = true
    "storage.publicAccessPrevention"       = true
    "sql.restrictPublicIp"                 = true
  }
}

resource "google_project_organization_policy" "boolean" {
  for_each = var.boolean_constraints

  project    = var.project_id
  constraint = startswith(each.key, "constraints/") ? each.key : "constraints/${each.key}"

  boolean_policy {
    enforced = each.value
  }
}
