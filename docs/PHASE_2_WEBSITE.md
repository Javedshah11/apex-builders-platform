# Phase 2A / 2B public website

## Run locally

```powershell
pnpm dev:web
# Or build, then run the production server:
pnpm --filter web build
pnpm --filter web start
```

The site uses port 3000. Stop the existing web server before launching another on
that port. The API remains on 4000, PostgreSQL on 5435 and Redis on 6385. This phase
does not change backend code, database migrations, services or dependencies.

## Routes

- `/`: full public homepage, with category links, selected developments, story,
  construction expertise, design gallery, inquiry preview, and contact section.
- `/projects`: four demo concepts with All / Residential / Commercial filters.
  Filters use shareable `?category=residential` and `?category=commercial` URLs.
- `/projects/apex-grand-mall`
- `/projects/apex-heights-residences`
- `/projects/apex-signature-villas`
- `/projects/apex-business-centre`
- `/disclosures`: fictional-content, media and inquiry privacy explanations.
- Unknown project slugs: branded not-found page.

Project pages provide an overview, sample facts, amenities, an image gallery,
illustrative construction progress, a preselected inquiry, and related concepts.

## Design and architecture

Navy `#101D2F`, gold `#C7A46A`, warm ivory `#F5F3EE`, and white form the core
palette. Darker gold text is used on light backgrounds for readability. Manrope
body type is paired with Cormorant Garamond display type. Shared CSS defines
containers, spacing, buttons, cards, image treatments, form controls and responsive
breakpoints. Desktop editorial grids become single-column mobile layouts.

Pages and the root layout remain Server Components. The project adapter lives in
`src/lib/projects.ts`, with typed `Project`, `ProjectImage` and `ProjectRepository`
contracts. To connect NestJS later, replace the adapter with an API implementation
and validate incoming responses. Components should not import a second dataset.
No database access, credentials or infrastructure settings enter the web bundle.

Client components are limited to navigation, animations, filtering, galleries, and
the local inquiry preview. Project cards are rendered by the server and passed
as React slots to the filter boundary. That boundary is in Suspense to support
the existing Next.js Cache Components configuration and query-string navigation.
Detail routes use `generateStaticParams` and promised route params.

GSAP and ScrollTrigger are dynamically imported for the homepage's hero reveal,
section entrances and image reveals. Every animation is scoped and cleaned up.
Motion handles the mobile navigation entrance/exit. Both respect reduced motion;
CSS transitions and smooth scrolling are disabled with the same preference.
Content starts visible and remains available when animation fails or is disabled.
No scroll hijacking, looping video, WebGL or Three.js is loaded: photography provides
the architectural value here without a 3D runtime cost.

## Accessibility and interaction

- Semantic landmarks, one main heading per page, labeled controls and a skip link.
- Sticky navigation, keyboard focus indicators, mobile menu Escape handling,
  focus cycling and body scroll locking, with cleanup on close.
- Native modal dialogs for enlarged galleries: Escape, focus restoration, previous
  and next controls, arrow-key navigation, and a live image counter.
- Native disclosure controls for expertise details and progress elements with
  accessible labels on project pages.
- Filters expose pressed state, pending state, and a live results count.
- Form labels, native email/required validation, bounded input lengths, consent,
  and a focused, screen-reader-announced result.

## Honest demo behavior

All projects, locations, counts, phases and progress percentages are fictional.
Photographs are architectural references, not representations of actual APEX
properties. No fake testimonials, sales figures, operating history or investment
returns are claimed. No invented phone number or office location is published.

The inquiry action is explicitly **Preview inquiry**. It displays an in-memory
summary only; no network submission, email, database write or local storage occurs.
It intentionally remains disconnected until a real inquiry endpoint, validation,
anti-abuse controls, delivery handling and privacy policy are implemented.

Page titles, descriptions, Open Graph cards, a Twitter summary card and a brand
icon are configured. Demo pages are deliberately `noindex, nofollow`. Set
`NEXT_PUBLIC_SITE_URL` to a real origin before a future deployment so generated
social-image URLs use the right host; remove demo indexing restrictions only after
replacing fictional content and reviewing launch readiness.

Media source and licensing records: [MEDIA_ATTRIBUTION.md](./MEDIA_ATTRIBUTION.md).

## Repository workflow update

Components are grouped under `components/ui`, `layout`, `home`, `projects` and
`shared`; route imports have been updated. The same typography is now loaded
through `next/font/local` from checked-in licensed Latin WOFF2 files, removing
the development compiler's dependency on Google font network requests.
Root setup/start/check commands and VS Code tasks are described in
[DEVELOPMENT.md](./DEVELOPMENT.md). Playwright tests cover navigation, filters,
project pages, galleries and inquiry previews at desktop/tablet/mobile sizes;
current execution results are recorded in [ENVIRONMENT_AUDIT.md](./ENVIRONMENT_AUDIT.md).
