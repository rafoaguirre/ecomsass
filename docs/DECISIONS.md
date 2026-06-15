# Technical Decisions Summary

> Quick reference for the architectural decisions shaping the current implementation and near-term roadmap.

## Core Technology Decisions

### Message Queue: **BullMQ**

- ✅ Priority-based queuing
- ✅ Cloud-agnostic (works on GCP, AWS, any Redis)
- ✅ Easy to dockerize
- Architecture: scale-oriented environments keep API-enqueued jobs → Worker processes them, while the low-cost demo now runs the current cron-driven automation through authenticated internal API jobs
- **Implemented:** `BullMQQueue` adapter in `packages/infrastructure/queue` with single-worker dispatch map, retry/backoff
- **Admin:** Bull Board dashboard at `/admin/queues` (HTTP Basic Auth in production)
- **Fallback:** Graceful degradation to `InMemoryQueue` when Redis is not configured
- **Deployment direction:** keep Redis-backed BullMQ in `gcp-scale/`; the deployed low-cost `gcp/` demo now runs without Redis for the current cron-driven automation slice

### Email: **Resend**

- Clean REST API with batch support
- `EmailSender` port in application layer, adapters in infrastructure
- **Implemented:** `ResendEmailSender` (production) + `ConsoleEmailSender` (dev fallback)
- **Templates:** Order confirmation, status update — pure functions with HTML escaping
- **Reliability:** order emails and worker-driven operational emails use a durable notification-delivery store for cross-instance idempotency
- **Async direction:** scalable deployments can keep BullMQ-backed email delivery; the low-cost demo deployment does not assume Redis-backed durability for the current cron-driven automation path
- **Fallback:** Console sender when `RESEND_API_KEY` is not configured

### Background Worker: **Standalone Node.js + croner**

- Lightweight standalone process (no NestJS overhead) in `backends/worker/`
- Connects to the same Redis/BullMQ queue as the API
- **Cron scheduler:** croner library drives periodic job enqueuing
- **Schedules:** Payment reconciliation (hourly), low-stock alerts (daily @ 06:00 UTC), stale order cleanup (daily @ 03:00 UTC)
- **Runtime modes:** `WORKER_MODE=consumer|scheduler|all` allows the worker package to run only the BullMQ consumer, only the in-process scheduler, or both
- **Processors:** reconciliation, alerting, and cleanup all run real application-layer use cases
- **Shutdown:** Graceful SIGTERM/SIGINT handling — stops crons, drains worker, closes queue
- **Docker:** Dedicated Compose service with Redis health dependency
- **Deployment direction:** the deployed demo path now uses Cloud Scheduler-triggered internal API jobs and drops Redis from `gcp/`; `gcp-scale/` keeps the worker plus Redis-backed queueing model

### Payment Processing: **Stripe PaymentIntents First**

- Current checkout uses Stripe PaymentIntents with webhook-driven confirmation
- Payment events and webhook replays are persisted for durable idempotency
- Stripe Connect onboarding and payout splitting remain deferred

### Subdomain Routing: **Next.js Middleware (Primary)**

- **Pros**: No external dependency, easy local dev, full control
- **Alternative**: Cloudflare Workers (evaluate if performance demands)
- Implementation: Middleware extracts subdomain → rewrites to `/store/[slug]`

### MCP Server: **AI Chat Interface**

- **Status:** Planned, not yet implemented in this repository
- Vendors query API data via natural language
- Set subscriptions, schedules, configurations easily
- Connects to API internally

### File Storage

**Production**: Supabase Storage / GCP Cloud Storage / AWS S3
**Local Development (planned)**: **MinIO** (S3-compatible Docker container)

- Perfect for local S3/GCS simulation
- Not yet included in the current root `docker-compose.yml`

### Real-Time Features: **Supabase Realtime**

- Order status updates
- Inventory sync
- Live notifications
- No separate real-time service needed
- Efficient WebSocket-based subscriptions

### Database Migrations: **Supabase CLI (Wrapped)**

- Wrapper in `packages/infrastructure/database`
- Abstraction allows future tool changes
- Environment-aware (dev, staging, production)

### Supabase Client vs SQL Database Interface

- **`Database` interface** (`packages/infrastructure/database/Database.ts`): Raw SQL
  abstraction (`query`, `execute`, `beginTransaction`). Used for complex queries,
  migrations, or cases where PostgREST is insufficient.
- **`createSupabaseClient`** (`packages/infrastructure/database/SupabaseClient.ts`):
  Factory for `@supabase/supabase-js` client. Used in repository implementations
  for standard CRUD via PostgREST (`client.from('table').select()`).
- **Decision**: Repository implementations use the Supabase JS client directly through
  NestJS DI (`SUPABASE_CLIENT` token). They do NOT implement the SQL `Database`
  interface. The two coexist for different use cases.
- **Rationale**: The Supabase JS client is PostgREST-based, not raw SQL. Forcing it
  into the SQL interface would create a leaky abstraction. Repositories speaking the
  Supabase query builder API is more natural and type-safe.

### Clean Architecture & Database

- **Domain Layer**: Pure entities (no DB specifics)
- **Application Layer**: Use cases with repository interfaces
- **Infrastructure Layer**: DB adapters per app
  - API: Direct Supabase access
  - Frontend: HTTP calls to API
  - Each implements repository interfaces

### Caching: **Redis**

- Product catalogues
- Frequently accessed endpoints
- **Implemented:** `RedisCache` adapter in `packages/infrastructure/cache` (ioredis, key namespacing, TTL, mget/mset)
- **Fallback:** Graceful degradation to `InMemoryCache` when Redis is not configured
- **Deployment direction:** Redis caching remains part of `gcp-scale/`; the deployed low-cost `gcp/` demo stack no longer depends on Redis being present

### ID Generation Boundary

- **Current:** `PlaceOrder` consumes an `IdGenerator` application port
- **Implementation:** Infrastructure provides `packages/infrastructure/id-generator` adapter
- **Architecture rule:** Application use cases consume ID generation through a port
  to keep responsibilities separated (SRP/Clean Architecture)

### Environment Management

- **Principle**: Code identical across environments
- **What changes**: Only secrets/configuration
- **Local**: .env files
- **Cloud**: Infisical (primary), with provider abstraction in infrastructure
- **Runtime pattern**: preload required secrets at startup, cache in-process, inject typed config
- **Policy**: avoid blind global export of all secrets to `process.env`; attach only explicit keys when needed
- **CI enforcement**: Gitleaks secret scanning in `.github/workflows/ci.yml` with tuned allowlist in `.gitleaks.toml`

### API JWT Validation Strategy (Supabase)

- **Current**: Local JWT verification using `jose` and `SUPABASE_JWT_SECRET`.
  Eliminates per-request network round-trip to Supabase Auth.
- **Guard**: `SupabaseAuthGuard` extracts role from `app_metadata.role` in JWT payload.
- **Future improvements**:
  - Rotate to JWKS-based verification when the auth setup needs key discovery instead of a shared JWT secret.
  - Gateway/edge-level JWT validation for centralized auth enforcement.
  - Request-scoped auth context propagation to support strict RLS flows relying on `auth.uid()`.

### API Architecture: **Modular Monolith (NestJS)**

- Single deployable app
- Feature modules (Auth, Stores, Products, Orders)
- Clear module boundaries
- Easy extraction to microservices later
- **API Style**: REST (no GraphQL for now)
- **Versioning**: Not needed initially (add when API stabilizes)

### Backend Worker Architecture

- Worker: Dedicated BullMQ consumer and/or cron scheduler, depending on runtime mode
- API: Produces user-triggered jobs and exposes authenticated internal automation endpoints for scheduler-driven flows
- Shared queue configuration in packages
- Alternative: API could handle both producing & consuming, but the current split keeps queue concerns isolated

### Testing Strategy

- Understood as part of every phase
- Unit tests: Domain & application layers
- Integration tests: API endpoints
- E2E tests: Critical flows

## Deferred Decisions

### SEO Optimization

- Basic meta tags in initial implementation
- Advanced SEO (Open Graph, structured data, sitemaps) → Later phase

### Blockchain Implementation Details

- Wallet connection UX
- Gas fee handling
- Testnet vs mainnet deployment
- → Detailed design only after the parked blockchain backlog is explicitly reactivated

### Observability Platform

- **Current roadmap default:** New Relic
- Rationale: prior team familiarity lowers implementation risk and increases the chance of shipping meaningful APM, browser monitoring, worker instrumentation, and dashboards early
- Implementation approach: instrument API, frontends, and worker first; keep shared tracing abstractions in `packages/infrastructure/tracing` where practical

### API Versioning

- Not needed until API stabilizes and "launches"
- Will add `/api/v1/`, `/api/v2/` pattern when necessary

## Local Development Setup

### Docker Compose Services

```yaml
services:
  - redis (caching + queue)
  - worker (background scheduler/consumer)
```

### Ports

- Redis: `localhost:6379`

## Shared Packages Structure

```
packages/
├── domain/              # Core entities, value objects, enums (zero deps)
├── contracts/           # DTOs, API protocol types (depends on domain)
├── application/         # Use cases and port interfaces
├── api-client/          # Shared HTTP client factory (createApiClient)
├── ui/                  # React components (shadcn + Tailwind)
├── utils/               # Pure utilities (planned)
├── config/              # Configurations (planned)
├── validation/          # Zod schemas
└── infrastructure/      # Infra utilities
    ├── logger/          # Logging (Pino adapter)
    ├── secrets/         # Secret management
    ├── http/            # HTTP client
    ├── cache/           # Cache interface + Redis adapter (in-memory fallback)
    ├── queue/           # JobQueue interface + BullMQ adapter (in-memory fallback)
    ├── database/        # Database interface
    ├── storage/         # File storage (S3/MinIO adapter)
    └── tracing/         # Observability
```

## Key Principles

1. **Clean Architecture**: Strict layer separation
2. **DRY**: Shared code in packages
3. **Environment Agnostic**: Code doesn't change between envs
4. **Modularity**: Easy microservices extraction
5. **Test Early**: Tests from day 1
6. **Security Progressive**: Add as we go (portfolio project)
7. **Documentation as Code**: Keep docs updated

## References

- [Architecture Overview](ARCHITECTURE.md)
- [Implementation Plan](IMPLEMENTATION_PLAN.md)
- [Commit Guide](COMMIT_GUIDE.md)
- [TypeScript Config Examples](TSCONFIG_EXAMPLES.md)

---

**Last Updated**: June 8, 2026  
**Status**: Phase 7.4 complete, 10.4 operational hardening complete, and 10.5 worker/runtime simplification still partially in progress
