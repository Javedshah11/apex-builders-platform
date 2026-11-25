# Phase 2: database-backed public website

## Implementation

The existing navy/gold, cream, editorial-serif homepage is retained. Corporate
routes `/about`, `/construction`, `/contact`, `/residential`, `/commercial` remain
alongside `/projects` and the four individual project routes. Primary navigation
uses real corporate pages. Server Components read a typed repository adapter;
the adapter now calls NestJS rather than returning the former in-memory dataset.
Next Cache Components cache public project content (default revalidation 15 minutes).
Unit inventory is fetched separately and is not represented as live sales inventory.

Reusable UI remains under `components/layout`, `ui`, `home`, `projects`, `shared`.
New `UnitExplorer` supports property-type filtering, identifiers, floor, area,
status, optional floor-plan links and unit-specific inquiries. Unconfigured prices
show **Price on request.** Floor plans have a relational model but no invented
architectural documents are seeded: the UI states when none has been supplied.
Global loading/error pages provide retry behavior. Category and status filters
operate on actual API-fed projects, including an empty-result message.

`InquiryForm` now persists general, project and unit inquiries and visit requests.
It includes native client validation, backend validation, consent, loading/errors,
a honeypot and stable idempotency keys for retries. Success displays only a server
reference after database insertion. A visit is a request, not a confirmed booking;
no email or WhatsApp delivery is claimed. Public records have no anonymous read API.
Demo/stock disclosures remain visible throughout the site.

## Database

Additive migration: `apps/api/drizzle/0001_certain_nova.sql`, with its generated
snapshot and journal entry. The original migration remains unchanged.

- `apex.developments`: UUID, unique slug, category/status checks, demo flag, content,
  creation timestamp and category/status index. Editorial presentation content is
  JSONB; queryable identity/category/status fields are relational columns.
- `apex.buildings`: project FK, unique project/building name.
- `apex.property_units`: project/building/floor-plan FKs, unique identifier per
  project, area/price/status checks, indexed project/type, optional price/currency.
- `apex.floor_plans`: project FK, name and optional document URL.
- `apex.project_media` / `apex.project_amenities`: project FKs, uniqueness constraints.
- `apex.customer_submissions`: shared inquiry/appointment lifecycle with kind check,
  project/unit FKs, contact information, consent, optional requested visit date,
  timestamp, unique idempotency UUID and project/time index.

Appointments require a future date. Unit submissions must reference the selected
project. The insert uses a database unique constraint for atomic deduplication;
retrying the same key/payload returns the same reference, while changed payloads
receive HTTP 409. All query inputs are parameterized.

## API

| Endpoint                        | Behavior                                                                            |
| ------------------------------- | ----------------------------------------------------------------------------------- |
| `GET /api/projects`             | Database list; category, status, page and limit (maximum 100)                       |
| `GET /api/projects/:slug`       | Project, relational gallery, amenities, buildings and floor plans; unknown slug 404 |
| `GET /api/projects/:slug/units` | Paginated units, optional exact property type filter                                |
| `POST /api/inquiries`           | Validated persisted inquiry; returns reference and received status                  |
| `POST /api/appointments`        | Same lifecycle plus validated future requested date                                 |
| `GET /api/health`               | Existing real PostgreSQL/Redis health endpoint retained                             |

Submission DTOs reject unknown fields, missing consent, invalid email/UUID/date,
oversized strings and filled honeypots. Nest Throttler limits public submissions
to 30 requests per minute per route/tracker. The Next same-origin proxy exposes
only the permitted public paths, rejects cross-origin POSTs and oversized bodies,
uses a backend timeout, and sanitizes upstream server errors. It does not forward
untrusted client IP headers. Consequently proxied submissions share the server's
tracker bucket in this single-instance development deployment.

## Seed and configuration

```powershell
pnpm db:migrate
pnpm db:seed
pnpm dev
```

`scripts/seed.mjs` reads `infra/demo-projects.json`. It transactionally inserts four
fictional concepts plus media, amenities, a demo building per project and sample
units. A conflicting project slug is skipped entirely; existing editorial or
customer records are never overwritten. It was run twice to verify idempotence.
All seed units use **Demo** status and null pricing. Category/status values are
constrained enumerations rather than mutable lookup tables.

Optional new frontend **server-only** setting: `API_URL`, default
`http://127.0.0.1:4000`. The public frontend origin remains `NEXT_PUBLIC_SITE_URL`.
No secrets or ports were overwritten. Build/prerender needs the seeded API running.
PostgreSQL remains on 5435, Redis on 6385, API on 4000, website on 3000.

## Verification

Executed: frozen dependency install; both application TypeScript checks and lint;
production builds; existing 17 API unit, 4 HTTP, 5 live infrastructure and 1 workflow
test; migration consistency and applied-hash verification; actual PostgreSQL/Redis
connections and `/api/health`.

`pnpm test:phase2` adds two actual-HTTP suites covering database-backed projects,
pagination/filtering, units, 404/validation responses, persisted inquiry and visit
records, duplicate-request handling and inaccessible public customer reads.
The tests verify PostgreSQL rows and delete only returned references paired with
their unique test email.

Playwright coverage extends the existing website suite with category pages, unit
filtering, persisted inquiries and visit requests, client validation, and exact-ID
database cleanup of test records. Screenshots/report files are under `.local/`.
An initial test run identified a same-origin host normalization bug; the proxy was
corrected before final re-verification. The corrected suite passed **12 of 12**
tests across desktop (1440px), tablet (820px) and mobile (390px), including real
inquiry and appointment persistence and cleanup. The 27 existing automated tests
and two new live API suites also passed. Both production builds, lint, TypeScript,
formatting, frozen dependency installation and migration checks passed. The final
homepage wording change only replaces the obsolete preview CTA text.

## Changed files

New: `infra/demo-projects.json`, `scripts/seed.mjs`, `scripts/phase2.test.mjs`,
`apps/api/src/portfolio/portfolio.module.ts`, the generated `0001_certain_nova.sql`
and `meta/0001_snapshot.json`, web `app/api/public/[...path]/route.ts`,
`components/projects/unit-explorer.tsx`, `app/error.tsx` and `app/loading.tsx`.

Updated: API schema/root module and migration journal; web project repository,
shared inquiry form, listing filters, project listing/detail, contact/disclosures
and homepage inquiry copy; browser tests; public environment template; root
package scripts, README and architecture/implementation documentation. No files
were moved in this pass. Existing corporate page implementations are retained.

## Limits and production requirements

- No real prices, approvals, locations, inventory, floor-plan documents, confirmed
  bookings, payment handling, admin interface or message-delivery integration.
- Rate limits are process-local and proxy traffic shares a tracker. A production
  multi-instance deployment requires trusted-proxy configuration, distributed
  rate-limit storage and stronger bot-abuse controls.
- Configure TLS, secrets management, restricted database roles, retention/deletion
  policies, a verified privacy contact and authenticated staff workflows before
  collecting real customer information. The development database is not a
  production customer-data deployment.
- Existing development-tool dependency advisories remain documented in
  `ENVIRONMENT_AUDIT.md`; no new dependency was installed for this phase.
- Accessibility uses labels, native controls, focus states, gallery dialogs,
  live form status and reduced-motion behavior. No new WebGL runtime is loaded.
