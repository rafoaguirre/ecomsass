# Terraform — EcomSaaS

Two compositions live here, sharing a single `modules/` directory so changes can't drift between them.

## Stacks

| Stack        | Purpose                        | Target cost        | Notes                                                                                                                                                                                                                                                                                       |
| ------------ | ------------------------------ | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gcp/`       | Lightweight low-cost demo      | ≤ $20/month        | Single `demo` env. API on Cloud Run scale-to-zero, Cloud Scheduler for the three current cron-driven automation paths, no worker VM, and no Redis dependency in the deployed demo stack. Cloudflare DNS and Supabase remain external.                                                       |
| `gcp-scale/` | Portfolio production reference | Variable (per env) | Multi-env (`dev`/`stage`/`prod`). API on Cloud Run, worker on a sized Compute Engine VM, Cloud Scheduler for cron, Cloudflare DNS, Redis-backed queueing/caching, Infisical bootstrap via Secret Manager. Modeled after the AWS reference under `~/Dev/clayno/claynos/infra/terraform/aws`. |

## Layers

Each stack uses three layers (mirrors the claynos AWS layout):

1. **`access/`** — APIs enabled, service accounts (deployer, api runtime, worker runtime, scheduler), IAM bindings, GitHub OIDC Workload Identity Federation.
2. **`data/`** — Stateful primitives: Artifact Registry, Secret Manager bootstrap secrets.
3. **`deployments/`** — Cloud Run API services, optional worker VMs, Cloud Scheduler jobs, Cloudflare DNS records.

## State & secrets

- State lives in **Terraform Cloud** (org `rafoaguirre`).
- Workspaces use **Terraform 1.5.5-compatible key-only tags**.
- `gcp/` pins `["ecomsaas", "stack:gcp", "layer:<...>", "env:demo"]` directly in each backend file.
- `gcp-scale/` pins `["ecomsaas", "stack:gcp-scale", "layer:<...>"]`; keep separate Terraform Cloud workspaces per environment using the naming convention below because Terraform 1.5.5 allows only constant values in the `terraform` block.
- TFC variable sets supply only:
  - GCP project ID + region (or use TFC dynamic credentials via WIF — preferred).
  - Cloudflare API token (DNS edit scope on the zone only).
  - Infisical Universal Auth client ID/secret (bootstrap; everything else is fetched from Infisical at app boot).
- Real application secrets live in **Infisical** for both stacks; Secret Manager stores only the bootstrap machine identity used to reach Infisical.

## Workspace naming convention

`ecomsaas-<stack>-<layer>-<env>` — e.g. `ecomsaas-gcp-deployments-demo`, `ecomsaas-gcp-scale-data-prod`.

## Terraform Cloud bootstrap

For CLI-driven remote runs in Terraform Cloud, configure each workspace before the first real `plan`:

- Set **Terraform Version** to `1.5.5` so the remote runner matches the repo constraint.
- Set **Terraform Working Directory** to the exact layer path, for example `infra/terraform/gcp/access` or `infra/terraform/gcp-scale/deployments`.
  This repo keeps shared local modules under `infra/terraform/modules`, so a workspace without a working directory will upload too little content and fail with `Unreadable module directory` for `../../modules/...`.
- Keep **Execution Mode** on `Remote` if Terraform Cloud should run plans/applies; use `Local` only if you want local CLI execution with Terraform Cloud state storage.
- Add the layer's required Terraform variables and provider credentials in the workspace or an attached variable set. For example, `gcp/access` needs `project_id` and `github_repository` as Terraform variables, plus GCP provider credentials as workspace environment variables or dynamic credentials.

### `gcp` workspace checklist

Use these three workspaces for the demo stack:

| Workspace                       | Working directory                 | Required Terraform variables                                                     | Required environment variables      | Remote state sharing                                                     |
| ------------------------------- | --------------------------------- | -------------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------ |
| `ecomsaas-gcp-access-demo`      | `infra/terraform/gcp/access`      | `project_id`, `github_repository`                                                | GCP auth only                       | Share with `ecomsaas-gcp-deployments-demo`                               |
| `ecomsaas-gcp-data-demo`        | `infra/terraform/gcp/data`        | `project_id`, `infisical_client_id`, `infisical_client_secret`                   | GCP auth only                       | Needs access workspace state; share with `ecomsaas-gcp-deployments-demo` |
| `ecomsaas-gcp-deployments-demo` | `infra/terraform/gcp/deployments` | `project_id`, `cloudflare_zone_id`, `public_base_domain`, `infisical_project_id` | GCP auth and `cloudflare_api_token` | None                                                                     |

Optional Terraform variables:

- `region` if not `us-central1`
- `github_allowed_refs` if GitHub OIDC should trust refs other than `refs/heads/main`
- `github_allowed_workflow_refs` if GitHub OIDC should trust workflow files other than the default dedicated path `.github/workflows/deploy.yml@refs/heads/main`
- `zone` in `gcp/deployments` is retained only for workspace compatibility after the low-idle redesign
- `api_image_tag` if not `latest`
- `worker_image_tag` remains relevant for `gcp-scale`; the demo `gcp/deployments` layer no longer deploys a worker image
- `infisical_environment`, `infisical_secret_path`, and `infisical_site_url` in `gcp/deployments` if you are not using the defaults
- `shared_env` in `gcp/deployments` if you want extra non-secret runtime environment variables

Hostname convention:

- `gcp/deployments` and `gcp-scale/deployments` now derive the API hostname as `api.<public_base_domain>`.
- Example: `public_base_domain = "ecomsaas.example.com"` produces `api.ecomsaas.example.com`.

### Terraform Cloud dynamic credentials for GCP

Recommended path: use Terraform Cloud dynamic credentials instead of `GOOGLE_CREDENTIALS`.

Important constraints for this repo:

- The current Terraform code provisions **GitHub Actions OIDC** in `gcp/access`; it does **not** bootstrap Terraform Cloud's own GCP federation.
- That means Terraform Cloud dynamic credentials need a one-time bootstrap outside this stack, either in the GCP console or with `gcloud`, before the first remote run can work without a static service account key.
- Do **not** set `GOOGLE_CREDENTIALS` or `GOOGLE_APPLICATION_CREDENTIALS` in the workspace if you use dynamic credentials.
- Safest pattern: use a **dedicated Terraform Cloud bootstrap pool/provider** plus **separate run service accounts per layer**. Do not reuse a single high-privilege service account across `access`, `data`, and `deployments`.
- Runtime identities should get `roles/secretmanager.secretAccessor` only on the two Infisical bootstrap secrets, not at project scope.
- If a worker VM is enabled in a higher-cost environment, keep it on a dedicated custom VPC/subnet with **no ingress rules by default** and `enable_iap_ssh=false` unless you explicitly need SSH via Google IAP.

One-time GCP bootstrap for Terraform Cloud:

1. Create a Workload Identity Pool for Terraform Cloud.
2. Create an OIDC provider in that pool with issuer `https://app.terraform.io`.
3. Set attribute mapping at minimum to `google.subject=assertion.sub`.
4. Add extra mappings for safer policy conditions:
   `attribute.tfc_org=assertion.terraform_organization_name`
   `attribute.tfc_workspace=assertion.terraform_workspace_name`
   `attribute.tfc_run_phase=assertion.terraform_run_phase`
5. Restrict the provider with an **exact workspace allowlist**, for example:
   `assertion.terraform_organization_name == "rafoaguirre" && assertion.terraform_workspace_name in ["ecomsaas-gcp-access-demo", "ecomsaas-gcp-data-demo", "ecomsaas-gcp-deployments-demo"] && assertion.terraform_run_phase in ["plan", "apply"]`
6. Create **one Terraform Cloud run service account per layer** instead of one shared bootstrap account, for example:
   `tfc-gcp-access-demo@<project>.iam.gserviceaccount.com`
   `tfc-gcp-data-demo@<project>.iam.gserviceaccount.com`
   `tfc-gcp-deployments-demo@<project>.iam.gserviceaccount.com`
7. Grant the Workload Identity principal `roles/iam.workloadIdentityUser` on only the matching layer service account.
8. Grant each service account only the roles needed by that layer.

Suggested layer-specific service-account roles for the `gcp` demo stack:

- `ecomsaas-gcp-access-demo`
  `roles/serviceusage.serviceUsageAdmin`
  `roles/iam.serviceAccountAdmin`
  `roles/iam.serviceAccountIamAdmin`
  `roles/resourcemanager.projectIamAdmin`
  `roles/iam.workloadIdentityPoolAdmin`
- `ecomsaas-gcp-data-demo`
  `roles/artifactregistry.admin`
  `roles/secretmanager.admin`
- `ecomsaas-gcp-deployments-demo`
  `roles/run.admin`
  `roles/cloudscheduler.admin`
  `roles/iam.serviceAccountUser`

If possible, keep these Terraform Cloud bootstrap identities in a **separate bootstrap project or workspace boundary** from the application runtime identities so the run path cannot rewrite its own trust root.

Terraform Cloud workspace environment variables for dynamic credentials:

- `TFC_GCP_PROVIDER_AUTH=true`
- `TFC_GCP_PRINCIPAL_TYPE=service_account`
- `TFC_GCP_WORKLOAD_PROVIDER_NAME=projects/<project-number>/locations/global/workloadIdentityPools/<pool-id>/providers/<provider-id>`
- `TFC_GCP_RUN_SERVICE_ACCOUNT_EMAIL=<layer-specific-run-service-account-email>`

Operator helper:

- To bootstrap the Terraform Cloud pool/provider, run service account, workspace bindings, and baseline project roles with `gcloud`, use `infra/scripts/bootstrap_tfc_gcp.sh`.
- Example for the demo access workspace:
  `infra/scripts/bootstrap_tfc_gcp.sh --service-account-email tfc-gcp-access-demo@<project-id>.iam.gserviceaccount.com --role-profile demo-access --workspace ecomsaas-gcp-access-demo`
- Example for the demo data workspace:
  `infra/scripts/bootstrap_tfc_gcp.sh --service-account-email tfc-gcp-data-demo@<project-id>.iam.gserviceaccount.com --role-profile demo-data --workspace ecomsaas-gcp-data-demo`
- Example for the demo deployments workspace:
  `infra/scripts/bootstrap_tfc_gcp.sh --service-account-email tfc-gcp-deployments-demo@<project-id>.iam.gserviceaccount.com --role-profile demo-deployments --workspace ecomsaas-gcp-deployments-demo`
- Example for a scale deployments workspace:
  `infra/scripts/bootstrap_tfc_gcp.sh --service-account-email tfc-gcp-scale-deployments-prod@<project-id>.iam.gserviceaccount.com --role-profile scale-deployments --workspace ecomsaas-gcp-scale-deployments-prod`
- The script no longer assumes default workspace names or default role profiles. Pass the exact Terraform Cloud workspace name(s) and an explicit `--role-profile` every time.
- `demo-shared` and `scale-shared` still exist for break-glass migration work, but the helper now rejects them unless you also pass `--allow-shared-role-profile`.
- By default the script derives one provider per workspace and refuses to rewrite an existing provider's workspace condition unless you pass `--allow-provider-update`.
- The script prints the exact `TFC_GCP_*` workspace environment variables to paste back into Terraform Cloud.

GitHub deployer identity scope:

- The GitHub OIDC deployer service account is intentionally narrower than the Terraform Cloud run identities.
- It now receives repository-scoped Artifact Registry writer on the image repository, `roles/run.developer` on the target Cloud Run service, and `roles/iam.serviceAccountUser` on the API runtime service account only.
- Infra changes such as Cloud Scheduler, Secret Manager admin, Redis, networking, load balancer, org policy, mTLS, and Binary Authorization stay with the Terraform Cloud run identities, not the GitHub image deployer.

Scale deployment security toggles:

- `gcp-scale/deployments` can now provision Cloudflare Authenticated Origin Pull trust directly in GCP when `enable_mtls=true` and `cloudflare_aop_root_ca_pem` is supplied. If you already manage the trust policy outside Terraform, pass `server_tls_policy_id` instead.
- `gcp-scale/deployments` can wire Binary Authorization when `enable_binary_authorization=true`, but this remains intentionally opt-in until CI publishes real attestations for the deployed images. Do not enable it by default unless the signer key inputs and attestation flow are already in place.

Optional split-role variables if you want a stricter plan/apply split later:

- `TFC_GCP_PLAN_SERVICE_ACCOUNT_EMAIL=<plan-service-account-email>`
- `TFC_GCP_APPLY_SERVICE_ACCOUNT_EMAIL=<apply-service-account-email>`

### Layer-by-layer review before rerunning `plan`

`ecomsaas-gcp-access-demo`

- Terraform version: `1.5.5`
- Execution mode: `Remote`
- Working directory: `infra/terraform/gcp/access`
- Terraform variables: `project_id`, `github_repository`
- Environment variables: the Terraform Cloud dynamic-credentials variables above, with a run service account dedicated to this workspace
- Expected outputs after apply: deployer SA, api runtime SA, worker runtime SA, scheduler invoker SA, GitHub workload identity provider name
- Do not expect any remote state inputs here

`ecomsaas-gcp-data-demo`

- Terraform version: `1.5.5`
- Execution mode: `Remote`
- Working directory: `infra/terraform/gcp/data`
- Terraform variables: `project_id`, `infisical_client_id`, `infisical_client_secret`
- Environment variables: the same Terraform Cloud dynamic-credentials variables above, with a run service account dedicated to this workspace
- Remote state access needed:
  `ecomsaas-gcp-access-demo` must share state with this workspace so the data layer can grant Artifact Registry writer on the repo to the GitHub deployer service account
- Expected outputs after apply: `registry_url`, `bootstrap_secret_names`, `bootstrap_secret_resource_ids`

`ecomsaas-gcp-deployments-demo`

- Terraform version: `1.5.5`
- Execution mode: `Remote`
- Working directory: `infra/terraform/gcp/deployments`
- Terraform variables: `project_id`, `cloudflare_zone_id`, `public_base_domain`, `infisical_project_id`
- Sensitive environment variables: `cloudflare_api_token` plus the Terraform Cloud dynamic-credentials variables above, with a run service account dedicated to this workspace
- Remote state access needed:
  `ecomsaas-gcp-access-demo` must share state with this workspace
  `ecomsaas-gcp-data-demo` must share state with this workspace
- Expected outputs after apply: `api_url`, `api_public_domain`, `scheduled_jobs`

## CI

- `.github/workflows/infra-lint.yml` — `terraform fmt -check` and per-layer `terraform validate` (no backend). Runs on every PR touching `infra/terraform/**`.
- `.github/workflows/infracost.yml` — Infracost diff posted as PR comment. Requires `INFRACOST_API_KEY` repo secret.

## Low-cost guardrails (`gcp/`)

| Resource          | Free tier                                              | This stack                                                                                   |
| ----------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Cloud Run         | 2M requests / 360k GB-s / 180k vCPU-s, 1 GiB NA egress | API scale-to-zero, max 2 instances, 512 MiB                                                  |
| Cloud Scheduler   | 3 jobs / billing account                               | 3 cron-driven automation jobs (payment reconciliation, low-stock alert, stale-order cleanup) |
| Artifact Registry | 0.5 GB                                                 | `keep_recent_versions = 3`, untagged purged after 7 days                                     |
| Secret Manager    | 6 versions + 10k accesses                              | Only Infisical bootstrap creds                                                               |
| Cloudflare DNS    | Free (1 zone)                                          | Used for the public hostname                                                                 |
| Supabase          | Free tier                                              | External; not provisioned by Terraform                                                       |

The demo stack no longer keeps an always-on worker VM or attached external IPv4. Its fixed cost floor is now materially lower, with Cloud Run scale-to-zero plus the current Cloud Scheduler free-tier allowance covering the three implemented cron-driven jobs. DNS still uses Cloudflare CNAME-flattening to the Cloud Run URL.

Implemented direction: keep Redis in `gcp-scale/` as the scalable reference architecture, while the deployed demo `gcp/` stack now runs without Redis and without the always-on worker VM.

## Billing guardrail (`gcp/`)

The current Terraform compositions are project-scoped. GCP billing budgets are billing-account-scoped, so keep the demo budget as a manual control in the billing console or manage it in a separate bootstrap Terraform stack instead of forcing it into these per-project layers.

Recommended demo budget configuration:

| Setting                    | Recommended value                                                                                               |
| -------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Budget scope               | Demo project only                                                                                               |
| Budget amount              | `$20/month`                                                                                                     |
| Threshold alerts           | `50%`, `80%`, `100%` actual spend and `80%` forecast spend                                                      |
| Notification targets       | Billing admins plus the owner email or shared ops alias                                                         |
| First investigation points | Cloud Scheduler job count drift beyond the free tier, Artifact Registry growth, Cloud Run egress, log ingestion |

Important constraint: GCP budgets are alerting controls, not automatic kill switches. If you need a true hard stop, keep the budget alerts and add an operator runbook that disables billing on the demo project when the budget is breached.
