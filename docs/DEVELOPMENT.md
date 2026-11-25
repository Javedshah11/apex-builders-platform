# Development workflow

Open `C:\Users\pc\apex-builders-platform` in VS Code. Accept the workspace extension
recommendations if desired; no extension is installed automatically. Use Terminal
tasks beginning with **APEX:** for setup, development, checks, builds and tests.

## Setup and configuration

Run `pnpm run setup`. The script requires Node 24, pnpm 11, Git and Docker Desktop
with Linux containers. It uses `pnpm install --frozen-lockfile`, creates only missing
`apps/api/.env` and `apps/web/.env.local`, validates the configuration without printing
secrets, starts only APEX infrastructure, and tests actual PostgreSQL/Redis access.

The root `packageManager` pin controls package-manager selection; `engines` documents
the supported major versions. The setup preflight enforces those majors. pnpm's own
`pnpm setup` command takes precedence over scripts: always include `run` for this
repository's setup command. Never bypass supply-chain/script review globally.

The root environment example is a reference, not another source of secrets. Start
apps with the root filter scripts, which set their working directories correctly.
Nest reads the app-local `.env`; externally supplied environment variables override
file values. Next reads its own `.env.local`. Only `NEXT_PUBLIC_SITE_URL` is needed
by the current frontend. Do not place the backend environment inside `apps/web`.

Run `pnpm db:status` to compare migration content hashes with the database journal.
If new migrations are pending, review their SQL and explicitly run `pnpm db:migrate`.
Migration generation is `pnpm --filter api db:generate`; do not edit applied history.

## Daily operation

`pnpm dev` validates config, refuses an occupied 3000/4000, ensures PostgreSQL/Redis
are healthy, verifies migrations, and launches the apps through pnpm's foreground
parallel runner with labeled output. Ctrl+C signals the process group. It does not
stop unrelated servers, change ports, reset data, or silently migrate. For one app,
use `pnpm dev:web` or `pnpm dev:api` in separate terminals.

If a startup check fails, the script exits nonzero before launching application
children. An already-running app is not assumed to be owned by this task: inspect
the terminal/port and stop the intended server yourself. `scripts/start.ps1 -DryRun`
validates prerequisites, config and free app ports without launching services.

`pnpm infra:down` deliberately uses Compose **stop**, retaining containers and volumes.
`pnpm infra:up` starts and waits for only postgres/redis from this Compose file.
Never manage the MUHAFIZ AI project or its port 5433 from this workflow.

## Quality checks

```powershell
pnpm lint
pnpm typecheck
pnpm test
pnpm test:integration
pnpm build
pnpm check
pnpm format:check
pnpm audit:deps
```

`pnpm check` is a readiness check, not a replacement for a build: it verifies tools,
installed package resolution, strict TypeScript configuration and build scripts,
valid app environments, actual database/Redis connections, migration hashes, and
HTTP responses on 3000/4000. It fails if app servers are not running. For an
infrastructure-only check, use `powershell -File scripts/check.ps1 -SkipHttp`.

The API test script runs isolated unit and HTTP-failure tests without requiring
services, followed by a small Node test of environment parsing. Live integration
tests additionally query Drizzle, ping Redis, check real HTTP health, and round-trip
a BullMQ test job. No database rows are deleted and Redis is not flushed.

Browser tests use a built Next server on the dedicated test port 3100 and Chromium
at desktop, tablet and mobile viewport sizes. Install the test browser once:

```powershell
pnpm --filter web exec playwright install chromium
pnpm build
pnpm test:browser
```

Reports, failure traces and screenshots are under `.local/`. Browser tests don't
operate your personal Chrome profile or require the interactive browser connector.
If browser downloads are unavailable and Google Chrome is already installed, run
`$env:PLAYWRIGHT_CHANNEL='chrome'` before `pnpm test:browser`. The test runner still
uses a fresh isolated profile. Clear that variable with `Remove-Item Env:PLAYWRIGHT_CHANNEL`
to return to Playwright's downloaded Chromium. Local font files avoid network
requests during both development compilation and production builds.

## Formatting and package boundaries

One root Prettier policy provides single quotes, trailing commas and LF endings.
`pnpm format` formats supported source/config/docs; immutable migration SQL and
metadata are excluded. Next ESLint and API Oxlint remain separate framework-aware
checks, not competing formatters. The API's existing format command uses the root
policy. App-local compiler versions and strict configurations are retained.

No shared packages are created without a real consumer. Web uses the existing `@/*`
alias. API ESM relative imports retain `.js` suffixes. VS Code defaults to the web
workspace SDK for editor services; each app's CLI typecheck/build remains authoritative.

## Git and dependency changes

The existing Git remote is retained and no commits or pushes are automatic. The
repository currently has an unborn `main` branch; review and create an initial
commit yourself after checking ignored secrets. No user identity is fabricated.

Commit `pnpm-lock.yaml` alongside manifests. `pnpm install --frozen-lockfile` validates
the dependency graph. The single root workspace file carries selective `allowBuilds`
rules. esbuild's required install step is allowed; telemetry/optional native builds
remain disabled where existing prebuilt packages work. No broad approvals are added.
