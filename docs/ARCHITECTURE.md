# EcomSaaS Architecture

> **Version:** 1.0.0  
> **Last Updated:** June 8, 2026  
> **Status:** Active development. Core commerce flows through Phase 7.4 are implemented, including payment reconciliation, low-stock alerts, stale-order cleanup, durable notification idempotency, and vendor operational alert preferences. The next roadmap priorities focus on the remaining low-idle worker split, AI workflows, storefront depth, analytics, and observability.

## Overview

EcomSaaS is a multi-tenant e-commerce platform that enables vendors to create and manage their own online stores with Stripe-backed checkout, clean architecture, and a pluggable payment gateway designed for future crypto integration.

## Core Features

### 1. Multi-Tenant Store Management

- Vendors register and create customized online stores
- Each store accessible via:
  - Subdomain routing: `{store-slug}.oursite.com`
  - Marketplace listing: Central discovery platform
- Store configuration via traditional forms and AI chat interface

### 2. Product & Subscription Management

- Product catalog management
- Subscription-based products
- Inventory tracking
- Order management
- Multi-vendor cart support in marketplace

### 3. User Roles & Access

**Vendors:**

- Manage own store
- Post products/subscriptions
- View analytics and orders
- Can shop on marketplace (purchases tagged as inventory)

**Customers:**

- Browse marketplace
- Shop from multiple vendors in single cart
- Order tracking
- Subscription management

### 4. Payment Processing

**Traditional Payments:**

- Stripe PaymentIntent checkout
- Webhook-driven order confirmation with durable replay protection
- Subscription billing remains planned

**Blockchain & Token Features (Exploratory):**

- Crypto payments via Polygon remain an exploratory extension, not an active near-term roadmap item
- Store fundraising through token issuance is parked behind current product and operational priorities
- Rewards concepts remain part of the long-term backlog rather than the active delivery path

### 5. AI-Powered Management (Planned)

- MCP server for vendor-AI chat interaction
- Natural language store configuration
- Automated assistance for common tasks

## System Architecture

### High-Level Components

```
┌─────────────────────────────────────────────────────────────────┐
│                         User Layer                               │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │   Vendor     │  │ Marketplace  │  │   Mobile     │          │
│  │   Web App    │  │   Web App    │  │   (Future)   │          │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘          │
└─────────┼──────────────────┼──────────────────┼──────────────────┘
          │                  │                  │
          └──────────────────┼──────────────────┘
                             │
┌─────────────────────────────────────────────────────────────────┐
│                      API Gateway / CDN                           │
│                   (Cloudflare / Nginx)                           │
└─────────────────────────┬───────────────────────────────────────┘
                          │
          ┌───────────────┼───────────────┐
          │               │               │
┌─────────▼─────┐  ┌──────▼──────┐  ┌────▼────────┐
│               │  │             │  │             │
│   Main API    │  │  MCP Server │  │  Background │
│  (NestJS)     │  │  (Planned)  │  │   Worker    │
│               │  │             │  │  (Jobs)     │
└───────┬───────┘  └──────┬──────┘  └────┬────────┘
        │                 │              │
        └─────────────────┼──────────────┘
                          │
        ┌─────────────────┼─────────────────┐
        │                 │                 │
┌───────▼────────┐ ┌──────▼──────┐ ┌───────▼────────┐
│                │ │             │ │                │
│   Supabase     │ │   Redis     │ │   Message      │
│   (Auth+DB)    │ │  (Cache+    │ │   Queue        │
│                │ │   Queue)    │ │  (BullMQ)      │
└────────────────┘ └─────────────┘ └────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                    External Services                             │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │    Stripe    │  │   Polygon    │  │   Supabase   │          │
│  │   Payments   │  │  Blockchain  │  │   Storage    │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
└─────────────────────────────────────────────────────────────────┘
```

### Technology Stack

#### **Frontend Applications**

- **Framework:** Next.js 15+ (App Router)
- **Language:** TypeScript
- **Styling:** Tailwind CSS + shadcn/ui
- **State Management:** Zustand / TanStack Query
- **Forms:** React Hook Form + Zod validation
- **Build:** Turbo (monorepo orchestration)

#### **Backend Services**

- **Main API:** NestJS (TypeScript)
- **MCP Server:** Planned, not yet present in the repository
- **Background Worker:** Node.js / TypeScript
- **API Documentation:** Swagger / OpenAPI
- **Testing:** Vitest

#### **Data Layer**

- **Primary Database:** Supabase (PostgreSQL)
- **Authentication:** Supabase Auth
- **Caching:** Redis (catalogues, frequently accessed data)
- **Message Queue:** BullMQ (Redis-based, priority queuing, cloud-agnostic)
- **File Storage:**
  - Production: Supabase Storage / GCP Cloud Storage / AWS S3
  - Local Development: MinIO (S3-compatible Docker container)

#### **Payments & Blockchain**

- **Payments:** Stripe today; Stripe Connect remains deferred
- **Blockchain:** Polygon (MATIC) — exploratory backlog only
- **Smart Contracts:** Solidity / Foundry scaffold retained for future work
- **Web3 Integration:** ethers.js / wagmi when the parked blockchain track is reactivated

#### **Infrastructure**

- **Cloud Provider:** GCP Terraform reference deployments (`infra/terraform/gcp` and `gcp-scale`)
- **Edge / DNS:** Cloudflare modules are available in Terraform
- **CI/CD:** GitHub Actions
- **Secret Scanning:** Gitleaks in CI (`secret-scan` job + `.gitleaks.toml`)
- **Containers:** Docker
- **Runtime Shapes:** Cloud Run + Cloud Scheduler for the demo path, Cloud Run + Redis + worker VM for the scale reference path

## Clean Architecture Implementation

This project follows Clean Architecture principles with clear separation between layers:

### Architectural Layers

```
┌─────────────────────────────────────────────────────────────┐
│                    Presentation Layer                        │
│  (UI, API Controllers, Routes, Components)                   │
│  - frameworks/web/         (Next.js apps)                    │
│  - frameworks/api/         (NestJS controllers)              │
└─────────────────────┬───────────────────────────────────────┘
                      │ Depends on ↓
┌─────────────────────▼───────────────────────────────────────┐
│                   Application Layer                          │
│  (Use Cases, Business Rules, Orchestration)                  │
│  - packages/application/   (Shared use cases)                │
│  - GetOrders, CreateStore, ProcessPayment                    │
└─────────────────────┬───────────────────────────────────────┘
                      │ Depends on ↓
┌─────────────────────▼───────────────────────────────────────┐
│                    Domain Layer                              │
│  (Entities, Value Objects, Business Logic)                   │
│  - packages/domain/        (Shared domain models)            │
│  - User, Order, Product, Store, Payment                      │
└─────────────────────┬───────────────────────────────────────┘
                      │ Implemented by ↑
┌─────────────────────▼───────────────────────────────────────┐
│                 Infrastructure Layer                         │
│  (External Services, DB, APIs, File System)                  │
│  - Each app has its own infrastructure                       │
│  - Database repos, HTTP clients, Email services              │
└─────────────────────────────────────────────────────────────┘
```

### Dependency Rule

- Inner layers **NEVER** depend on outer layers
- Domain layer is completely independent (pure business logic)
- Application layer depends only on domain
- Infrastructure implements interfaces defined in inner layers
- Presentation layer orchestrates everything
- ID generation is treated as an infrastructure concern and consumed in use cases via
  injected ports (Phase 0.7 extraction target)

### Shared vs App-Specific Code

**Shared Packages:**

- `packages/domain/` - Core domain layer: entities, value objects, enums (zero dependencies)
- `packages/contracts/` - API contracts, DTOs, shared protocol types (depends on domain)
- `packages/application/` - Business use cases (depends on domain)
- `packages/api-client/` - Shared HTTP client factory for frontend apps
- `packages/utils/` - Pure utility functions _(planned)_
- `packages/config/` - Shared configuration _(planned)_
- `packages/validation/` - Shared validation schemas (Zod)
- `packages/ui/` - Shared UI tokens, core style contracts, and platform adapters (`web`, `native`)
- `packages/infrastructure/` - Shared infra utilities

**App-Specific:**

- Infrastructure implementations differ per app:
  - API: Direct database access
  - Frontend: API HTTP calls
  - Worker: Queue consumers
- Each app implements its own infrastructure layer

## Monorepo Structure

```
ecomsaas/
├── backends/
│   ├── api/                    # Main NestJS API
│   └── worker/                 # Background job processor
├── clients/
│   ├── vendor/                 # Vendor management app (Next.js)
│   └── storefront/             # Customer storefront + marketplace (Next.js)
├── blockchain/
│   └── contracts/              # Solidity smart contracts
├── packages/
│   ├── domain/                 # Core domain layer (entities, value objects, enums)
│   ├── contracts/              # API contracts, DTOs, shared protocol types
│   ├── application/            # Shared use cases
│   ├── api-client/             # Shared HTTP client factory
│   ├── ui/                     # Shared UI tokens and adapters (web/native)
│   ├── validation/             # Shared validation schemas — Zod
│   └── infrastructure/         # Shared infra utilities
├── supabase/                   # Migrations and local Supabase config
├── infra/                      # Docker, scripts, and Terraform reference deployments/modules
├── docs/                       # Architecture, decisions, setup, and planning docs
└── scripts/                    # Build and deployment scripts
```

Planned but not yet created in the workspace:

- `backends/mcp/` for the vendor AI chat server
- `packages/utils/` and `packages/config/` for additional shared helpers/config

## Key Architectural Decisions

### 1. Multi-Tenancy via Subdomains

**Decision:** Each vendor store accessible via `{slug}.oursite.com`

**Primary Implementation:** Next.js middleware for subdomain routing

**Advantages of Next.js Middleware:**

- No external service dependency
- Direct access to request context
- Easy local development
- Simplified deployment (single app)
- Full control over routing logic

**Alternative: Cloudflare Workers**

- Pros: Edge routing (faster), DDoS protection, independent of Next.js
- Cons: Additional complexity, external dependency, harder local testing
- Decision: Evaluate if performance demands it later

**Implementation Details:**

- DNS wildcard configuration: `*.oursite.com`
- Next.js middleware extracts subdomain from hostname
- Store lookup and routing based on subdomain
- Rewrite to `/store/[slug]` route internally

**Alternatives Considered:**

- Path-based: `oursite.com/stores/{slug}` (less professional, worse SEO)
- Separate domains: Expensive, complex DNS management

### 2. Supabase as Backend-as-a-Service

**Decision:** Use Supabase for auth, database, and edge functions

**Benefits:**

- Rapid development (auth out of the box)
- PostgreSQL with Row Level Security (RLS)
- Realtime subscriptions for live updates
- Supabase Storage for file uploads
- Edge functions for scheduled tasks

**Considerations:**

- Vendor lock-in (acceptable for portfolio project)
- May need database abstraction layer if migrating later
- Self-hosted option available if needed

**Real-Time Features:**

- **Supabase Realtime** for database change subscriptions
- Use cases:
  - Order status updates (customer and vendor views)
  - Inventory sync across apps
  - Live notifications
- Implementation: Subscribe to specific tables/rows in frontend
- No separate real-time service needed (Supabase handles it)
- Efficient: Only relevant clients receive updates via WebSocket

### 3. NestJS for Main API

**Decision:** Use NestJS framework for API server in **modular monolith** pattern

**Modular Monolith Approach:**

- Single deployable application
- Organized into feature modules (Auth, Stores, Products, Orders, etc.)
- Each module is self-contained with clear boundaries
- Modules communicate via well-defined interfaces
- Easy to extract into microservices later if needed
- Benefits: Simpler deployment, shared code, easier transactions

**Module Structure Example:**

```
src/
├── modules/
│   ├── auth/         # Authentication module
│   ├── stores/       # Store management
│   ├── products/     # Product catalog
│   ├── orders/       # Order processing
│   └── payments/     # Payment handling
└── common/           # Shared utilities
```

**Rationale:**

- Excellent TypeScript support
- Built-in support for clean architecture patterns
- Dependency injection out of the box
- OpenAPI documentation generation (Swagger)
- Easy testing with built-in utilities
- Modular architecture ready for microservices extraction
- REST API support (primary)
- No API versioning initially (add when needed)

### 4. Stripe Payment Gateway with Connect Deferred

**Decision:** Ship Stripe PaymentIntents first and keep Stripe Connect as a later extension.

**Current Implementation:**

- Single-provider Stripe gateway abstraction
- Payment rows and webhook events persisted for replay-safe processing
- Platform-level split payouts are not wired yet

**Deferred Extension:**

- Vendor-level Stripe Connect onboarding
- Platform fee calculation
- Automatic fund distribution across vendors

### 5. Shared Domain Layer

**Decision:** Single source of truth for domain models

**Benefits:**

- Consistency across all apps
- Type safety (TypeScript)
- Business logic centralized
- Easier refactoring

**Trade-offs:**

- Changes affect all apps
- Need careful versioning
- Must maintain backward compatibility

### 6. Message Queue for Async Processing

**Decision:** Use BullMQ (Redis-based) for job queue

**Use Cases:**

- Order processing
- Email notifications (`EmailSender` port → Resend/Console adapters, BullMQ job handlers with idempotency)
- Payment reconciliation
- Blockchain transaction monitoring
- Inventory sync

**Rationale:**

- Prevents API timeout on long operations
- Retry logic built-in
- **Priority-based queuing** (critical jobs processed first)
- Cloud-agnostic (works on GCP, AWS, or any Redis instance)
- Easy to Dockerize for local development
- Monitoring and debugging tools (Bull Board)
- Scale API produces durable queue items, and the persistent worker consumes them

**Architecture Pattern:**

- API enqueues jobs to Redis via `BullMQQueue` adapter
- Standalone `backends/worker/` process consumes jobs via BullMQ Worker
- Worker can run as `consumer`, `scheduler`, or `all` via `WORKER_MODE`
- Scheduler mode uses croner for periodic jobs (payment reconciliation hourly, low-stock alerts daily, stale order cleanup daily)
- Low-stock alerts, stale-order cleanup, and payment reconciliation are executed as application-layer use cases with worker-side adapters
- `InMemoryQueue` fallback when Redis is not configured (local dev without Docker)
- Shared queue configuration in `packages/infrastructure/queue`
- Bull Board admin dashboard at `/admin/queues` (HTTP Basic Auth required in production)
- Worker has graceful shutdown on SIGTERM/SIGINT, Docker Compose service with Redis health dependency

### 7. Monorepo with Turborepo

**Decision:** Single repository for entire platform

**Benefits:**

- Shared code management
- Atomic commits across services
- Unified CI/CD
- Easier refactoring
- Consistent tooling

**Challenges:**

- Requires disciplined architecture
- CI/CD needs smart caching
- May need code ownership rules

## Data Model (High-Level)

### Core Entities

**User:**

- id, email, role (vendor | customer)
- profile (name, avatar, etc.)
- Supabase auth integration

**Vendor:**

- id, userId, businessInfo
- stripeConnectAccountId
- settings

**Store:**

- id, vendorId, slug, name, description
- theme, branding
- isActive

**Product:**

- id, storeId, name, description, price
- inventory, images
- type (physical | digital | subscription)

**Order:**

- id, customerId, storeId, status
- items, subtotal, tax, total
- paymentIntentId (Stripe)

**Subscription:**

- id, customerId, productId
- status, billingCycle
- stripeSubscriptionId

**BlockchainWallet:**

- id, userId, address
- chain (polygon)

**Token:**

- id, name, symbol, contractAddress
- storeId (if store-specific token)

### Database Strategy

- **Supabase PostgreSQL** as primary database
- **Row Level Security (RLS)** for tenant isolation
- **Migrations**: Supabase CLI wrapped in `packages/infrastructure/database`
  - Abstraction layer allows future migration to different tools
  - Centralized migration management
  - Environment-aware (dev, staging, production)

**Schema Organization (Clean Architecture):**

- **Domain Layer** (`packages/domain/`): Core entities (User, Store, Product)
  - Pure business logic, no database specifics
  - Framework-agnostic

- **Application Layer** (`packages/application/`): Use cases
  - Repository interfaces (ports)
  - No implementation details

- **Infrastructure Layer** (per app): Database adapters
  - API: Supabase client with direct DB access
  - Frontend: HTTP client calling API
  - Adapters implement repository interfaces
  - SQL schemas, queries, and ORM code here

- **Contracts** (`packages/contracts/`): DTOs & API protocol types
  - Shared across application and infrastructure layers
  - Depends on domain entities (inward-pointing dependency)
  - Request/response shapes, pagination, error types

## API Design

### RESTful Conventions

```
/api/v1/
├── /auth                       # Authentication
├── /users                      # User management
├── /vendors                    # Vendor profiles
├── /stores                     # Store management
├── /products                   # Product catalog
├── /orders                     # Order management
├── /subscriptions              # Subscription handling
├── /payments                   # Payment processing
├── /blockchain                 # Blockchain operations
└── /webhooks                   # External webhooks (Stripe, etc.)
```

### API Versioning

- Version in URL path: `/api/v1/`
- Semantic versioning
- Deprecation policy: 6 months notice

### Authentication

- **Strategy:** JWT tokens from Supabase Auth
- **Headers:** `Authorization: Bearer <token>`
- **Refresh:** Automatic with Supabase client
- **Scopes:** Role-based (vendor, customer, admin)

### Error Handling

```typescript
{
  "error": {
    "code": "PRODUCT_NOT_FOUND",
    "message": "Product with id 123 not found",
    "statusCode": 404,
    "timestamp": "2026-01-22T10:00:00Z"
  }
}
```

## Security Considerations

### Deployment and recovery safeguards

The demo uses scale-to-zero Cloud Run with Google custom-domain mapping and
DNS-only routing. The scale reference uses DNS-authorized Certificate Manager
certificates behind Cloudflare. Terraform identities, runtime identities, and
the main-only GitHub deployment identity have separate responsibilities. See
`infra/terraform/README.md` for domain ownership and certificate-cutover steps.

Payment reconciliation persists its ledger observation and local state change
atomically. Stale cleanup resolves provider cancellation before releasing stock
and checks the current database state again under lock. Ambiguous payment setup,
processing payments, and late success against cancelled orders require
reconciliation/manual review rather than speculative inventory release.

Order creation commits stock reservation, reference allocation, and the order
aggregate in one database transaction. Failed reference allocation or item saves
roll back reservation. Checkout preserves an order after an uncertain provider
setup error so its stock and payment outcome can be investigated. Server-owned
setup metadata allows direct electronic orders that never contacted a provider
to expire safely.

Stale cleanup advances a stable creation-time and order-ID cursor through
bounded pages, including pages whose orders all remain reserved. The forward
payment recovery migration refreshes functions on databases that already
recorded the earlier migration versions.

Notification leases carry ownership tokens and distinguish pending work from
already delivered work. BullMQ defers busy jobs until the lease expires without
consuming ordinary failure attempts. Scheduler retries extend beyond the
low-stock notification lease. External mail delivery remains at-least-once.

Apply all `20261204` recovery migrations before the updated backend images.
Scale and Portainer use distinct `ecomsaas` email and `ecomsaas-automation`
queues consumed by the persistent worker. Their API delegates with
`EMAIL_CONSUMER_ENABLED=false` and `AUTOMATION_QUEUE_ENABLED=true`. The demo
executes directly with in-memory email handling. Both notification RPC versions
remain available for upgrades and compatible backend rollback. Supported targets
use the original boolean client or the versioned-v2 JSON client. Earlier
unversioned JSON clients require patched images before rollback. Follow the
[upgrade procedure and target table](../infra/terraform/README.md#backend-upgrade-and-rollback).

> **Note:** This is a portfolio project with security being added progressively. Initial implementation focuses on core functionality with basic security measures. Production-grade security hardening will be implemented in later phases.

### Current Security Measures

- Supabase Auth for authentication (local JWT verification via `jose`)
- HTTPS everywhere
- Environment variable management via ConfigService with startup validation
- Input validation (Zod schemas via `ZodValidationPipe`)
- SQL injection prevention (Supabase PostgREST)
- CORS, Helmet, rate limiting
- Body size limits (1MB JSON/URL-encoded)
- Ownership verification (centralized `OwnershipVerifier`)
- Graceful shutdown hooks
- CI secret scanning (Gitleaks)

### Future Security Enhancements

- Advanced RBAC (Role-Based Access Control)
- JWT validation hardening options:
  - Gateway/edge JWT verification for centralized policy enforcement
  - Request-scoped auth context propagation for strict RLS (`auth.uid()`) flows
- Security audit and penetration testing
- PCI DSS compliance for payments
- Regular dependency vulnerability scanning
- WAF (Web Application Firewall)
- Security headers (CSP, HSTS, etc.)
- Data encryption at rest
- Comprehensive audit logging

## Development Workflow

### Local Development

1. Clone monorepo
2. Install dependencies: `pnpm install`
3. Setup local Supabase (or use cloud instance)
4. Configure environment variables
5. Run all apps: `pnpm dev`
6. Access:
   - API: `http://localhost:3000`
   - Vendor App: `http://localhost:3001`
   - Marketplace: `http://localhost:3002`

### Environment Configuration

**Principle:** Code remains identical across all environments; only secrets/config change

```
.env.local                     # Local development
.env.development               # Development environment
.env.staging                   # Staging environment
.env.production                # Production environment
```

**Secrets Management:**

- Local: `.env` files
- Cloud: Infisical (via provider adapter), with room for additional providers
- Wrapper in `packages/infrastructure/secrets` abstracts provider
- Startup bootstrap preloads required keys once and injects typed runtime config
- Optional env projection is explicit/allow-listed (not bulk export of all secrets)

**Local Development Infrastructure:**

- Docker Compose for infrastructure services
- Services included:
  - PostgreSQL (if not using Supabase cloud)
  - Redis (caching + queue)
  - MinIO (S3-compatible storage)
- Matches production services for consistency
- Easy onboarding: `docker-compose up`

### Testing Strategy

- **Unit Tests:** Domain and application layers
- **Integration Tests:** API endpoints
- **E2E Tests:** Critical user flows
- **Contract Tests:** API contracts
- **Load Tests:** Performance validation

### Deployment Pipeline

```
Commit → GitHub Actions → Build → Test → Deploy
                            ↓
                    Docker Images → Registry
                            ↓
                    Staging Environment
                            ↓
                    Manual Approval
                            ↓
                    Production Environment
```

## Local Hosting Strategy (Alternative to GCP)

**Alternative to GCP**: Use a local Docker registry + Portainer for lightweight deployments without cloud infrastructure costs.

### How It Works

1. **Build images locally** with `scripts/ops/build-ecomsaas-images.sh`:

   ```bash
   scripts/ops/build-ecomsaas-images.sh --branch main
   ```

   - Generates tags like `localhost:5000/ecomsaas/api:<tag>` and `localhost:5000/ecomsaas/worker:<tag>`
   - Pushes images to local Docker registry (`REGISTRY` env var, default `localhost:5000`)

2. **Configure Portainer** to pull from the same registry:

   ```bash
   export ECOMSAAS_IMAGE_TAG=<output-from-build-script>
   ```

3. **Deploy via Portainer UI** using `docker-compose.ecomsaas.local.yml`. Set the variables from `portainer.env.example` in the stack UI, including registry, image tag, Redis password, and server credentials. The Compose file explicitly maps each service's settings and supports Git or upload deployment.

### Environment Config Pattern

Compose CLI reads `portainer.env` through `--env-file`. Portainer reads the same keys from stack variables. Both paths interpolate explicit service environments from `docker-compose.ecomsaas.local.yml`. Package-level `.env.prod.example` files describe standalone backend configuration. Keep live credential files outside Git and image contexts.

### Deployment Flow

```
Build → Push to Registry → Portainer Pulls Image → Deploy via docker-compose.yml
```

This can avoid additional cloud compute charges on an existing host. Hardware, electricity, and external services still contribute to cost. The deployment includes the backend services. The two Next.js clients need separate hosting. See [deployment profiles, cost assumptions, and upgrades](../infra/terraform/README.md#deployment-profiles-and-costs).

## References

- [Clean Architecture - DrunknCode](https://medium.com/@DrunknCode/clean-architecture-simplified-and-in-depth-guide-026333c54454)
- [Clean Architecture Explained - Rafael](https://medium.com/@rafael-22/the-clean-architecture-i-wish-someone-had-explained-to-me-dcc1572dbeac)
- [Clean Architecture - GDG VIT](https://medium.com/gdg-vit/clean-architecture-the-right-way-d83b81ecac6)
- [Conventional Commits](https://www.conventionalcommits.org/)
- [Turborepo Documentation](https://turbo.build/repo/docs)
- [NestJS Documentation](https://docs.nestjs.com/)
- [Supabase Documentation](https://supabase.com/docs)
