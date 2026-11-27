# APEX Builders & Developers

A demonstration real estate and construction platform: an architectural public
website with a typed fictional project portfolio, backed by a modular NestJS
infrastructure foundation. Project names, locations, amenities and progress figures
are samples. Inquiries and visit requests persist in PostgreSQL; no delivery or appointment confirmation is implied.

## Prerequisites

- Windows 11 / PowerShell 5.1 or later
- Node.js 24 LTS and pnpm 11 (workspace pins pnpm 11.22.0)
- Git and Docker Desktop running Linux containers, with Docker Compose
- VS Code, opened at this repository root

## First run

```powershell
pnpm run setup
pnpm db:status
# On a fresh database, review the checked-in migration first, then:
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Use **`pnpm run setup`**, not `pnpm setup`: the latter is pnpm's own installation
command and does not execute this repository's script. Setup validates prerequisites,
runs a frozen-lockfile install, creates absent app-local environment files, and
starts only APEX PostgreSQL/Redis. It preserves existing environment files and volumes.
It does not run migrations automatically. Repeat setup safely when joining or updating
the workspace. PowerShell execution-policy override is process-scoped to these local
workflow commands; no machine/user execution policy is changed.

| Application/service | Local address                    |
| ------------------- | -------------------------------- |
| Public website      | http://localhost:3000            |
| API health          | http://localhost:4000/api/health |
| PostgreSQL          | 127.0.0.1:5435                   |
| Redis               | 127.0.0.1:6385                   |

`pnpm dev` refuses occupied app ports to avoid duplicate servers. Stop an existing
APEX web/API process before starting both together. Ctrl+C ends the foreground
development process group; infrastructure stays running. No startup command resets
databases or automatically applies migrations.

## Stack and structure

Next.js 16 / React 19 / TypeScript / Tailwind 4 / GSAP / Motion form the public
frontend. Three.js, React Three Fiber and Drei are installed for future use but are
not loaded by the current website. NestJS uses PostgreSQL 17, Drizzle, ioredis,
Redis 7 and BullMQ. pnpm links the two applications in one workspace.

```text
apps/web/     Next.js App Router, public assets, browser tests
apps/api/     NestJS modules, schema, immutable SQL history, API tests
packages/     Reserved for genuinely shared packages; none needed yet
infra/        Local Docker Compose (PostgreSQL and Redis only)
scripts/      Safe Windows setup/start/check and environment audit
docs/         Architecture, development, media records and audit results
.vscode/      Editor preferences, extension recommendations and tasks
```

## Commands

| Command                              | Purpose                                                                                          |
| ------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `pnpm run setup`                     | Validate tools, install from lockfile, prepare missing local config, start infrastructure        |
| `pnpm dev`                           | Start web and API together with labeled output                                                   |
| `pnpm dev:web` / `pnpm dev:api`      | Start one app in watch mode                                                                      |
| `pnpm build`                         | Build both apps sequentially                                                                     |
| `pnpm lint`                          | Next ESLint and API Oxlint checks                                                                |
| `pnpm typecheck`                     | Generate Next route types and check both apps with their own TypeScript versions                 |
| `pnpm test`                          | API unit/HTTP tests plus workflow environment-parser test                                        |
| `pnpm test:integration`              | Actual database, Redis, health and BullMQ tests                                                  |
| `pnpm test:browser`                  | Built-site Playwright suite, isolated test server on 3100                                        |
| `pnpm check`                         | Installed dependencies, strict config, actual PostgreSQL/Redis, migration hashes and HTTP health |
| `pnpm format` / `pnpm format:check`  | One root Prettier configuration                                                                  |
| `pnpm infra:up`                      | Start/wait for only APEX PostgreSQL and Redis                                                    |
| `pnpm infra:down`                    | Stop only those services; retain containers and volumes                                          |
| `pnpm db:migrate` / `pnpm db:status` | Explicit migration application / read-only hash comparison                                       |
| `pnpm audit:deps`                    | Registry advisory audit; nonzero exit if advisories exist                                        |

For browser tests, first run `pnpm --filter web exec playwright install chromium`
once, then `pnpm build` and `pnpm test:browser`. This installs a test browser in
Playwright's user cache, not the production application. Build again after changes.

## Configuration and safety

- API: `apps/api/.env`, copied only when absent from `.env.example` beside it.
- Web: `apps/web/.env.local`, containing only public website settings.
- Root `.env.example` documents the split; a root `.env` is not needed.
- Never put database, Redis or private credentials in `NEXT_PUBLIC_*` variables.
- Local development credentials are not production credentials. Configure real
  secrets through deployment settings before any production deployment.
- Port 5433 belongs to MUHAFIZ AI. This workflow does not manage its containers.
- Never use volume deletion or database resets to fix a connection failure.

## Troubleshooting

Start Docker Desktop if setup cannot reach the daemon. Check port ownership if
startup refuses 3000/4000. Run `pnpm check` once app servers are running; when only
infrastructure is running, use `powershell -File scripts/check.ps1 -SkipHttp`.
Read failed checks before changing ports or credentials. `db:status` fails on
pending/missing migration history; review migrations and run the explicit command.
Use `pnpm install --frozen-lockfile` to verify a clean dependency resolution. Build
script approvals are selective in the root `pnpm-workspace.yaml`; do not approve
all package scripts blindly.

See [development](docs/DEVELOPMENT.md), [architecture](docs/ARCHITECTURE.md),
[project structure](docs/PROJECT_STRUCTURE.md), [infrastructure](docs/INFRASTRUCTURE_SETUP.md),
[website implementation](docs/PHASE_2_WEBSITE.md), and [environment audit](docs/ENVIRONMENT_AUDIT.md).

## Database-backed Phase 2

Projects and units are served by NestJS from PostgreSQL. Run `pnpm db:seed` once
after migrations to add fictional concepts without overwriting existing data.
`pnpm test:phase2` exercises actual public APIs and checks persisted submissions,
then removes only its own test records. See [Phase 2 implementation](docs/PHASE_2_IMPLEMENTATION.md).

## Staff administration — Phase 3A

Run `pnpm auth:bootstrap` in an interactive terminal to choose the first Super
Admin's credentials, then visit `/admin/login`. There are no default staff
credentials or public registration routes. `pnpm test:admin` checks the live
authentication and authorization lifecycle. See the [admin foundation guide](docs/PHASE_3A_ADMIN_FOUNDATION.md)
for permissions, production configuration, retention and verification details.

## Property management — Phase 3B

Open `/admin/projects` to manage development content, buildings, units, media,
documents, amenities, construction progress and manager assignments. New projects
start as drafts. Sales Agents use `/admin/inventory` for approved read-only stock.
Run `pnpm test:property` against the local API for the full property/security lifecycle.
See [property management](docs/PHASE_3B_PROPERTY_MANAGEMENT.md) for workflows,
migrations, media storage, permissions, verification and operational limits.

## CRM and appointments — Phase 3C

Open `/admin/crm` for customer inquiries, assigned leads, the sales pipeline,
follow-ups, appointments and scoped reporting. Public inquiries retain their
existing references and immutable original records. Run `pnpm test:crm` against
the local API. See [CRM workflows and verification](docs/PHASE_3C_CRM.md) for
permissions, state transitions, business timezone, notifications and privacy limits.

## Property visualization — Phase 4

Project pages now include accessible building/floor/unit selection, optional lazy
3D exploration, managed floor-plan viewing and configured panorama tours. Open a
project's **Visualization** admin section to manage assets and explicit mappings.
No genuine architectural models or property panoramas are bundled; the default
2D experience and labeled illustrative 3D view use existing inventory. Run
`pnpm test:visualization` for model safety and actual-HTTP verification. See the
[visualization engineering guide](docs/PHASE_4_VISUALIZATION.md) for asset preparation,
APIs, migration, permissions, performance, tests and limitations.
