# Infra Status

This folder contains the infrastructure assets for EcomSaaS:

- `terraform/` — GCP demo and scale stacks, shared modules, and operator docs
- `scripts/` — bootstrap and operator helpers, including Terraform Cloud to GCP federation setup
- `docker/` — container build definitions used by infra workflows and deploy paths

## Current State

The infrastructure is split into two GCP compositions:

- `terraform/gcp/` is the low-cost demo path. It runs the API on Cloud Run, uses Cloud Scheduler for the three current automation jobs, avoids the always-on worker VM, and removes Redis from the deployed demo architecture.
- `terraform/gcp-scale/` is the higher-scale reference path. It adds a private worker VM, Memorystore Redis, Serverless VPC Access, Cloud NAT, HTTPS load balancing, Cloud Armor, observability, audit logging, project org policies, and optional Binary Authorization and Cloudflare origin mTLS.

Identity and access are now split more cleanly by responsibility:

- Terraform Cloud run identities are expected to be one service account per layer and one workload identity provider per workspace.
- The bootstrap helper in `scripts/bootstrap_tfc_gcp.sh` now requires an explicit `--role-profile` and rejects the shared union profiles unless `--allow-shared-role-profile` is passed for break-glass use.
- GitHub OIDC deployer service accounts are narrower than Terraform Cloud run identities. They only get repository-scoped Artifact Registry writer, `roles/run.developer` on the target Cloud Run service, and `roles/iam.serviceAccountUser` on the API runtime service account.
- Runtime identities keep secret access scoped to the exact bootstrap or Redis-auth secrets they need.

## Present Hardening Level

What is implemented now:

- Demo and scale stacks are separated so cost and security tradeoffs are visible rather than hidden behind one environment.
- Terraform Cloud dynamic credential bootstrap is explicit and safer than the earlier shared-account path.
- Scale ingress is materially hardened with Cloud Run internal load balancer ingress, Cloud Armor, HTTPS load balancing, and optional origin mTLS.
- Scale control-plane features such as Binary Authorization, org policies, audit logs, and monitoring are wired in Terraform.
- GitHub deployer identities no longer carry the broad Terraform-scale permissions that belong to Terraform Cloud run accounts.

What remains intentionally incomplete or opt-in:

- Binary Authorization is wired but should remain opt-in until CI signs and attests images end to end.
- Cloudflare Authenticated Origin Pull provisioning exists, but it still needs real environment apply-and-verify evidence.
- This repo has not yet been checked against live IAM state for drift after every manual bootstrap step.

## Next Steps

1. Apply the per-layer Terraform Cloud bootstrap path for every live demo and scale workspace so no workspace still uses a shared run identity.
2. Add CI image signing and attestation, then enable Binary Authorization in a real environment.
3. Apply and test the origin mTLS path in a non-production scale workspace and capture operator proof.
4. Run a live IAM audit in GCP and compare deployed bindings against Terraform and bootstrap intent.
5. Consider splitting GitHub image build and GitHub service deploy into separate identities if branch builds should continue while deployment stays main-only.

## Operator Notes

Start with `terraform/README.md` for the Terraform workspace layout, remote-state relationships, and bootstrap steps.

Treat `scripts/bootstrap_tfc_gcp.sh` as the operator entrypoint for Terraform Cloud to GCP federation. The safe steady-state path is one workspace, one provider, one run service account, one explicit role profile.
