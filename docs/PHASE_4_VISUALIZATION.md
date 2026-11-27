# Phase 4 — Property visualization

## Architecture and coverage

Implemented in the existing property module, project detail pages and authorized project workspace. Availability, price, area and unit identity remain authoritative in `apex.property_units`; visualization records contain associations and presentation metadata only. Authentication, CRM, queues, storage abstraction and infrastructure ports are reused.

The four demonstration project pages now offer building/floor/unit exploration. No genuine architectural GLB models or property panoramas were available in the repository. The default accessible 2D selector works independently of WebGL; the optional 3D view uses explicitly labeled generic selection shapes when no validated model is configured. Generic shapes express neither dimensions nor real unit locations. No photograph is repurposed as a panorama. The ordinary project gallery remains accessible from the explorer.

Automated tests create temporary original diagnostic triangle geometry, a synthetic plan and two-color equirectangular projections. These are labeled synthetic, represent no actual development, and are removed with their exact fixture records after testing. They are not published as permanent property marketing assets. Existing project classification and sample inventory are preserved.

## Components and data flow

- `components/projects/property-explorer.tsx`: fetches current explorer metadata, paginated unit results, accessible building/floor selectors, unit details and existing inquiry form. The existing `unit-explorer.tsx` entry point delegates here.
- `visual-canvas.tsx`: dynamically imported only after a visitor requests 3D or a supported tour. React Three Fiber Canvas, Three.js GLTFLoader, Drei OrbitControls, node picking and material highlighting. Buttons expose rotation, elevation, zoom, reset and fullscreen without requiring pointer gestures. A scene error/context loss returns visitors to the 2D controls.
- `floor-plan-viewer.tsx`: authorized media fetch, image/PDF preview, bounded zoom, pointer pan, keyboard-scroll region, fullscreen, metadata and downloadable source. Object URLs are revoked on unmount. PDF preview uses the browser's native support; the download remains available when embedded preview is unsupported.
- `visual-types.ts`: public response/selection types.
- `components/admin/visual-admin.tsx`: the existing project workspace's Visualization section, asset references, explicit mapping controls, floor records/plans and panorama scenes. Uses the established CSRF-aware property request helper and forms.

The initial 2D view loads no WebGL bundle or model. Building and floor selections send database UUIDs to the server; the response is joined to actual visible units for that building and numeric floor. Inventory pagination is explicit (20 by default, 100 maximum). The existing property-type filter is preserved and applied by the server using actual configured public unit types. Unassigned or floor-unspecified units remain discoverable through All buildings / All floors. Availability refreshes every 30 seconds while the document is visible, on window focus and on manual refresh. Failed inventory reads clear displayed units rather than retaining unverifiable availability. Mapped units outside the current page are retrieved by their stable ID and use the same refresh path; Show all units and Close unit details return to ordinary browsing. This is polling, not instantaneous push synchronization; an inquiry is not a reservation.

Inquiry forms now receive actual project slugs from project data rather than deriving custom slugs from display names. Selected-unit inquiries preserve the existing public submission and CRM capture flow.

## Supported assets and preparation

All uploads retain the established 6 MiB decoded limit, bounded JSON/base64 upload path, license/source field, accessible description, caption and private-by-default setting. Files remain outside Next's public directory and are served through publication-aware media APIs.

### Architectural models

Supported format: **GLB containing glTF 2.0**, with exactly one embedded binary buffer and one scene. JSON `.gltf` files with external dependencies are deliberately unsupported. Supported models are static untextured triangle meshes with optional normals and simple PBR material factors. Every node needs a unique name matching `[A-Za-z0-9_.-]{1,100}`. Flatten authoring metadata, strip unused nodes and export named building/floor/unit groups. Material colors can be used to communicate form.

Validation checks the container/chunk lengths, bounded JSON, buffer/accessor ranges, component types, finite geometry, node graph, duplicate names, primitive indices, resource counts and material bounds. External URIs, images/textures, animations, skins, decoder extensions and remote imports are rejected. Limits include 400 nodes, 200 meshes/primitives, 200,000 rendered triangles, 300,000 geometry vertices and 400 draw calls. Excessively large assets should be simplified offline, not loaded into the visitor's browser. Draco/KTX/meshopt support is intentionally not enabled because it would enlarge the decoder/import attack surface for this initial bounded profile.

`model.ts` validates once at upload and persists node names, parent relationships and geometry counts in managed asset metadata. It is a format/profile validator, not malware scanning or an architectural accuracy certification.

### Plans and panoramas

Plans reuse managed JPEG/PNG/WebP and PDF uploads, floor-plan records and unit associations. Images are decoded and optimized by Sharp; PDFs retain existing signature/EOF validation and attachment responses. Native PDF preview behavior varies across browsers. Production PDF ingestion still requires quarantine/scanning/content inspection; do not treat signature checks as malware protection.

Panoramas require JPEG/PNG/WebP with a **2:1 equirectangular projection**, 512–4096px wide and up to 20 megapixels at decode. They retain the 2:1 projection through re-encoding, with an upper output size of 4096×2048. Select the Panorama media purpose explicitly. The uploader must verify that the source actually is a panorama; aspect ratio alone cannot establish this. Supply a truthful caption, ownership/license record and scene description. The software does not convert a conventional photograph into a tour.

No 3D unit interior is fabricated. A unit can highlight suitable geometry in an actual configured model; separately authored unit interior models, hotspots and architectural measurements are outside this phase.

## Mapping and publication rules

1. Create or reuse a building, units and optional floor plans in the existing property workspace. Inventory saves create stable floor rows from actual building/floor values; the migration backfills the same association for existing units. No floors are inferred from area, photographs or a building's declared floor count.
2. Upload a licensed model with purpose Model. Upload genuine panorama files with purpose Panorama, or a plan with purpose Floor plan. Media visibility is explicit.
3. Open Visualization. Choose the model in Explicit model mappings, add named-node mappings and save. A valid mapped building is required. Mappings use existing building/unit UUIDs and stable floor UUIDs. A node and record may occur once. Cross-project, absent and hidden references are rejected. Floor/unit nodes must descend from their own mapped building, and units must descend from their mapped floor when one exists.
4. Configure stable floor labels, plan references and visibility. A floor's building/level identity cannot be reassigned; create another floor for a distinct identity. Plans require appropriate public managed media when visible.
5. Configure model description/accuracy disclosure and public mapping status. Create/edit tour scenes with title, description, order and visibility. Assets must be public-ready before linking a public visualization. Draft model configurations also validate references; incomplete mappings are not silently published.
6. Admin/Super Admin publication of a project validates its visible model configuration. Project Managers retain assigned-project write access and cannot publish a draft project. Editing an already published project retains Phase 3B's immediate-update semantics.

Model configurations have optimistic versions; stale edits receive 409. All writes reuse the shared staff transaction lock, current session/role checks, project scope, parameterized Drizzle transactions and security audit events. There are no new role permissions. Sales Agents have no authoring access. Frontend controls are supplementary; backend checks are authoritative.

Public model downloads require visible media, a published parent, a visible model configuration and currently valid mappings. Panorama downloads additionally require a visible scene. Hidden/stale mappings suppress the whole model, rather than serving potentially misleading partially mapped geometry. The 2D inventory remains usable. Private files remain accessible only through the existing scoped authenticated download endpoint. Previously downloaded bytes cannot be recalled from client caches; confidential assets must stay private throughout their lifecycle.

## APIs

All paths below are relative to `/api`. Protected writes reuse exact Origin and CSRF validation. DTOs reject unknown fields and validate UUIDs, lengths, mapping arrays, integer ranges, visibility and versions.

| Method       | Path                                             | Purpose                                                                                          |
| ------------ | ------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| GET          | `/projects/:slug/explorer`                       | Published buildings, stable floors/public plans, validated model mapping, public panorama scenes |
| GET          | `/projects/:slug/explorer/units`                 | Current units filtered by optional buildingId, floorId, unitId or property type; page/limit      |
| GET          | `/admin/projects/:projectId/visualization`       | Scoped configuration, floor/scene records, mapping selectors                                     |
| POST         | `/admin/projects/:projectId/visualization`       | Versioned model configuration and explicit mappings                                              |
| POST / PATCH | `/admin/projects/:projectId/visual-floors[/:id]` | Floor identity/label/plan/visibility configuration                                               |
| POST / PATCH | `/admin/projects/:projectId/panoramas[/:id]`     | Scene title/asset/description/order/visibility                                                   |

The existing media upload and download APIs are extended; no arbitrary asset URL import endpoint is added. Public and staff Next proxies allowlist the new paths and remain no-store for current inventory/media. Model-mapping request bodies have a bounded 120,000-character proxy limit to accommodate up to 400 validated mappings; ordinary writes retain the existing smaller bound and upload limits are unchanged. Successful dashboard mutations invalidate the existing portfolio tag. Direct API edits retain the Phase 3B cache-invalidation coordination requirement for server-rendered marketing content; explorer reads are uncached.

## Database and storage

Additive migration `0009_broken_gravity.sql` adds:

- `media_assets.metadata` and expanded purpose check for model/panorama.
- `visual_floors`: stable ID, project/building, numeric level, label, optional existing plan and visibility; unique building/level constraint and bounded levels. Removing an unreferenced building removes its derived floor rows; existing building/unit restrictions still apply.
- `visualizations`: project-unique model asset reference, explicit mappings JSON, description, visibility and optimistic version.
- `panorama_scenes`: existing managed asset reference, title, description, order and visibility.
- A backfill from distinct existing unit building/floor pairs, preserving unit records and all previous migration files. Drizzle snapshot/journal accompany it.

JSON mapping references are validated against current scoped database rows on writes, project publication and public model reads. Removing/hiding a referenced inventory record disables public model delivery until mappings are reconciled. Model/scene asset and floor-plan foreign keys prevent removal of referenced files. There is no destructive reset or model migration of availability.

The existing `AssetStorage` boundary is unchanged; local storage adds a validated UUID `.glb` extension. Local files are single-host development storage. Shared object storage, quarantine/malware scanning, coordinated backups and multiple-instance deployment remain future provider/infrastructure work. Never publish arbitrary filesystem paths, remote model URLs or credentials.

## Performance and accessibility

Canvas is opt-in and code-split in a Client Component following the installed Next lazy-loading guidance. `frameloop="demand"` renders on interaction; it changes to `never` when the viewer is offscreen or the document hidden. DPR is capped at 1.5, antialiasing/postprocessing/shadows/automatic rotation are disabled, and assets have explicit upload/complexity bounds. Model geometry/materials and panorama textures are disposed on unmount. Previous canvas cleanup is not treated as a new viewer failure. Fetches are aborted on unmount and plan object URLs revoked. One WebGL view is active at a time.

Performance references: [React Three Fiber on-demand rendering](https://r3f.docs.pmnd.rs/advanced/scaling-performance), [Three.js GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html), and [Three.js cleanup](https://threejs.org/manual/pages/cleanup.html). No auto-motion, scroll hijacking, rotating camera or motion-dependent selection is required; reduced-motion users have the same static controls.

Native labeled selects and buttons support keyboards and touch. Selection does not depend on color, canvas picking or hover. Visible unit status text, image descriptions, live loading/error feedback, plan download alternatives, scrollable plan regions and mobile layout are retained. Fullscreen depends on browser support and user activation; basic browsing never requires it. Screen readers use the semantic controls and unit details rather than interpreting 3D geometry.

## Verification

Final verification completed on **2026-11-27** against the existing local APEX services. **92 automated tests/suites passed**, including all 33 browser tests, with no browser skips or retries. Tests create UUID-scoped fixtures and remove only their own data. Final database checks retained the four original projects and the active original Super Admin; customer fixtures, model configurations, scenes and notices were absent after cleanup.

| Check                              | Actual result                                                                                                         |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `pnpm test`                        | 35 unit tests, 4 endpoint tests and 1 workflow test passed                                                            |
| `pnpm test:integration`            | 5 PostgreSQL/Redis/BullMQ integration tests passed                                                                    |
| `pnpm test:phase2`                 | 2 actual-HTTP portfolio/submission suites passed                                                                      |
| `pnpm test:admin`                  | 2 bootstrap/authentication/security suites passed                                                                     |
| `pnpm test:property`               | Full property lifecycle, assignment, inventory, media and publication suite passed                                    |
| `pnpm test:crm`                    | 3 business-time/DST tests and 1 actual-HTTP CRM suite passed                                                          |
| `pnpm test:visualization`          | 4 GLB boundary tests and 1 actual-HTTP visualization/security suite passed                                            |
| Installed Chrome / Playwright      | **33 passed in 3.1 minutes** across desktop 1440px, tablet 820px and mobile 390px                                     |
| API and frontend production builds | Passed; 29 frontend routes built                                                                                      |
| TypeScript / lint / formatting     | Passed                                                                                                                |
| Drizzle graph / applied hashes     | Passed; all 10 migration hashes match local files                                                                     |
| Frozen dependency install          | Passed; no new dependency added                                                                                       |
| Production dependency audit        | No known vulnerabilities found                                                                                        |
| `pnpm check`                       | Passed: authenticated PostgreSQL query, Redis PONG, API dependency readiness and frontend HTTP on the preserved ports |

The browser run includes the existing staff, CRM, property and website workflows plus four visualization scenarios on every viewport: bounded mapping payload/authentication checks; floor/unit/plan/model/panorama/inquiry/admin flow; WebGL-disabled keyboard fallback; and model picking of a unit outside the first 20 results, authoritative availability refresh, returning to all units and closing focused details. It verifies public inquiry persistence with a custom project slug, native PDF downloads, mouse dragging, touch tapping, accessible camera buttons, reduced-motion mode and viewport containment. Native PDF previews remain browser-dependent; a download is always available.

API tests validate mapping IDs and hierarchy, stale versions, model upload boundaries, rejected ordinary-image panoramas, current PostgreSQL availability, public/private asset delivery, assigned Project Manager scope, Sales Agent denial and project withdrawal. They use real HTTP and relational queries, not mocked availability.

Initial regression runs found and corrected canvas-unmount fallback handling, custom-slug inquiry binding, the preserved property-type filter, focused-unit refresh behavior and mapping proxy payload bounds. Test cleanup now withdraws temporary projects through the publication/cache-invalidation path before exact fixture removal and removes notices addressed to temporary staff. This prevents fixtures from contaminating later public-page or staff tests. Existing third-party test/runtime warnings about module typing, color flags and Three.js Clock deprecation do not affect the passing results; no dependency or password policy was weakened to suppress them.

### Measured diagnostic performance

The browser measurements in each viewport's `performance.json` record **zero managed visualization media requests before interaction**. Normal project imagery still loads as usual. Time from requesting 3D to the viewer's reported-ready state was:

| Viewport | Local diagnostic ready time |
| -------- | --------------------------- |
| Desktop  | 644 ms                      |
| Tablet   | 728 ms                      |
| Mobile   | 667 ms                      |

These are unthrottled local Chrome measurements using a tiny original synthetic GLB and diagnostic panoramas. They establish deferred loading and working interaction, not production-model FPS, network or physical-device GPU guarantees. Real supplied models must be profiled within the documented size, node, triangle, draw-call and DPR bounds. An unchanged model URL is reused during availability refreshes, and changing model/scene resources disposes the previous scene.

The HTML report is `.local/browser-report/index.html`. Visualization workflow folders under `.local/browser-results/` contain `building-explorer.png`, `panorama-viewer.png`, `pdf-plan.png`, `visualization-admin.png` and `performance.json` for each viewport. Desktop and mobile imagery/layouts were visually reviewed. Screenshots use only temporary synthetic test assets, not production customer data.

## Changed files

| Area              | Files                                                                                                                                                                                                                               |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backend           | `apps/api/src/property/model.ts`, `visual.dto.ts`, `visual.rules.ts`, `visual.rules.spec.ts`, `visual.types.ts`; extended `property.service.ts`, `property.module.ts`, `property.dto.ts`, `storage.ts` and `src/database/schema.ts` |
| Migration         | `apps/api/drizzle/0009_broken_gravity.sql`, `meta/0009_snapshot.json`, appended migration journal entry                                                                                                                             |
| Public components | `apps/web/src/components/projects/{property-explorer,visual-canvas,floor-plan-viewer,visual-types}.tsx/ts`; existing `unit-explorer.tsx` delegates to explorer                                                                      |
| Admin             | New `apps/web/src/components/admin/visual-admin.tsx`, extended existing `property-client.tsx`                                                                                                                                       |
| Integration       | Public/staff API proxies, public `globals.css`, shared inquiry form, homepage/contact/project-detail slug bindings                                                                                                                  |
| Tests             | `scripts/{visual-fixture,visualization.test,model.test}.mjs`, `apps/web/tests/visualization.spec.ts`, precise existing website filter selector and fixture-only admin cleanup, root `test:visualization` script                     |
| Documentation     | This guide, README and Phase 3B cross-reference                                                                                                                                                                                     |

No dependency was added. Existing earlier migrations and the real administrator account are preserved.

## Known limits

Genuine architectural models, floor-plan artwork and property panorama photography must be supplied and licensed by the operator. The permanent four-project demonstration uses existing inventory and clearly labeled illustrative/fallback views. Diagnostic test assets are not permanent project assets. There is no architectural surveying, reservation/payment transaction, raycast-based inferred unit position, BIM ingestion, textured/compressed GLB decoding, native `.gltf` external import, VR/XR mode, interior model authoring or external tour provider. The admin mapping selector is bounded to 1,000 units and public tours to 30 scenes; larger catalogs need selector search/pagination. Availability polling is bounded-staleness browsing, not a booking lock. Desktop, tablet and mobile tests use installed Chrome with viewport/touch emulation; physical-device GPU testing and iOS/Safari PDF/fullscreen behavior still need deployment-specific verification. Existing production security, media scanning, storage and accessibility review responsibilities remain.
