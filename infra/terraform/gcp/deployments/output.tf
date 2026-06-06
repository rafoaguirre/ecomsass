output "api_url" {
  value = module.api.url
}

output "api_public_domain" {
  value = local.api_public_domain
}

output "worker_instance" {
  value       = null
  description = "Demo stack no longer deploys a worker VM after the low-idle redesign."
}

output "scheduled_jobs" {
  value = [for j in google_cloud_scheduler_job.jobs : j.name]
}
