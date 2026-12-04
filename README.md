# EcomSaaS

A modern, scalable multi-tenant e-commerce platform enabling vendors to create and manage online stores with Stripe payments, clean architecture, and a pluggable payment gateway designed for future crypto integration.

> **Portfolio Project**: This project demonstrates modern full-stack development practices, clean architecture, monorepo organization, and integration of production technologies including TypeScript, NestJS, Next.js, Supabase, and Stripe.

> **🤖 AI-Assisted Development**: Generative AI tools were used to accelerate drafting and iteration, but architecture, implementation decisions, and final code quality remain developer-owned, reviewed, and tested.

> **⚠️ Security Status**: This is an actively developed portfolio project. Core application security controls are in place, but production hardening is still in progress. Formal compliance work, exhaustive penetration testing, and additional operational safeguards remain on the roadmap before any production deployment.

## 🧭 What This Project Demonstrates

- A production-oriented TypeScript monorepo spanning API, worker, storefront, vendor dashboard, and shared packages
- Clean Architecture boundaries with reusable domain, application, infrastructure, contracts, validation, and UI layers
- End-to-end commerce workflows including authentication, catalog management, checkout, Stripe payments, order handling, and vendor operations
- Practical platform concerns such as queue-backed background work, Redis integration, health checks, shared tooling, and progressive observability planning
- A roadmap that intentionally extends into AI-assisted operations, storefront tooling, analytics, and production readiness work

## 🏛️ Architecture At a Glance

```mermaid
flowchart LR
	Vendor[Vendor App\nNext.js] --> Api[NestJS API]
	Storefront[Storefront App\nNext.js] --> Api
	Worker[Background Worker\nNode.js + BullMQ] --> Redis[Redis / BullMQ]
	Api --> Redis
	Api --> AppLayer[Application + Domain Packages]
	Worker --> AppLayer
	Api --> Supabase[Supabase]
	Api --> Stripe[Stripe]
```

## 📚 Documentation

- **[Architecture Overview](docs/ARCHITECTURE.md)** - System design, technology stack, and architectural decisions
- **[Implementation Plan](docs/IMPLEMENTATION_PLAN.md)** - Detailed phased development roadmap
- **[Technical Decisions](docs/DECISIONS.md)** - Quick reference for all key technical decisions
- **[Stripe Setup](docs/STRIPE_SETUP.md)** - Stripe integration, webhook setup, and local testing
- **[Commit Guide](docs/COMMIT_GUIDE.md)** - Commit message conventions and guidelines
- **[TypeScript Config Examples](docs/TSCONFIG_EXAMPLES.md)** - Package configuration patterns
- **[Security Policy](SECURITY.md)** - Vulnerability reporting and security practices

## ✨ Key Features

- **Multi-Tenant Stores**: Vendors create branded stores accessible via subdomains
- **Marketplace**: Central discovery platform for all vendor stores
- **Multi-Vendor Cart**: Customers shop from multiple stores in one transaction
- **Stripe Payments**: Payment processing with provider-neutral gateway abstraction
- **Clean Architecture**: Shared domain and application layers with ports & adapters
- **Security Hardening**: Auth guards, ownership verification, body size limits, config validation
- **Experimental Blockchain Scaffold**: Foundry scaffold and pluggable `PaymentGateway` port remain available for future crypto exploration

## 📋 What's Implemented

> See [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) for the full roadmap with deliverable checklists.

### ✅ Complete

| Phase                         | Description                                         | Highlights                                                                                                                                                                                                                       |
| ----------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **0 — Foundation**            | Shared packages, domain models, infrastructure      | DDD entities (Store, Product, Order, Subscription), value objects (Money, Address), 280+ domain tests, shared validation (Zod), infrastructure adapters (cache, queue, storage, logger), shared UI library (shadcn + Tailwind)   |
| **1 — API Foundation**        | NestJS API with Supabase auth & database            | Supabase JWT auth, repository pattern, service-role Supabase access, stores slug endpoint, e2e test framework                                                                                                                    |
| **2 — Core Backend**          | Full CRUD APIs for stores, products, users, vendors | Store management, product catalog, user/vendor management, search & filtering, S3 storage adapter, security hardening (CORS, Helmet, rate limiting)                                                                              |
| **3 — Frontend Auth**         | Supabase SSR auth for both frontends                | Login/register (vendor + storefront), session middleware, API client with token injection, shared UI components wired in                                                                                                         |
| **4 — Vendor Dashboard**      | Full vendor management experience                   | 2-step onboarding wizard, dashboard with stats, product CRUD (create/edit/delete), store settings (general/contact/address), shared TagInput component                                                                           |
| **5 — Marketplace**           | Storefront discovery and shopping                   | Store listing & detail pages, product catalog with search, product detail, multi-vendor cart with Zustand                                                                                                                        |
| **6 — Orders & Payments**     | Checkout flow with Stripe                           | Multi-step checkout (review → shipping → payment), Stripe PaymentIntent integration, order placement & confirmation via webhooks, order management API, atomic order persistence                                                 |
| **7.0 — Package Audit**       | Dependency and build health                         | Audit all workspace packages, fix version mismatches, ensure clean builds                                                                                                                                                        |
| **7.1 — Code Quality**        | Standards compliance and hardening                  | OwnershipVerifier extraction, payment provider abstraction (web3 prep), durable webhook idempotency, atomic stock reservation, shared `@ecomsaas/api-client`, onboarding API routing, security hardening, config hygiene         |
| **7.2 — Redis + BullMQ**      | Production queue/cache infrastructure               | RedisCache (ioredis) + BullMQQueue adapters, Docker Compose with Redis, Bull Board admin UI with Basic Auth, health check with Redis status, graceful in-memory fallback                                                         |
| **7.3 — Email Notifications** | Email infrastructure & notifications                | EmailSender port, Resend + Console adapters, HTML templates (order confirmation, status update), BullMQ job handlers, durable notification-delivery idempotency, EmailModule with graceful fallback                              |
| **7.4 — Background Worker**   | Worker process and scheduled job plumbing           | Standalone Node.js worker, BullMQ consumers, explicit `consumer`/`scheduler` runtime modes, graceful shutdown, Docker Compose service, and all three scheduled processors now run end-to-end through application-layer use cases |

### 🔜 Selected Next Priorities

These are the next highest-value roadmap slices for the portfolio narrative. They are priority-based, not listed in strict phase-number order. See [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) for the full phased sequence, including Phases 9 and 10.

| Phase                               | Description                                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------------------------------ |
| **10.5 — Low-Idle Worker Redesign** | Finish the worker split and keep the BullMQ consumer optional by environment                     |
| **8 — AI Vendor Copilot**           | Safe tool-driven assistant for store management, drafting, and approved actions                  |
| **11.1 — New Relic Foundation**     | Parallel track: core traces, browser monitoring, worker instrumentation, and operator dashboards |

## 🚧 Current Limitations / Next Steps

- Background worker automation is implemented, but deployment/runtime validation is still thinner than the code and Terraform shape suggest.
- The AI vendor copilot, analytics flows, and observability expansion are planned roadmap items rather than finished product surfaces.
- Infrastructure automation exists for both low-cost and scale-oriented GCP reference paths, but it still needs deeper deployment proof, environment hardening, and production-operations maturity.
- The platform is suitable for portfolio review and architectural discussion, but it is not yet represented as production-audited software.

## 🏗️ Architecture

This monorepo contains multiple applications and shared packages following clean architecture principles.

### Workspace Structure

```
ecomsaas/
├── backends/
│   ├── api/           # Main NestJS API
│   └── worker/        # Background scheduler and queue consumer
├── clients/
│   ├── storefront/    # Customer storefront and marketplace
│   └── vendor/        # Vendor dashboard
├── packages/
│   ├── api-client/    # Shared HTTP client factory
│   ├── application/   # Use cases and port interfaces
│   ├── contracts/     # DTOs and API protocol types
│   ├── domain/        # Core entities, value objects, enums
│   ├── infrastructure/# Shared infra adapters
│   ├── ui/            # Shared UI components and design tokens
│   └── validation/    # Shared Zod schemas
├── blockchain/
│   └── contracts/     # Solidity smart contracts
├── supabase/          # Local Supabase config and SQL migrations
├── docs/              # Architecture, planning, and setup docs
├── scripts/           # Build and utility scripts
├── test/              # Shared test assets/helpers
└── infra/             # Docker, scripts, and Terraform reference deployments/modules
```

## 🚀 Getting Started

### Prerequisites

- **Node.js**: v24.10.0 (see `.nvmrc`)
- **pnpm**: 10.24.0+
- **Supabase CLI**: For local database or migration management — [install guide](https://supabase.com/docs/guides/cli/getting-started)
- **Stripe CLI** _(optional)_: For testing webhooks locally — `brew install stripe/stripe-cli/stripe`
- **Foundry** _(optional)_: For smart contract development — [install guide](https://book.getfoundry.sh/getting-started/installation)
- **Docker** _(optional)_: For running Redis locally — [install guide](https://docs.docker.com/get-docker/)

### Installation

```bash
# Use the correct Node version
nvm use

# Install dependencies
pnpm install

# Install Foundry dependencies (only needed for smart contract work)
cd blockchain/contracts && forge install && cd ../..

# Build all packages
pnpm build
```

### Local Infrastructure (Optional)

Start the current local infrastructure stack, which provisions Redis and the standalone worker. The API and frontends still run via `pnpm dev`:

```bash
docker compose up -d
```

**Portainer deployment** uses the API, persistent worker, and authenticated Redis on your existing host. Build and test the actual image startup with `scripts/ops/build-ecomsaas-images.sh`. For Compose CLI, copy `portainer.env.example` to `portainer.env`, configure credentials and the published tag, then run `docker compose --env-file portainer.env -f docker-compose.ecomsaas.local.yml up -d`. For Portainer Git or upload deployment, enter those same variables in the stack UI. Each service receives an explicit subset of variables from Compose. The Docker host must reach the configured registry. See [deployment profiles and costs](./infra/terraform/README.md#deployment-profiles-and-costs).

### Environment Setup

Copy each `.env.example` and fill in your values:

```bash
# API server
cp backends/api/.env.example backends/api/.env

# Storefront client
cp clients/storefront/.env.example clients/storefront/.env.local

# Vendor dashboard (optional — only if working on vendor features)
cp clients/vendor/.env.example clients/vendor/.env.local
```

**Where to get the values:**

| Variable                                                         | Source                                                                                                |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase project → Settings → API                                                                     |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`      | Same as above (public-safe keys)                                                                      |
| `STRIPE_SECRET_KEY`                                              | [Stripe Dashboard → API keys](https://dashboard.stripe.com/test/apikeys) — Secret key (`sk_test_...`) |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`                             | Same page — Publishable key (`pk_test_...`)                                                           |
| `STRIPE_WEBHOOK_SECRET`                                          | Output of `stripe listen` CLI command (`whsec_...`)                                                   |

### Database Setup

```bash
# Apply all migrations to your Supabase database
npx supabase db push
```

Apply all recovery migrations dated `20261204` before the matching backend images.
The notification upgrade preserves the original boolean RPC for running older
clients and introduces `claim_notification_delivery_v2` for fenced consumers.
Environments that applied the earlier JSON-returning version require a drained
consumer rollout. Rollback targets must use the original boolean or versioned-v2
notification contract. Earlier unversioned JSON-client images require a patched
image. Follow the [upgrade and rollback procedure](./infra/terraform/README.md#backend-upgrade-and-rollback).

### Running Services

```bash
# Start everything (API + storefront + vendor dashboard)
pnpm dev
```

Or run services individually:

```bash
pnpm --filter @ecomsaas/api dev        # API        → http://localhost:3000
pnpm --filter @ecomsaas/storefront dev # Storefront → http://localhost:3001
pnpm --filter @ecomsaas/vendor dev     # Vendor     → http://localhost:3002
```

### Stripe Webhooks (Local Dev)

To receive payment confirmations locally, run in a separate terminal:

```bash
stripe listen --forward-to localhost:3000/api/v1/webhooks/stripe
```

Copy the `whsec_...` secret it prints into `backends/api/.env` as `STRIPE_WEBHOOK_SECRET`.

### Verify Everything Works

```bash
# Health check
curl http://localhost:3000/health

# Run all checks
pnpm type-check && pnpm lint && pnpm test
```

## 📦 Development

### Common Commands

```bash
# Run all apps in development mode
pnpm dev

# Build all packages and apps
pnpm build

# Lint all code
pnpm lint

# Fix linting issues
pnpm lint:fix

# Format code with Prettier
pnpm format

# Check formatting
pnpm format:check

# Run tests
pnpm test
```

### Working with Workspaces

```bash
# Add a dependency to a specific workspace
pnpm --filter @ecomsaas/api add stripe

# Run a command in a specific workspace
pnpm --filter @ecomsaas/storefront dev

# Add a dev dependency to the root
pnpm add -D -w <package-name>
```

## 🔧 Technology Stack

- **Build System**: Turborepo for monorepo task orchestration
- **Package Manager**: pnpm with workspaces
- **Language**: TypeScript (with per-package configuration strategy)
- **Code Quality**: ESLint, Prettier, Husky, lint-staged
- **Commits**: Conventional Commits with commitlint

### TypeScript Strategy

The root `tsconfig.json` provides minimal base settings. Each package extends it and overrides for its needs:

- **Shared packages**: `module: "ESNext"`, `moduleResolution: "bundler"` (ESM-only)
- **Backend services**: Same ESM config with NestJS SWC compiler
- **Web applications**: `module: "ESNext"`, `moduleResolution: "bundler"` with Next.js
- **All packages**: Built with tsup (ESM output, DTS generation, sourcemaps)

See [docs/TSCONFIG_EXAMPLES.md](docs/TSCONFIG_EXAMPLES.md) for detailed examples.

## 📝 Contributing

### Commit Convention

This project uses [Conventional Commits](https://www.conventionalcommits.org/) with **required scopes**:

```bash
feat(api): add new payment gateway
fix(web): resolve checkout cart issue
docs(readme): update API documentation
chore(deps): upgrade dependencies
```

**Scopes are required** to help organize changes in this monorepo. See the complete guide: [docs/COMMIT_GUIDE.md](docs/COMMIT_GUIDE.md)

### Git Hooks

- **pre-commit**: Runs lint-staged (ESLint + Prettier on staged files)
- **commit-msg**: Validates commit messages follow conventional commits with scopes

## 📄 License

ISC License - This project is open source for learning and portfolio purposes.

The ISC license allows anyone to use, modify, and distribute this code freely, including for commercial purposes, with minimal restrictions. As the original author, I retain the right to use this codebase for any purpose, including private commercial ventures.

See the LICENSE file for full details.
