# Phase 3C — CRM, pipeline and appointments

Extends the existing APEX inquiry, staff, project-assignment and appointment-request infrastructure. No database reset, customer import duplication, default credentials, infrastructure-port changes, payments, commission calculation or automatic external communication was introduced.

## Operation

Use the repository's pinned Node/pnpm versions. With Docker Desktop running, apply additive migrations and start the existing stack:

```powershell
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm dev
```

If 3000/4000 are already serving APEX, use those running processes rather than starting duplicates. Sign in at `/admin/login`; first-time installations use the existing interactive `pnpm auth:bootstrap` command. Open **Sales & customer service** in the administration navigation. No staff accounts or CRM business records are seeded by this phase.

| Route                     | Workflow                                                                                                                             |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `/admin/crm`              | Authorized database metrics, current stage distribution and stored internal notifications                                            |
| `/admin/crm/leads`        | Contact/project/owner/stage/priority/date filters, sorting, pagination, table, Kanban board, bulk changes and manual inquiry capture |
| `/admin/crm/leads/[id]`   | Contact and requirements, ownership, stage, immutable original submission, interactions, follow-ups and linked visits                |
| `/admin/crm/appointments` | Requested visits, staff scheduling, confirmation, rescheduling, cancellation, completion/no-show, calendar and list                  |
| `/admin/crm/activities`   | Paginated interaction timeline and open/overdue/completed/cancelled task worklists                                                   |
| `/admin/crm/reports`      | Company reports, business timezone, retention foundation and loss-reason configuration; administrators only                          |

The existing navy/gold/cream admin shell, typography and reusable record forms are retained. The pipeline uses native stage controls and confirmation dialogs with an accessible table alternative. Calendar/list alternatives, explicit labels, keyboard controls, restrained motion, contained table/board scrolling and loading/empty/error states support desktop, tablet and mobile.

## Architecture and original inquiries

`apex.customer_submissions` is the lead model. Existing inquiry and visit-request rows retain their UUIDs, request keys, project/unit links, contact information, messages and consent. Additional lead fields include phone, source, assigned staff, stage, priority, requirements, loss reason, version and update timestamp. No email-based merging or speculative deduplication occurs: separate customer inquiries remain separate records. Public retries still use the existing unique request key, now with comparison against the immutable original payload even after CRM contact edits.

An immutable `original_submission` JSON snapshot preserves the received values separately from editable CRM contact/qualification fields. Database triggers capture it on insert and reject changes to that snapshot on update. Existing rows are backfilled in the additive migration. Contact edits cannot erase the original inquiry. Consent provenance and its original timestamp remain accessible only to authorized staff. Public forms now accept an optional phone number; their existing success response still contains only the reference and received status.

`crm_activities` records inquiry receipt, assignments, stage changes, interactions, task actions and appointment events. Original inquiries receive one receipt entry with their original timestamp. An insertion trigger captures future public requests in the same transaction. The trigger's unique source key prevents duplicate receipt events on request retries.

`crm_appointments` extends the operational lifecycle of existing visit requests. For a public appointment request its UUID is preserved as the appointment UUID, and the original row remains linked through unique `request_id`. Requested date-only values remain proposals; they are not converted to confirmed instants. Staff can also request another visit for an existing inquiry without duplicating customer contact data. A requested visit must be explicitly scheduled and explicitly confirmed.

## Permissions and query scoping

All CRM APIs use the existing HTTP-only sessions, expiry/revocation, `StaffGuard`, declared permissions and CSRF/origin validation. The frontend is supplementary. Database permission grants remain bounded by the existing code policy.

| Role                | CRM access                                                                                                                                                                                                |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SUPER_ADMIN / ADMIN | Company-wide read/write, lead assignment, appointments, reports and configuration                                                                                                                         |
| SALES_AGENT         | Create self-owned manual inquiries; read/update assigned leads; record interactions and follow-ups; manage assigned appointments and take their own unassigned requested visits                           |
| PROJECT_MANAGER     | Read customers/activities/tasks within current project assignments; review and manage visits in those projects; no lead edits, sales-stage changes, lead assignment, company reports or CRM configuration |

Sales Agents cannot assign/reassign leads, change project/unit links on an existing lead, see another agent's lead timeline or read reports. A separately assigned visit permits access to that visit's limited contact/scheduling fields even if the lead later changes ownership; it does not grant the entire lead record or interaction history. Project Manager assignment is checked in SQL on each scoped request. Removing an assignment removes subsequent access. Lookup options expose only authorized project/unit metadata and appropriate staff choices.

CRM mutation transactions recheck the actor's active session, current role and database permission under the shared staff advisory lock. Lead/appointment/task versions reject stale writes with 409. Bulk operations check distinct selected IDs, permissions, versions and stage transitions within one Drizzle transaction; any failure rolls back all updates, histories and audit events. Lead detail reads use the same transaction boundary for a consistent authorized bundle. Cross-project unit references are rejected.

Reassigning a lead transfers open follow-up tasks and replaces their pending notices. Existing visit bookings keep their staff and time, so ownership changes cannot silently double-book another agent. Unassigning a lead leaves existing tasks for administrators to review; it does not expose the customer to the previous Sales Agent.

## Lead workflow

| Current stage   | Allowed next stages                     |
| --------------- | --------------------------------------- |
| NEW             | CONTACTED, LOST                         |
| CONTACTED       | QUALIFIED, LOST                         |
| QUALIFIED       | VISIT_SCHEDULED, NEGOTIATION, LOST      |
| VISIT_SCHEDULED | QUALIFIED, NEGOTIATION, LOST            |
| NEGOTIATION     | QUALIFIED, WON, LOST                    |
| WON             | Terminal CRM outcome                    |
| LOST            | CONTACTED, with a reopening explanation |

Reapplying a current stage is accepted with version checking. LOST requires an active configured loss reason. Reasons may be renamed or disabled; historical records retain the reason reference. Priorities are LOW, NORMAL, HIGH and URGENT. Visits do not automatically qualify a lead or advance its stage. WON records an operational CRM outcome only; it does not establish a payment, financial transaction, verified sale, commission or property transfer.

Calls, meetings, contacts and internal notes are plain-text staff-created interaction records. The application does not initiate a telephone call or fabricate email/WhatsApp delivery. Follow-ups have future due instants, assigned staff, versioned rescheduling and OPEN → COMPLETED/CANCELLED closure. The next follow-up on a lead is derived from its earliest open task, not an independently stale date field. Closed tasks remain in history.

## Appointment lifecycle and business time

REQUESTED → SCHEDULED/CANCELLED; SCHEDULED → CONFIRMED/CANCELLED; CONFIRMED → COMPLETED/CANCELLED/NO_SHOW. Completed/cancelled/no-show visits cannot reopen. Scheduling is a separate action that requires staff and start/end instants. Rescheduling SCHEDULED or CONFIRMED returns the visit to SCHEDULED, requiring confirmation again. A future visit cannot be completed or marked no-show.

Store instants as PostgreSQL `timestamptz`. APIs require ISO timestamps with `Z` or an explicit numeric offset, future scheduling, positive duration and at most eight hours. The configurable IANA business timezone defaults to Asia/Karachi; changing it changes display/report grouping, not stored instants. Browser datetime inputs are converted using the business timezone, independently of the device timezone. Missing or ambiguous daylight-saving local times are rejected rather than silently shifted; an API client can supply an unambiguous explicit-offset instant.

The shared transaction lock serializes booking writes, and a staff/time overlap check rejects intersections with SCHEDULED or CONFIRMED intervals. Adjacent intervals may share an endpoint. Tests race two competing bookings and verify one commits and the other receives 409. Direct SQL writers must be restricted because service-level scheduling constraints depend on this transaction path. No global extension or change to unrelated databases was required.

Calendar plots the currently loaded scheduled result page (up to 100); pagination/filter controls remain explicit. Requested date-only proposals stay in the list until staff choose a time. Large-calendar deployments should add month-window loading and richer availability rules rather than assume the displayed page is an exhaustive staff availability calendar.

## Internal notifications and future delivery

`crm_notifications` stores recipient-scoped events for new inquiries/visit requests, assignments, appointment changes and future follow-up/visit reminders. Upcoming events are available 30 minutes before the due time; overdue follow-up events become available at the due instant. Unique event keys prevent duplicate system notices. Rescheduling, completion, cancellation and ownership changes cancel obsolete pending notices. Notification reads recheck current access, and rows contain IDs/event kinds rather than contact details or note bodies.

The dashboard reads available notices on load/refresh. There is no push channel or external provider. Existing BullMQ remains available for a future provider/outbox worker; no unnecessary worker or uncontrolled retry loop was added for database-only application events. Future delivery needs provider credentials, consent/channel preferences, bounded retries, delivery-state tracking, event-key deduplication and verified provider results. No email, SMS or WhatsApp delivery is claimed. A failed response to a new staff-created visit request should be checked in the list before repeating it; public request creation and manual lead capture have request-key idempotency, while existing-record mutations have version protection.

## Reporting definitions

- Lead totals, stages, workloads and project volume use the authorized lead creation-date cohort. Start is inclusive and end exclusive. NEW and QUALIFIED count current stage values, not historical stage visits.
- Unassigned is `assigned_staff_id IS NULL`. Awaiting follow-up counts distinct cohort leads with future open tasks; overdue follow-up counts distinct cohort leads with past-due open tasks. One customer can have more than one inquiry, so these are lead-record counts, not unique people.
- Upcoming scheduled visits count SCHEDULED/CONFIRMED linked visits whose start is in the future. Completed visits count linked visits currently COMPLETED for the lead cohort.
- WON outcome percentage is WON cohort leads divided by all cohort leads, with zero for an empty cohort. This is not a financial conversion or verified-sale rate. Stage charts show actual current-stage counts.
- Inquiry trends group lead creation timestamps by business-local date. Appointment request trends use appointment creation timestamps; appointment completion trends use completion-state update timestamps. These event trends apply the selected range to their own timestamps while retaining project/agent/customer visibility filters.
- Follow-up completion-state charts group tasks associated with the selected lead cohort. They do not claim productivity, revenue or commission beyond actual recorded states.
- Activity date filters use interaction occurrence time, follow-up filters use due time, and appointment filters use scheduled time or request creation time for unscheduled requests. Invalid ranges are rejected. Charts include labeled count tables and empty-result states.

## API surface

Paths below are relative to `/api/admin/crm`. Protected writes require the existing Origin and CSRF header. DTOs reject unknown fields and bound lengths, UUIDs, statuses, versions and date offsets. Record writes return current identifiers/versions. Lists return items, total, page and limit (maximum 100).

| Method       | Path                                                    | Purpose                                                          |
| ------------ | ------------------------------------------------------- | ---------------------------------------------------------------- |
| GET          | `/summary`, `/options`                                  | Scoped dashboard and authorized selectors/workflow metadata      |
| GET / POST   | `/leads`                                                | Query / consent-backed manual inquiry capture with request key   |
| GET / PATCH  | `/leads/:id`                                            | Authorized detail bundle / mutable CRM contact and requirements  |
| POST         | `/leads/:id/stage`, `/leads/:id/assignment`             | Versioned stage / privileged ownership change                    |
| POST         | `/leads/bulk`                                           | Atomic stage/priority changes for 1–100 distinct versioned leads |
| POST         | `/leads/:id/activities`, `/leads/:id/followups`         | Interaction / future follow-up                                   |
| GET          | `/activities`, `/followups`                             | Scoped, filtered, paginated timelines/worklists                  |
| POST         | `/followups/:id/state`, `/followups/:id/reschedule`     | Close / reschedule open task with version checking               |
| GET / POST   | `/appointments`                                         | Authorized visit list / request linked visit                     |
| POST         | `/appointments/:id/schedule`, `/appointments/:id/state` | Validated booking / explicit lifecycle transition                |
| GET          | `/reports`                                              | Administrator-only aggregates and trends                         |
| PATCH        | `/settings`                                             | Versioned IANA timezone and retention foundation                 |
| POST / PATCH | `/loss-reasons[/:id]`                                   | Add / configure reasons without deleting historical references   |
| GET / POST   | `/notifications`, `/notifications/:id/read`             | Recipient-visible application events / acknowledge               |

Filters include search, project, assigned staff, unassigned, stage, priority, date range and whitelisted sorting. Appointments/task states have separate filters. The frontend allowlists every CRM path/method and uses no-store responses. No public read API exposes CRM contacts or notes.

## Privacy and data protection

Customer data remains within the application/database and authorized browser views. Search text is sent in an encoded `x-crm-search` header, not in application URLs, to keep contact searches out of normal URL logs/history. API clients should use that header too; deployment access logs must redact sensitive headers and request bodies. No customer analytics provider or outbound integration is added. Database errors are sanitized before reaching Nest logging, so failed parameterized CRM queries cannot print contact or note parameters. Security audit metadata uses record IDs/events, not contact values or note bodies. Contact notes render as text, not executable HTML.

Sign-in/sign-out use full document transitions to clear retained in-memory customer views across identities. Server-side guards remain authoritative; credentials are never stored in localStorage. Reused credential/contact forms explicitly POST rather than allowing a non-JavaScript fallback to place values in query strings. Confirmation dialogs have unique accessible IDs.

Consent is historical provenance for the received inquiry, not blanket permission to send marketing. Retention days are configurable policy metadata only: there is no automatic deletion, customer export, erasure endpoint or irreversible retention job. The organization must establish legal basis, approved retention/holds, identity verification and authorization procedures before enabling such workflows. Production still requires Phase 3A TLS, secure-cookie configuration, restricted database/backup access, incident response and audited recovery. Schema-level child cascades support removal of exact test fixtures and controlled future maintenance; they are not exposed as a public deletion workflow.

Design references reviewed: [OWASP authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) and [Intl business-time formatting](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat).

## Database changes

- `0005_far_sleeper.sql`: extends existing submissions as leads; adds `crm_activities`, `crm_appointments`, `crm_tasks`, `crm_notifications`, `crm_settings` and `crm_loss_reasons`, constraints/indexes/foreign keys, grants, historical receipt/visit backfill and transactional capture trigger. Only configuration taxonomy/defaults are seeded.
- `0006_loving_blonde_phantom.sql`: immutable original submission snapshots, historical backfill, capture and update-protection triggers. No inquiry identifiers or original data are replaced.
- `0007_certain_lyja.sql`: tightens the appointment interval constraint so partially supplied start/end pairs are rejected even for unscheduled requests.
- `0008_wet_leopardon.sql`: indexes lead/status/due-time lookups used by next-follow-up summaries and task history.
- Corresponding Drizzle snapshots and journal entries are included. The five earlier migration files are unchanged. `db:status` verifies nine applied hashes; migration generation/checking uses the existing infrastructure.

## Verification and changed files

Final verification completed on 2026-11-26. Test fixtures use unique contacts/staff IDs/request keys and remove only their own customer rows and dependent CRM records. The migrations, project data, real contacts and staff configuration are never reset.

| Check                                        | Actual result                                                                 |
| -------------------------------------------- | ----------------------------------------------------------------------------- |
| `pnpm test`                                  | 32 unit tests, 4 endpoint tests and 1 workflow test passed                    |
| `pnpm test:integration`                      | 5 PostgreSQL/Redis/BullMQ integration tests passed                            |
| `pnpm test:phase2`                           | 2 live public portfolio/submission suites passed                              |
| `pnpm test:admin`                            | 2 bootstrap/authentication/staff-security suites passed                       |
| `pnpm test:property`                         | Full property, media, inventory and publication suite passed                  |
| `pnpm test:crm`                              | 3 business-time/DST tests and 1 comprehensive actual-HTTP CRM suite passed    |
| Playwright with installed Chrome             | 21 passed in 2.3 minutes across desktop 1440px, tablet 820px and mobile 390px |
| API and frontend production builds           | Passed                                                                        |
| Migration graph and applied hashes           | Passed; 9 applied migrations match local hashes                               |
| TypeScript, lint and formatting              | Passed                                                                        |
| Frozen dependency install / production audit | Passed; no known production dependency vulnerabilities found                  |
| `pnpm check`                                 | Passed; authenticated PostgreSQL, Redis PONG, API readiness and frontend HTTP |

Final cleanup verification found four existing demonstration projects and zero staff, customer, task, appointment or notification rows remaining from the test fixtures.

This is **72 automated tests/suites** in total. The CRM API suite verifies receipt continuity and retry handling, original snapshot immutability, search, explicit qualification/loss/won transitions, ownership and project scoping, mass-assignment rejection, task rescheduling/closure, stale versions, atomic bulk rollback, competing appointment bookings, confirmation/rescheduling/completion/cancellation, report accuracy and non-sensitive audit metadata. It also confirms the database rejects incomplete appointment intervals. Time tests cover device-independent business timezone conversion and missing/ambiguous daylight-saving times.

The CRM browser workflow captures an existing public inquiry, assigns it, moves its stage, records a call note, schedules/reschedules/completes a follow-up, requests and schedules a visit, explicitly confirms/cancels it, checks the calendar and actual report counts, and signs in as two different agents to verify data boundaries. Contact-search strings are checked for absence from request URLs. Existing staff, property and public website workflows pass on all three viewports.

Earlier runs exposed test selectors interacting with retained hidden Next.js route content; selectors now wait for the active page heading. A password-hashing test exceeded its short deadline during concurrent builds, then the complete test run passed without concurrent build load. No password cost or security behavior was weakened to accommodate tests.

The HTML browser report is `.local/browser-report/index.html`. Each CRM viewport directory under `.local/browser-results/` contains `crm-pipeline.png` and `crm-calendar.png`. These screenshots use test fixtures, which are removed after the run. No production customer screenshot or external analytics capture is required for verification.

API: new `src/crm/{crm.module.ts,crm.service.ts,crm.dto.ts,crm.rules.ts,crm.rules.spec.ts}`; schema, root module, bounded role policy/tests and public inquiry phone/provenance/error handling. Web: new CRM routes and `components/admin/crm-*` views/types/shared hooks; `lib/crm-time.ts`; existing form, admin authentication transitions, navigation, CSS, staff proxy and public inquiry form extensions. Workflows: `scripts/crm.test.mjs`, `scripts/crm-time.test.mjs`, `apps/web/tests/crm.spec.ts`, root `test:crm`, README and this guide. No dependency was added for Phase 3C.

## Remaining production concerns

There is no external communications provider, automatic calling, financial transaction system, assignment-based commission, calendar-provider synchronization, working-hours/holiday engine, push notification channel, approved export/erasure process or automated retention enforcement. Reporting records current operational state rather than a financial ledger. Calendar and detail/history lists are bounded and may require pagination for large deployments. Business-time rules deliberately reject ambiguous local times rather than guess. Public manual contacts may need stronger bot controls at the trusted edge; existing submission/login limits remain. The system has automated authorization/concurrency tests, not an external penetration-test or regulatory certification.
