# Phase 3A — Staff administration foundation

Phase 3C adds scoped CRM permissions and explicit identity-transition clearing for customer privacy. See [the CRM guide](PHASE_3C_CRM.md) for current customer-data access rules.

Phase 3B now extends this foundation with assigned-project management permissions and Sales Agent approved inventory. See [the Phase 3B guide](PHASE_3B_PROPERTY_MANAGEMENT.md) for the current property permissions and workflows; the verification results below record the original Phase 3A delivery.

Implemented in the existing APEX monorepo. Public projects, units, inquiries and appointments retain their existing implementation. No database reset, volume removal, port changes, public bootstrap endpoint, property CRUD, CRM, payments or analytics were introduced.

## Start and initial access

Use Node 24 and the repository's pinned pnpm version. Start Docker Desktop, then run from the repository root:

```powershell
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm dev
```

In a second interactive PowerShell terminal run:

```powershell
pnpm auth:bootstrap
```

Choose your own username and a unique passphrase. Password and confirmation are hidden. Input through flags or pipes is refused. Passwords require at least 15 characters, five distinct characters, and at most 72 UTF-8 bytes. No administrator credentials are shipped or created by the tests.

The CLI loads the existing API configuration. Its transaction holds a PostgreSQL advisory lock shared with staff mutations, checks both staff records and a permanent bootstrap latch, creates the first Super Admin and audit event, then commits atomically. Repeated bootstrap is refused even if the initial account has subsequently been disabled. Tests exercise the core operation inside a rolled-back transaction. Preserve the latch; it is not an account recovery mechanism.

Open `http://localhost:3000/admin/login`. Existing ports remain web 3000, API 4000, PostgreSQL 5435 and Redis 6385. Bootstrap requires a real terminal; an automated noninteractive shell intentionally cannot create the operator's account.

## Routes and user experience

| Page              | Behavior                                                                                                  |
| ----------------- | --------------------------------------------------------------------------------------------------------- |
| `/admin/login`    | Accessible username/password form, pending and failure states                                             |
| `/admin`          | Verified identity, permissions and actual count of the current staff member's active sessions             |
| `/admin/staff`    | Staff directory, create, edit display name, permitted role assignment, disable/enable and revoke sessions |
| `/admin/settings` | Account-provisioning setting and latest 100 security events                                               |

Protected Server Components fetch uncached identity and records. A missing or expired session redirects to login. Restricted roles receive an access message, and NestJS independently refuses the API request. The responsive navy/gold/cream interface uses existing fonts and brand components. Public navigation/footer are hidden only in the staff area. Admin metadata forbids indexing. Errors disclose no backend internals; no business totals are fabricated.

## Authorization

Database role-permission rows are intersected with an explicit code policy, so inserting an unrecognized permission cannot grant access. Every protected controller handler declares a permission; the guard denies handlers without one. Roles and permissions are read from the database on each request. Mutations recheck the live actor, session and permission inside the same serialized transaction as the write.

| Capability                         | Super Admin | Admin                                  | Project Manager / Sales Agent |
| ---------------------------------- | ----------- | -------------------------------------- | ----------------------------- |
| Own workspace, rotate, logout      | Yes         | Yes                                    | Yes                           |
| View staff and security activity   | Yes         | Yes                                    | No                            |
| Create / update / disable / revoke | All staff   | Only Project Managers and Sales Agents | No                            |
| Assign roles                       | Yes         | No                                     | No                            |
| Read security settings             | Yes         | Yes                                    | No                            |
| Change security settings           | Yes         | No                                     | No                            |

The last active Super Admin cannot be disabled or demoted. Concurrent staff mutations and bootstrap use the same transaction lock to preserve this invariant. Role/status updates invalidate all target sessions. Project Manager construction operations and Sales Agent inquiry operations are deliberately ungranted until their future scoped backend modules exist.

## Authentication and security design

- `bcryptjs` hashes passwords with independent salts and cost 12. UTF-8 byte validation prevents bcrypt's 72-byte truncation ambiguity. The unknown-user path compares a dummy hash, and invalid/disabled accounts receive the same error.
- Session credentials use 32 cryptographically random bytes. PostgreSQL stores only SHA-256 token digests and CSRF digests. Session IDs, token digests, passwords and raw cookies are excluded from staff/API projections and audit metadata.
- Sessions expire after 8 hours absolutely and after 30 minutes without authenticated requests. Successful authentication refreshes the request-idle deadline. The open portal rotates every 15 minutes; this is authenticated activity and therefore also refreshes idle expiry. Rotation invalidates the previous credential and preserves the original absolute deadline. Logout and explicit revocation delete server-side sessions.
- Production uses the `__Host-apex_staff` cookie with `Secure`, `HttpOnly`, `SameSite=Strict`, path `/` and no Domain. Local HTTP development uses `apex_staff`, with `HttpOnly` and Strict SameSite but without Secure. Browser cookie lifetime cannot extend the database deadline.
- Protected mutations require both an allowed exact Origin and a session-bound CSRF header. CSRF values are HMAC-derived from the random cookie and checked against the stored digest using a constant-time comparison. Login also checks Origin. Cookies are never put in localStorage.
- Redis atomically limits login to 8 attempts per normalized account and 60 per network address per five-minute fixed window, including successful attempts. A Redis failure closes login with 503. Account and network keys are hashed and expire automatically. The same-origin frontend proxy does not trust forwarded client-IP headers; its callers share the proxy network bucket. Configure a trusted edge rate limit for deployment rather than accepting arbitrary forwarded IPs.
- The frontend proxy permits only explicit staff routes/methods, checks mutation Origin against Host, requires JSON, limits forwarded body length, forwards only known cookie names and CSRF headers, uses timeouts and no-store, and sanitizes upstream 5xx errors. NestJS remains authoritative. Keep request-size limits at the deployment ingress too.
- Existing NestJS global validation rejects unknown properties; nullable staff update fields are rejected. SQL parameters are bound. Transactions commit business changes and audit events together.

In production set API `NODE_ENV=production` and `ADMIN_ORIGIN` to the exact HTTPS frontend origin without a trailing slash. Validation rejects missing/non-HTTPS production origins. Configure server-only frontend `API_URL` for private API access. Never place database, Redis or staff secrets in `NEXT_PUBLIC_*` values. Deploy through HTTPS with a correctly configured Host-preserving proxy; local infrastructure credentials are development-only.

Design references reviewed: [OWASP session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), and [CSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html). Bcrypt is the selected portable library for this foundation; a future password-algorithm change needs an explicit rehash/migration strategy.

## Backend API

All paths are under `/api`. Authentication errors use 401, permission/CSRF/origin failures 403, validation 400, username/last-Super-Admin conflicts 409, login limit 429 and unavailable login dependencies 503.

| Method      | Path                           | Permission / protection                        |
| ----------- | ------------------------------ | ---------------------------------------------- |
| POST        | `/auth/login`                  | Origin, validated credentials, Redis limit     |
| GET         | `/auth/session`                | `admin:access`; safe identity + CSRF           |
| POST        | `/auth/logout`, `/auth/rotate` | `admin:access`, Origin + CSRF                  |
| GET         | `/admin/summary`               | `admin:access`                                 |
| GET / POST  | `/admin/staff`                 | `staff:read` / `staff:create`                  |
| PATCH       | `/admin/staff/:id`             | `staff:update`, additional role/disable checks |
| POST        | `/admin/staff/:id/revoke`      | `sessions:revoke`                              |
| GET         | `/admin/audit`                 | `audit:read`                                   |
| GET / PATCH | `/admin/settings`              | `settings:read` / `settings:write`             |

All protected writes require Origin + CSRF. Staff creation also observes the persisted `staff_creation_enabled` setting. No account-deletion or public registration endpoint exists.

## Additive migration

`apps/api/drizzle/0002_hot_moonstone.sql` adds `staff_roles`, `role_permissions`, `staff`, `staff_sessions`, `security_audit`, `admin_bootstrap` and `security_settings` in the existing `apex` schema, with keys, foreign keys, checks, indexes and initial role/permission rows. Associated Drizzle snapshot/journal are included. The first two migrations are unchanged. Existing portfolio/customer tables are preserved. `pnpm db:status` verifies all three applied migration hashes.

## Privacy, retention and operations

Staff usernames/display names, actor/subject IDs and event timestamps are personal data. Account identifiers for failed logins are hashed, but these are pseudonymous rather than anonymous. Audit metadata is restricted to event reason, account hash, role changes and the provisioning flag; no request bodies or credentials are logged. Only authorized administrators can read events. Customer contact/visit data remains under the existing public submission flow and is not exposed to the new lower-privilege roles.

There is deliberately no automatic deletion of staff/customer records or audit history. Before a production launch the organization must approve a purpose-based retention period, legal-hold process, privacy notice, access/deletion process and backup retention schedule. Disabled staff remain attributable to their historical audit events. Restrict direct database access, encrypt transport/backups, and restrict application audit-table privileges to insert/read; use a separate migration/maintenance role for changes. Audit records are protected through the API, not tamper-proof against a database administrator.

Expired sessions are already unusable. Operations can periodically remove only rows whose `expires_at <= now()` or `idle_expires_at <= now()` using a dedicated maintenance role, after checking counts. Apply approved retention to audit/customer data with reviewed, bounded batches and legal-hold checks; never run blanket truncation. Keep backup restore drills and incident-driven credential/session revocation procedures. No scheduled retention worker or arbitrary legal retention duration is imposed in this phase.

## Changed and added files

- API: `src/auth/{password.ts,password.spec.ts,auth.service.ts,auth.module.ts}`, `src/app.module.ts`, `src/config/environment.ts` and its tests, `src/database/schema.ts`, API `.env.example` and `package.json`.
- Database: migration `0002_hot_moonstone.sql`, `meta/0002_snapshot.json` and `meta/_journal.json` under the API migration directory.
- Web: `src/lib/admin.ts`, `src/components/admin/admin-client.tsx`, `src/components/layout/public-chrome.tsx`, root layout, `src/app/api/staff/[...path]/route.ts`, and `src/app/admin/` layouts, error boundary, CSS and login/workspace/staff/settings pages.
- Tests/workflows: `scripts/auth-bootstrap.mjs`, `scripts/admin.test.mjs`, `apps/web/tests/admin.spec.ts`, root `package.json`, `pnpm-lock.yaml`, `README.md`, and this document.

## Verification

Executed on 2026-11-25 using the existing local Docker services. Tests create unique temporary staff identities and remove only their own sessions/audits/accounts; bootstrap tests roll back. Browser screenshots and traces stay in ignored `.local` output. Tests must run against a local development database/API, never production.

| Check                                              | Executed result                                                                                                        |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `pnpm test`                                        | 25 API unit tests, 4 endpoint tests, 1 workflow test passed                                                            |
| `pnpm test:integration`                            | 5 PostgreSQL/Redis/queue integration tests passed                                                                      |
| `pnpm test:phase2`                                 | 2 live portfolio/submission suites passed                                                                              |
| `pnpm test:admin`                                  | 2 live bootstrap/security suites passed                                                                                |
| API build + frontend production build              | Both passed                                                                                                            |
| `pnpm lint`, `pnpm typecheck`, `pnpm format:check` | Passed                                                                                                                 |
| `pnpm install --frozen-lockfile`                   | Passed without changing resolution                                                                                     |
| `pnpm db:status`, `pnpm check`                     | Passed; 3 migration hashes match, DB query, Redis PONG, API health and frontend HTTP succeeded                         |
| CLI negative/interactive smoke checks              | Non-TTY refused; real PTY displayed username and hidden-password prompts, Ctrl+C cancelled without creating an account |

The admin HTTP suite covers valid/invalid credentials, secure cookie attributes available over local HTTP, unauthenticated routes, missing/hostile Origin and CSRF, role escalation, last-active-Super-Admin protection, staff create/disable/enable/role changes, token rotation, revocation, idle and absolute expiry, explicit null rejection, settings audit, logout and the ninth account login attempt returning 429. HTTPS-only Secure cookie delivery is a deployment check, not claimed by the local HTTP tests.

### Final browser and dependency checks

`PLAYWRIGHT_CHANNEL=chrome pnpm test:browser` passed all 15 checks in 1.4 minutes: three complete admin flows and 12 public website tests across desktop 1440px, tablet 820px and mobile 390px. Tests used the production frontend on isolated port 3100 and the existing development API on 4000. Admin checks cover failed/successful login, HttpOnly/Strict cookies, empty localStorage, protected redirects, staff provisioning, audit visibility, credential replacement, logout, lower-role navigation/API denial and absence of page errors. Earlier runs exposed ambiguous test locators; these were corrected to scope alerts/statuses and address the role combobox by its accessible role.

`pnpm audit --prod` reported no known production dependency vulnerabilities. API `db:check` passed Drizzle migration consistency validation.

Open `.local/browser-report/index.html` for the report. Screenshots are in `.local/browser-results/`, including `admin-login.png`, `admin-workspace.png` and `admin-staff.png` inside each viewport's admin test directory. Desktop workspace/staff and mobile layouts were visually inspected. Temporary browser passwords/accounts are test-only and removed after execution. The actual first operator must still choose their own credentials through the bootstrap CLI.

## Remaining limits

No MFA/SSO, password reset/change flow, breached-password service, device/session inventory UI or account recovery automation is included. Recover access through a separately reviewed operational process; never delete the bootstrap latch or install a default password. The directory is limited to 200 records and security activity to the latest 100, with no pagination/search/export. Role definitions require reviewed code plus additive permission migrations; arbitrary role editing is unavailable. Rotation across concurrent tabs can invalidate an in-flight request; retry or sign in again. HTTPS deployment, production ingress behavior, retention policy and external penetration testing remain deployment responsibilities. No production security certification is claimed.
