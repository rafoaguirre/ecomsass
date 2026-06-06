variable "project_id" {
  type = string
}

variable "region" {
  type    = string
  default = "us-central1"
}

# Bootstrap-only secrets. Real app secrets live in Infisical; these enable the
# runtime to authenticate to Infisical at boot.
variable "infisical_client_id" {
  type      = string
  sensitive = true
}

variable "infisical_client_secret" {
  type      = string
  sensitive = true
}
