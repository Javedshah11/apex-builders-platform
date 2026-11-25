# Repository and environment audit — 24 November 2026

## Environment found

| Tool           | Verified version / status                                              |
| -------------- | ---------------------------------------------------------------------- |
| Node.js        | 24.19.0                                                                |
| npm            | 11.17.0                                                                |
| pnpm           | 11.22.0                                                                |
| Git            | 2.55.0.windows.3                                                       |
| Docker Engine  | 29.7.2, Linux containers                                               |
| Docker Compose | 5.3.1                                                                  |
| Frontend       | Next.js 16.4.6, React/React DOM 19.3.0, TypeScript 5.9.3               |
| Backend        | NestJS 12.6.0, TypeScript 6.0.3                                        |
| Database       | Existing PostgreSQL 17 container, authenticated SQL successful on 5435 |
| Redis          | Existing Redis 7 container, actual PING/PONG on 6385                   |
| Git repository | Existing remote retained; unborn main branch, no commits created       |
| VS Code        | Existing installation; workspace settings/tasks/recommendations added  |

All declared app dependencies resolve from their respective workspaces. The root
workspace lists `apps/*` and `packages/*`; there are two apps and no useful shared
runtime package yet. Both compiler configurations remain strict. No major package
upgrades were performed. The frozen lockfile install passes. The full installed
package inventory is reproduced at the end of this report.

## Findings and changes

- Added package-manager/engine declarations and Windows-compatible root workflow
  commands. `pnpm run setup` is required because bare `pnpm setup` is reserved by
  pnpm itself; this was confirmed through `pnpm help setup`.
- Added checked PowerShell setup/start/check scripts and a Node environment audit
  that reuses the API's existing validation function. Native command failures exit
  nonzero. Existing environment files are preserved; missing frontend local config
  is prepared from a public-only template.
- Root setup uses a frozen install and starts only the existing APEX Compose
  services. No automatic migration application, volume deletion, reset or unrelated
  container operation is used.
- Consolidated the nested web workspace settings into the root workspace file.
  Existing selective approvals were retained: esbuild enabled; optional native
  builds/telemetry remain explicitly disabled. Working prebuilt packages were
  verified by lint, build and responsive image loading.
- Added one root Prettier policy and VS Code configuration. Framework lint systems
  stay intact: Next ESLint and API Oxlint. API watch output is preserved so one
  process does not clear the combined development log.
- Grouped existing web components and rewrote affected imports. No empty business
  modules or shared packages were introduced. Migration files are excluded from
  formatting; their stored hashes still match the database journal.
- Fixed a real development startup failure: remote Google font fetching caused
  Turbopack font-resolution errors. The unchanged Latin WOFF2 files from the existing
  successful build are now checked in with OFL notices and loaded using
  `next/font/local`. Typography and public website behavior are retained.
- Added a small Playwright test configuration using an isolated server on port 3100. Google Chrome's installed test channel is available as a fallback when
  downloading Playwright Chromium is blocked or stalls.

## Dependencies

The existing application libraries were already installed. Prettier 3.10.1 was
already present in the API and was made directly available at the root using the
same version. `@playwright/test` 1.65.1 is the only new test-tool dependency; it
supports the requested browser verification. No extra process-runner dependency
was needed: pnpm's parallel foreground runner manages the two app scripts.

No broad upgrade or vulnerability override is retained. A targeted same-major
undici override was evaluated, but it triggered full registry resolution with
repeated network failures; the working locked dependency graph was retained and
revalidated by an offline frozen install.

## Security/dependency audit

The registry audit of **production dependencies reports zero advisories**. The full
development dependency graph reports 24 advisories: 8 high, 11 moderate, 5 low,
0 critical. These are under `@nestjs/mau` (undici 6.20.1 and tmp 0.0.33 through
inquirer/external-editor) and Drizzle Kit's deprecated esbuild-kit chain (esbuild
0.18.20). The application's direct esbuild consumers use newer versions as well.

These findings remain open; a passing build is not a claim that the development
toolchain is vulnerability-free. Address them in a focused toolchain update with
deployment/migration compatibility checks. Do not expose development servers to
untrusted networks or run deployment tooling against untrusted inputs. No audit
threshold, advisory ignore or global security policy was weakened.

Raw local verification artifacts are ignored under `.local/`: package inventory,
full and production audit JSON, browser reports, screenshots and failure traces.
Environment values and secret contents are not included in the report.

## Verification results

| Check                                             | Actual result                                                       |
| ------------------------------------------------- | ------------------------------------------------------------------- |
| `pnpm run setup`, repeated                        | Passed; existing API/web local env files preserved                  |
| `pnpm install --frozen-lockfile`                  | Passed; workspace already up to date                                |
| Offline frozen-lockfile install                   | Passed, preserving the working graph                                |
| `pnpm build` after local-font repair              | Both NestJS and Next.js production builds passed                    |
| `pnpm lint`                                       | API Oxlint and web ESLint passed                                    |
| `pnpm typecheck`                                  | API TypeScript and Next route typegen/TypeScript passed             |
| `pnpm format:check`                               | Passed                                                              |
| `pnpm test`                                       | 17 API unit + 4 HTTP + 1 workflow parser test passed                |
| `pnpm test:integration`                           | 5 live database/Redis/HTTP/BullMQ tests passed                      |
| `pnpm test:browser` with installed Chrome channel | 9 passed across desktop/tablet/mobile                               |
| `pnpm check` while dev servers are ready          | Passed, including actual SQL/PING and HTTP checks                   |
| `pnpm db:status` / Drizzle consistency check      | 1 local / 1 applied migration; hashes match; history consistent     |
| Root `pnpm dev`                                   | Started web on 3000 and API on 4000 together                        |
| Duplicate startup                                 | Nonzero refusal when 3000/4000 occupied; existing servers untouched |
| `scripts/start.ps1 -DryRun`                       | Passed with free app ports; no child services started               |
| Ctrl+C cleanup                                    | Both app listeners released; Docker services remained running       |
| Production dependency audit                       | Zero advisories                                                     |
| Full development dependency audit                 | Nonzero finding: 24 advisories, detailed above                      |

Browser assertions cover homepage/navigation, reloadable URL category filtering,
all four project details, progress and selected inquiry values, modal gallery
controls, local inquiry preview, branded not-found content, and no horizontal
overflow at 1440, 820 and 390 pixels. The initial selectors were corrected to
exclude inactive pages retained in Next.js Activity; these were test fixes rather
than duplicate visible content. Screenshots visit lazy-loaded images before capture
to verify media delivery. Reports/screenshots are retained under `.local/`.

The Playwright-managed Chromium download stalled on the CDN in this environment;
tests ran successfully through installed Google Chrome using a new isolated profile.
Firefox/WebKit, real mobile hardware, production deployment, load testing and
physical container-outage recovery were not tested. `infra:down` was inspected but
not executed during the audit to avoid an unnecessary service interruption.

The explicit root `pnpm db:migrate` command also passed as an idempotent run.
A subsequent `pnpm db:status` still reported one applied migration with the same hash.

## Files created, moved and updated

Created:

- Root `README.md`, `.env.example`, `.editorconfig`, `.gitattributes`,
  `.prettierrc.json`, `.prettierignore`.
- `.vscode/settings.json`, `extensions.json`, `tasks.json`.
- `scripts/common.ps1`, `setup.ps1`, `check.ps1`, `start.ps1`,
  `environment.mjs`, `workflow.test.mjs`.
- `apps/web/.env.example`, ignored `apps/web/.env.local` (only when absent),
  `playwright.config.ts`, `tests/website.spec.ts`.
- `apps/web/src/assets/fonts/`: Manrope Latin, Cormorant Garamond Latin normal/italic
  WOFF2 files and full `OFL.txt` with both copyright notices.
- `docs/ARCHITECTURE.md`, `DEVELOPMENT.md`, `PROJECT_STRUCTURE.md`, and this report.

Moved with imports updated:

| Previous file under `apps/web/src/components/` | Current path below that directory |
| ---------------------------------------------- | --------------------------------- |
| ui.tsx                                         | ui/index.tsx                      |
| navigation.tsx                                 | layout/navigation.tsx             |
| footer.tsx                                     | layout/footer.tsx                 |
| animations.tsx                                 | home/page-animations.tsx          |
| project-card.tsx                               | projects/project-card.tsx         |
| project-filters.tsx                            | projects/project-filters.tsx      |
| gallery.tsx                                    | shared/gallery.tsx                |
| inquiry-form.tsx                               | shared/inquiry-form.tsx           |

Updated root/app manifests, lockfile, root workspace settings, `.gitignore`, web
`.gitignore`, API `tsconfig.json`, web layout font loading and route/component imports.
Removed redundant `apps/web/pnpm-workspace.yaml` and the API-local Prettier policy
after preserving their useful settings centrally. Existing supported source/config
and documentation files were formatted with the root policy; content and working
module conventions were preserved. Existing SQL migration history and real API
environment files were retained without rewriting. Compose received formatting
only; ports, service definitions, volume identity and credentials remain unchanged.

## Run the repository

```powershell
pnpm run setup
pnpm db:status
# Only if reviewed migrations are pending:
pnpm db:migrate
pnpm dev
# In another terminal once startup completes:
pnpm check
```

See [README.md](../README.md) for all root commands and
[PROJECT_STRUCTURE.md](./PROJECT_STRUCTURE.md) for the final directory tree.

## Installed package inventory

```text

```
