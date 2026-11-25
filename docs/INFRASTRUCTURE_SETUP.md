# Backend infrastructure

Run commands from the repository root in PowerShell unless stated otherwise.
Requirements: Node.js 24, pnpm 11, Docker Desktop with Linux containers.

## Local configuration

```powershell
pnpm install
Copy-Item apps/api/.env.example apps/api/.env
docker compose -f infra/compose.yml up -d
pnpm --filter api db:migrate
pnpm dev:api
# In another terminal:
pnpm dev:web
```

Copy the example only when creating a new local environment; preserve an existing `.env`.
The API loads `.env` from its working directory, with `apps/api/.env` as a fallback when
started from the repository root. Shell variables take precedence. Actual environment
files, generated builds, logs, and coverage are ignored by Git.

| Variable     | Local value                 | Purpose                                      |
| ------------ | --------------------------- | -------------------------------------------- |
| PORT         | 4000                        | API HTTP port                                |
| DATABASE_URL | See `apps/api/.env.example` | PostgreSQL credentials, host, port, database |
| REDIS_HOST   | 127.0.0.1                   | Redis host                                   |
| REDIS_PORT   | 6385                        | Redis host port                              |
| NODE_ENV     | development                 | development, test, or production             |

All five variables are required at startup. Ports must be integers from 1 through
65535; the database URL must use the PostgreSQL protocol. Validation errors name
the setting without echoing credentials. The example contains development-only
credentials, never suitable for a deployed environment. Supply production secrets
through the deployment environment and configure database transport security there.
Compose is a local development setup, not a production deployment configuration.

## Services and connectivity

| Service       | Host address              | Container address |
| ------------- | ------------------------- | ----------------- |
| PostgreSQL 17 | 127.0.0.1:5435            | postgres:5432     |
| Redis 7       | 127.0.0.1:6385            | redis:6379        |
| NestJS        | http://localhost:4000/api | Runs on the host  |
| Next.js       | http://localhost:3000     | Runs on the host  |

Port 5433 belongs to MUHAFIZ AI. Do not change or stop its services. Manage only the
services in `infra/compose.yml`. The named PostgreSQL volume is
`infra_apex_postgres_data`. Never use `down -v`, database resets, or volume deletion
to fix connectivity. Changing a host mapping requires Compose to recreate that
service, retaining its named volume; `docker start` cannot change port mappings.

```powershell
docker compose -f infra/compose.yml ps
docker exec apex-postgres pg_isready -U apex -d apex_dev
docker exec apex-redis redis-cli ping
Invoke-RestMethod http://localhost:4000/api/health
```

A healthy response uses HTTP 200:

```json
{
  "status": "ok",
  "api": "up",
  "postgres": "up",
  "redis": "up",
  "timestamp": "2026-11-24T00:00:00.000Z"
}
```

The timestamp is generated per request. PostgreSQL executes `SELECT 1` and Redis
executes `PING` in parallel. Either failure produces HTTP 503 and marks the failed
dependency `down`. Responses never include connection strings or raw errors.
This endpoint reports readiness; `api: up` means the HTTP handler is responding.
The original starter greeting is available at `/api` after applying the API prefix.

## Modules and lifecycle

- `config/`: global `@nestjs/config` loading and startup validation.
- `database/`: exports `DatabaseService`; inject it and use `database.db` for typed
  Drizzle operations. The `pg` pool has at most 10 connections, bounded acquisition
  and query timeouts, an idle-connection error handler, and shutdown cleanup.
- `redis/`: exports `RedisService`. Its connection uses bounded retries (three
  reconnect delays), two-second connection/command timeouts, no offline command
  buffering, and rate-limited sanitized warnings. After retry exhaustion, a new
  health request or queue access may trigger a connection attempt, at most once
  per 30 seconds. Startup remains available to report dependency failures as 503.
  Shutdown cancels reconnection timers.
- `queues/`: exports `QueuesService`. Call `await queues.getQueue('queue-name')`
  from a future producer, then `queue.add(...)`. Queues are created on demand,
  cached, namespaced under `apex`, and closed before the shared Redis client.
  Jobs default to three attempts with exponential backoff and bounded retained
  history. No workers or business jobs run automatically. Future blocking workers
  require separate connections and an explicitly designed retry/shutdown policy;
  do not reuse the bounded HTTP producer connection for blocking worker operations.
- `health/`: real dependency probes exposed at `/api/health`.

The HTTP application enables Helmet, an `api` prefix, shutdown hooks, and a global
ValidationPipe that rejects unknown DTO fields. Future DTOs still need explicit
validation rules. No authentication or feature APIs are claimed to exist yet.

Future domain modules belong under `src/modules/`: auth/roles, organizations
(companies/branches), projects, buildings/towers, properties (residential,
commercial/malls, units/floor plans), construction progress, inquiries, visits,
media, and administration. Each module should own its controllers, services, and
DTOs and import shared infrastructure through Nest dependency injection. Avoid
creating empty placeholder modules until behavior is implemented.

## Schema and migrations

`src/database/schema.ts` is the schema source. The initial migration adds the
dedicated `apex` schema and a minimal `companies` table with UUID keys, a nonblank
name constraint, and timestamps. `updated_at` must be set by future update logic;
it is not backed by an automatic update trigger. No existing tables are dropped.
Migration bookkeeping is isolated in `apex_migrations.journal`.

```powershell
pnpm --filter api db:generate
# Review generated SQL under apps/api/drizzle before applying it.
pnpm --filter api db:check
pnpm --filter api db:migrate
```

Keep SQL, `meta/_journal.json`, and snapshots together in version control. Generate
new migrations for changes; do not edit already applied migrations. Migration
execution is explicit, never automatic at API startup. `db:check` checks migration
history consistency, not database drift. Do not use `drizzle-kit push` or resets.
Review for destructive operations and take appropriate backups before future
production migrations. If an existing schema conflicts with a migration, stop and
reconcile the schema/history rather than dropping it. Migration credentials must
have the necessary DDL privileges; deployed API credentials should have fewer.

## Builds and tests

```powershell
pnpm --filter api build
pnpm --filter web build
pnpm --filter api test
pnpm --filter api test:e2e
pnpm --filter api test:integration
pnpm --filter api lint
```

Unit tests cover configuration, pool lifecycle, Redis retries, concurrent connects,
recovery, and cleanup. HTTP tests inject dependency failures and assert sanitized
503 responses. Integration tests require the configured live services and applied
migrations: they query through Drizzle, ping Redis, exercise the real Nest HTTP
application, and add/read/remove a test BullMQ job. They leave queue metadata under
`apex:infrastructure-check`; they do not flush Redis or delete database data.

After building, run `pnpm --filter api start:prod` and `pnpm --filter web start`
in separate terminals. Stop each with Ctrl+C. Do not run development and production
servers on the same port at once. Production builds do not imply production
deployment readiness; authentication and business features remain future work.

## Troubleshooting

- YAML belongs in `infra/compose.yml`, not at the PowerShell prompt. Paste shell
  commands without the `PS ...>` prompt or leading/trailing backslashes.
- For bind failures, inspect a port with
  `Get-NetTCPConnection -LocalPort 5435 -State Listen -ErrorAction SilentlyContinue`.
  No output means no listener was found, though Windows reservations can still
  prevent a bind. Inspect Docker mappings before changing any port.
- For connection failures, check Compose status, the environment file, container
  logs for Apex only, and the health endpoint. Host applications use 5435/6385;
  container applications use the Compose service names and internal ports.
- Redis retries stop after their bounded cycle. Restore Redis, wait for the
  30-second reconnect cooldown, and request health again. An API restart also
  starts a fresh connection attempt.
- If configuration validation fails, supply the named setting. Do not paste
  credentials or environment-file contents into shared logs.

## Implementation verification (24 November 2026)

Verified locally:

- `pnpm install`: successful, dependencies already up to date; no new packages.
- Backend and frontend production builds: successful.
- API TypeScript check (`pnpm --filter api exec tsc --noEmit`) and lint: successful.
- Unit tests: 17 passed. HTTP tests: 4 passed, including PostgreSQL, Redis, and
  combined dependency failure cases returning sanitized HTTP 503.
- Live integration tests: 5 passed, including real Drizzle queries, Redis PING,
  HTTP health, the starter route, and a BullMQ job round trip with test-job cleanup.
- Migration consistency check and migration application: successful. A second
  migration run completed successfully without reapplying the initial migration.
- Compose: both Apex containers healthy with the original 5435/6385 mappings.
- PostgreSQL readiness: accepting connections. Redis CLI: PONG.
- Built servers started locally: frontend `/` returned HTTP 200 on 3000; backend
  `/api/health` returned HTTP 200 on 4000 with both dependencies marked `up`.

Failure HTTP cases use injected failures; physical container-outage/recovery,
load testing, production deployment, and future worker processing were not tested.
No other project's containers were changed. The repository was already entirely
untracked; this work does not create a commit or change that repository state.

## File inventory for this implementation

Updated existing files:

- `.gitignore`
- `apps/api/package.json`
- `apps/api/src/app.controller.ts`
- `apps/api/src/app.module.ts`
- `apps/api/src/main.ts`
- `apps/api/test/app.e2e-spec.ts`

Added files:

- `apps/api/.env.example`
- `apps/api/.env` (local only, ignored by Git)
- `apps/api/drizzle.config.ts`
- `apps/api/drizzle/0000_dazzling_speed_demon.sql`
- `apps/api/drizzle/meta/0000_snapshot.json`
- `apps/api/drizzle/meta/_journal.json`
- `apps/api/src/config/configuration.module.ts`
- `apps/api/src/config/environment.ts`
- `apps/api/src/config/environment.spec.ts`
- `apps/api/src/database/database.module.ts`
- `apps/api/src/database/database.service.ts`
- `apps/api/src/database/database.service.spec.ts`
- `apps/api/src/database/schema.ts`
- `apps/api/src/redis/redis.module.ts`
- `apps/api/src/redis/redis.service.ts`
- `apps/api/src/redis/redis.service.spec.ts`
- `apps/api/src/queues/queues.module.ts`
- `apps/api/src/queues/queues.service.ts`
- `apps/api/src/health/health.module.ts`
- `apps/api/src/health/health.controller.ts`
- `apps/api/src/setup.ts`
- `apps/api/test/infrastructure.integration-spec.ts`
- `apps/api/vitest.config.integration.ts`
- `docs/INFRASTRUCTURE_SETUP.md`

The existing frontend, workspace manifests, dependency lockfile, and Compose file
were inspected and retained. Generated output under `dist/` and `.next/` is ignored.

Reference documentation: [NestJS configuration](https://docs.nestjs.com/application/configuration)
and [BullMQ connections](https://docs.bullmq.io/guide/connections).
