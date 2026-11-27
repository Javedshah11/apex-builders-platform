# Phase 3B — Real estate content and inventory

Phase 4 extends this module with managed visualization assets and building/floor/unit exploration; see [the visualization guide](PHASE_4_VISUALIZATION.md). Historical Phase 3B results below remain unchanged.

Phase 3C now adds customer relationship and appointment workflows on this foundation; see [the CRM guide](PHASE_3C_CRM.md). The results and scope below document the Phase 3B delivery.

Extends the existing Phase 2 portfolio and Phase 3A staff platform. All existing migrations, customer submissions, staff identities and sessions are preserved. Ports remain Next.js 3000, NestJS 4000, PostgreSQL 5435 and Redis 6385. No CRM, payments or advanced 3D selection are included.

## Operating instructions

From the repository root, with Docker Desktop running:

```powershell
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm dev
```

Use the existing administrator credentials at `/admin/login`. If the installation has never been bootstrapped, run `pnpm auth:bootstrap` in an interactive terminal and choose your own credentials. No default staff account is supplied. Do not start duplicate application processes if 3000/4000 are already listening.

Open **Developments & inventory** in the admin navigation:

1. Create a development with a unique slug. It starts as a draft. Choose Residential, Commercial, Mixed-use or Construction, a development status and demo classification. Location text is public only after an authorized editor explicitly marks it verified. Internal notes stay in the administration API.
2. Add buildings/towers with identifiers, types, designations, floor counts, descriptions, status, order and visibility.
3. Add units with optional building/floor-plan references, floor, configurable property type, bedrooms, area/unit, optional whole-currency price, description, amenities, specifications and visibility. Filter/search/sort and page through inventory. Bulk availability and visibility changes apply atomically to the selected project units.
4. Upload media, supply meaningful alt text and ownership/license/source information, choose purpose/order, and explicitly enable public visibility. Add required public attribution to the caption. Uploads start private by default. Use the library to edit metadata, download authenticated originals or remove unreferenced files.
5. Link uploaded floor plans or brochures in **Documents**. Public documents require public media. Select a public uploaded image as a project cover; choose None to clear it. New uploaded gallery images replace the legacy reference gallery; the editor can also hide the seeded reference gallery entirely.
6. Record dated construction milestones with optional explicitly entered percentage and photograph. Public/internal visibility is independent of project publication. Edit a milestone and inspect its full revision history. No completion date or percentage is calculated or invented.
7. An Admin or Super Admin publishes, unpublishes to draft or archives the development. Archiving retains inventory, staff assignments and historical inquiries/appointments. New public requests use published visible project/unit records only.
8. Use **Access** to assign/revoke active Project Managers. They can then operate only on those projects. Sales Agents use the separate **Approved inventory** read-only view.

## Administration screens

| Route                  | Purpose                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------- |
| `/admin/projects`      | Search/category/publication filters, paginated project directory and draft creation   |
| `/admin/projects/[id]` | Overview, Buildings, Units, Media, Documents, Amenities, Progress and Access sections |
| `/admin/inventory`     | Sales Agent approved inventory; published projects and visible units/buildings only   |

Existing login, workspace, staff and security pages remain. Forms use accessible labels, native controls, responsive grids, pending/error/success states and horizontally contained tables. The public site retains its existing visual design, adds dynamic category counts, document links, dated progress and nullable progress states, and safely handles empty galleries.

## Authorization and transaction design

Phase 3A cookie sessions, origin checks, CSRF, expiry, rotation and revocation are reused. Every protected endpoint declares a permission and uses `StaffGuard`. Database permissions remain intersected with code policy.

| Role                | Scope                                                                                                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SUPER_ADMIN / ADMIN | `property:read`, `property:write`, `property:publish`, `property:assign`; company-wide property operations                                                                             |
| PROJECT_MANAGER     | `property:read`, `property:write`; server-verified assignment required for every project/child read or mutation; no creation of company projects, publication or assignment management |
| SALES_AGENT         | `inventory:read`; no project workspace, internal notes, media management or inventory mutations                                                                                        |

All property mutations use Drizzle transactions with bound SQL parameters. The shared staff advisory lock serializes role/session/assignment checks with writes, preventing a stale actor from continuing after revocation or role change. The actor's active session and current database permission are rechecked inside the transaction. Related building, floor-plan and media IDs must belong to the same project. Child mutations also scope the target ID to its project. Bulk updates validate every selected row and transition before writing any changes; a failure rolls back all changes and audit events.

Significant project, building, unit, media, plan, amenity, assignment and progress actions insert the existing `security_audit` event with actor, project/record identifiers and timestamp. Progress revisions additionally persist complete snapshots and actor IDs in `progress_history`. Neither audit stream includes cookies/passwords or media binaries. Security activity remains available to the existing authorized staff roles.

## Inventory rules

- The same case-insensitive unit identifier may occur in different buildings. A unique expression index prevents duplicates in the same building, or within the project when no building is assigned. The older project-wide uniqueness index is replaced without deleting units.
- Demo projects can only store `Demo` availability. Operational projects cannot use `Demo`. Changing project classification does not silently convert existing inventory; an editor must explicitly reconcile records.
- New operational units start `Available` or `Withdrawn`. Allowed transitions: Available → Reserved/Withdrawn; Reserved → Available/Sold/Withdrawn; Sold → Withdrawn; Withdrawn → Available. Reapplying the same status is allowed. There is no payment or reservation automation.
- Building and floor-plan foreign keys prevent deleting referenced records. Unit references from inquiries/appointments prevent deleting those units. A conflict is returned; hide or archive instead. Progress records are retained and can be made internal.
- Area and price retain the existing integer storage model: positive whole area units and optional nonnegative whole currency amounts up to the PostgreSQL integer limit. Currency requires a three-letter uppercase code when a price is present. Fractional areas and minor-currency accounting require a future numeric-model migration.

## Media storage and security

`AssetStorage` defines put/read/remove and is injected through `ASSET_STORAGE`. `LocalAssetStorage` stores UUID-named files in repository `.local/media`, outside the frontend public directory. Replace the provider with a private object-storage implementation to move storage without changing controllers or project logic. Back up the media directory together with its database metadata. It is ignored by Git.

Uploads use validated base64 JSON within the existing CSRF-protected proxy. Maximum decoded size is 6 MiB. The Nest JSON parser is capped at 9 MiB; the frontend proxy allows the larger body only on the upload path and keeps ordinary property bodies bounded. Filenames are sanitized metadata and never become storage paths. Keys accept only UUID-like generated identifiers and PDF/WebP extensions.

Sharp decodes JPEG/PNG/WebP, rejects incompatible declared MIME, unsupported/animated images and inputs over 20 megapixels, strips source metadata, and re-encodes to WebP with a maximum 2400px edge. PDFs require a PDF signature and EOF marker, are restricted to document purposes, and are served as attachments with nosniff and sandbox headers. SVG, HTML, executable and video uploads are unsupported. PDF structure checks are not a malware scanner; add quarantine/antivirus/content inspection and ingress abuse limits before accepting untrusted production documents. Image decoding follows [Sharp's bounded-input API](https://sharp.pixelplumbing.com/api-constructor/).

Public `/api/media/:id` requires both an explicitly visible asset and a currently published parent. Private documents require the authenticated, scoped project file endpoint. The Next `/api/media/[id]` route proxies only that public check; it cannot bypass publication. Hiding/deleting a cover or visible-plan asset is blocked until the public reference is removed. Deletion also refuses references from progress/plan/cover records. Blob writes occur outside the SQL transaction with cleanup on write failure; a process crash can leave an unreachable orphan file. There is no automatic filesystem sweep or destructive cleanup job.

Previously public files may remain in client or image-optimizer caches after withdrawal; withdrawal prevents fresh origin access and is not a recall of bytes already distributed. Confidential documents must remain private throughout their lifecycle.

## Additive migrations

| Migration                         | Changes                                                                                                                                                                                                                                                           |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0003_worried_oracle.sql`         | Publication, internal notes, verification/update fields; extended categories; building details/visibility; unit details/visibility and scope uniqueness; document/media references; assignment, asset, progress and progress-history tables; property permissions |
| `0004_perpetual_ender_wiggin.sql` | Foreign keys from existing floor-plan and gallery asset references to managed assets                                                                                                                                                                              |

Both generated snapshots and journal entries are included. Migration 0003 explicitly preserves all existing Phase 2 project visibility; subsequently inserted projects default to draft. Demo seeding remains separate in `scripts/seed.mjs`, which explicitly publishes only newly inserted fictional seed projects and never overwrites existing operational records. The first three applied migration files are unchanged.

## API surface

All paths below are relative to `/api`. Mutations require the existing session, exact allowed Origin and CSRF header. JSON DTO validation rejects unknown properties. UUID route parameters, input lengths, enums, integer bounds and pagination are validated.

| Method             | Path                                              | Operation                                                 |
| ------------------ | ------------------------------------------------- | --------------------------------------------------------- |
| GET / POST         | `/admin/projects`                                 | Scoped paginated directory / create draft                 |
| GET / PATCH        | `/admin/projects/:projectId`                      | Workspace bundle / update presentation                    |
| POST               | `/admin/projects/:projectId/publication`          | Publish / draft / archive                                 |
| POST               | `/admin/projects/:projectId/assignments`          | Grant/revoke an active Project Manager                    |
| POST / PATCH       | `/admin/projects/:projectId/buildings[/:id]`      | Create/update building                                    |
| GET / POST / PATCH | `/admin/projects/:projectId/units[/:id]`          | Query/create/update units                                 |
| POST               | `/admin/projects/:projectId/units/bulk`           | Atomic status/visibility update, at most 100 IDs          |
| POST / PATCH       | `/admin/projects/:projectId/amenities[/:id]`      | Manage amenity names                                      |
| POST / PATCH       | `/admin/projects/:projectId/plans[/:id]`          | Link/edit document                                        |
| POST               | `/admin/projects/:projectId/media/upload`         | Validate, optimize and store upload                       |
| PATCH              | `/admin/projects/:projectId/media/:id`            | Edit media metadata                                       |
| GET                | `/admin/projects/:projectId/media/:id/file`       | Scoped authenticated file download                        |
| POST / PATCH       | `/admin/projects/:projectId/progress[/:id]`       | Save milestone and revision                               |
| GET                | `/admin/projects/:projectId/progress/:id/history` | Immutable-through-API revision records                    |
| DELETE             | `/admin/projects/:projectId/:kind/:id`            | Remove unreferenced buildings/units/amenities/plans/media |
| GET                | `/admin/inventory`                                | Approved inventory for Sales Agents                       |
| GET                | `/media/:id`                                      | Publication-checked public media                          |

Project list supports page/limit (maximum 100), search, category and publication. Unit list supports page/limit, identifier search, type, status, whitelisted sort and direction. Existing public `/projects` APIs are preserved and now filter publication and child visibility, return public documents/progress, and explicitly project safe public fields rather than spreading internal JSON.

The frontend staff proxy allowlists these paths/methods and supports binary file downloads. Successful content mutations through the dashboard synchronously expire the shared Next `portfolio` cache tag (`expire: 0`). The next public request reloads content, including a formerly missing project slug. Public units and files are uncached at the origin. Direct Nest API clients see current JSON immediately; they must coordinate frontend cache invalidation if bypassing the dashboard proxy, otherwise cached HTML can retain the normal 15-minute revalidation interval.

## Verification and changed files

Executed on 2026-11-25 against the existing local services. Test fixtures use unique identities/project slugs and remove only their own relational records, audit rows and generated media. No real staff credentials or customer records are deleted.

| Check                              | Actual result                                                                                                                                                  |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test`                        | 28 unit tests, 4 endpoint tests and 1 workflow test passed                                                                                                     |
| `pnpm test:integration`            | 5 database/Redis/queue integration tests passed                                                                                                                |
| `pnpm test:phase2`                 | 2 live public portfolio/submission suites passed                                                                                                               |
| `pnpm test:admin`                  | 2 bootstrap/authentication/staff-security suites passed                                                                                                        |
| `pnpm test:property`               | Full actual-HTTP property lifecycle suite passed, including assignment restrictions, duplicate scope, bulk rollback, safe deletion, media and revision history |
| Playwright with installed Chrome   | All 18 passed across desktop, tablet and mobile; zero unexpected, flaky or skipped tests                                                                       |
| API and frontend production builds | Passed                                                                                                                                                         |
| Lint, TypeScript and formatting    | Passed                                                                                                                                                         |
| Frozen lockfile install            | Passed; a transient Windows executable-shim lock on the first attempt resolved on retry                                                                        |
| `pnpm db:status`, API `db:check`   | Passed; all 5 applied migration hashes match, migration graph consistent                                                                                       |
| `pnpm check`                       | Passed; actual PostgreSQL query, Redis PONG, API dependency readiness and frontend HTTP                                                                        |
| `pnpm audit --prod`                | No known production dependency vulnerabilities                                                                                                                 |

This is 61 automated tests/suites in total. The browser property flow creates a draft, building, unit, optimized upload, public floor-plan link and dated milestone, inspects revision history, warms a missing public-detail cache, publishes and verifies the new public page/documents/progress, then archives and verifies public exclusion. Existing staff and public website workflows also pass. The property API suite additionally verifies failed bulk transactions leave every unit unchanged, cross-project IDs are rejected, private assets remain inaccessible, cover metadata updates propagate, public references block deletion, unreferenced child/media removal succeeds, and archival preserves a linked inquiry.

Initial verification exposed an array parameter expansion issue in the Drizzle SQL adapter, a request-time hook boundary required by Next's dynamic routes, and browser checks that assumed streamed not-found pages always carry HTTP 404. Those were corrected and the final cold production-browser run passed. Public JSON endpoints return 404 for draft/archived projects; browser assertions verify the rendered not-found state separately from the streamed HTML shell status. API watch-mode restarts were replaced with a stable built API during final browser verification.

Open `.local/browser-report/index.html` for the report and `.local/browser-results/` for screenshots. Each viewport's property test directory contains `property-workspace.png`; existing admin/login/staff and public website screenshots remain. Desktop and mobile property layouts were visually inspected.

New API module: `apps/api/src/property/{property.dto.ts,property.service.ts,property.module.ts,storage.ts,storage.spec.ts}`. Updated API schema, root module, setup parser, role policy/exports/tests and public portfolio service. Added migrations 0003/0004 and snapshots/journal. Added Sharp as the API's image-validation dependency and updated the lockfile.

New frontend routes: admin projects, project workspace, approved inventory and public media proxy. New reusable `components/admin/property-client.tsx`; extended admin navigation/CSS and staff proxy, root Suspense boundaries, tagged project adapter, public project detail/documents/progress, category filters and empty-gallery handling.

New tests: `scripts/property.test.mjs`, `apps/web/tests/property.spec.ts`, upload boundary tests; root `test:property` script. Updated demo seed, README and this guide.

## Operational limits

Local storage is single-host; shared/multi-instance deployment requires an object-storage provider, coordinated backups and an approved retention policy. Uploads are bounded in-memory JSON, intended for small architectural assets, not large video or batch archives. There are no resumable uploads, malware scanning, video processing, geolocation verification service, scheduled publishing, rich-text HTML editor or external search index. Location verification is an authorized editor's attestation. Project managers can edit assigned public content but cannot publish a draft; edits to an already published project apply immediately. A separate approval/version-preview workflow is not included.

Retain Phase 3A HTTPS, secure cookies, restricted database roles, audit protections, recovery and privacy requirements. This is a demonstration environment, not a certified production deployment. No new real-world development, completion date, stock image ownership or inventory availability is asserted by the application.
