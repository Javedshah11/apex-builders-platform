# Architecture

The repository contains two independently built applications. Next.js serves the
public website on port 3000. NestJS serves REST endpoints under `/api` on port 4000.
PostgreSQL and Redis run in the existing Compose project on localhost-only ports.

```mermaid
flowchart LR
  Browser -->|HTTP 3000| Web[Next.js public website]
  Browser -->|HTTP 4000 /api/health| API[NestJS REST API]
  Web --> API
  API -->|pg pool / Drizzle, port 5435| DB[(PostgreSQL 17)]
  API -->|ioredis / BullMQ, port 6385| Redis[(Redis 7)]
```

The public portfolio uses the typed project repository adapter to fetch NestJS data,
cached through Next Cache Components. Project content and relational units, buildings,
amenities and media are stored in PostgreSQL. Same-origin Next route handlers proxy
public unit reads and validated inquiry/appointment writes; API_URL is server-only.
Customer submission references are returned after persistence; no public customer
read endpoints exist. Visit requests do not constitute confirmed appointments.

The API root module imports global validated configuration, database, Redis,
queues and health modules. `DatabaseService` exposes a bounded `pg` pool and typed
Drizzle client. `RedisService` uses bounded connection attempts, no offline command
queue and controlled recovery. `QueuesService` lazily creates namespaced BullMQ
producers. These foundations are injectable; no new real estate business features
are implemented by this environment task.

PostgreSQL data remains in `infra_apex_postgres_data`. SQL and Drizzle metadata
remain together in `apps/api/drizzle`; existing files are never reformatted because
the migration journal records content hashes. Startup does not apply migrations.
`db:status` checks local migration hashes against `apex_migrations.journal` using a
read-only database query; it is not a full schema-drift detector.

Root scripts orchestrate pnpm workspace commands and narrowly scoped Compose
services. No shared runtime package is needed yet. Add a package under `packages/`
only for an actual cross-app contract or implementation, with explicit workspace
dependencies. Avoid moving database types or Node-only libraries into browser code.

The frontend retains Next's TypeScript 5.9 configuration and App Router-generated
types; Nest retains TypeScript 6 and decorator metadata. Both are strict. Forcing
a single compiler/configuration onto these different targets would add coupling
without a current benefit. Formatting is shared at the root; framework lint rules
remain local (Next ESLint and API Oxlint).
