# Project structure

```text
apps/
  web/
    public/images/              Licensed illustrative architectural photos
    public/icon.svg             Original demo brand icon
    src/app/                    App Router pages, root layout and global styles
      projects/[slug]/          Four generated fictional project routes
      disclosures/              Demo and media explanations
    src/components/
      ui/                       Brand, arrows, buttons, labels and demo notices
      layout/                   Navigation and multicolumn footer
      home/                     Homepage-specific animation lifecycle
      projects/                 Project cards and category filter controls
      shared/                   Gallery dialog and local inquiry preview
    src/lib/projects.ts         Typed project data and replaceable repository adapter
    tests/                      Playwright navigation and viewport tests
    playwright.config.ts        Isolated browser test server/configuration
  api/
    src/config/                 Validated backend environment
    src/database/               Pool, Drizzle schema and reusable module
    src/redis/                  Reusable bounded Redis connection lifecycle
    src/queues/                 Lazy BullMQ producer foundation
    src/health/                 Real dependency readiness endpoint
    test/                       HTTP and actual-infrastructure tests
    drizzle/                    Existing SQL, snapshots and migration journal
packages/                       Future shared packages, only when actually needed
infra/compose.yml               Existing named PostgreSQL/Redis services and volume
scripts/                        Setup, check, startup, inventory and parser test
docs/                           Living architecture and operational documentation
.vscode/                        Workspace tasks and editor recommendations
```

The component regrouping preserves functionality and updates every affected import.
Next page conventions and Nest module folders are retained. New folders such as
authentication, stores, hooks, model assets and shared UI packages should be created
when there is actual functionality to put in them, not as empty scaffolding.

`node_modules`, `.next`, `dist`, coverage, `.local` verification output, logs,
TypeScript build caches and real environment files are ignored. Root formatting
also excludes immutable migration files and generated assets. Application `.env`
templates are intentionally versionable.
