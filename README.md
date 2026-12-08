# Printy UI

Nuxt frontend for **Printy** (`printy.ke`) — the buyer, manager, printer and admin surface for
Kenya's print marketplace.

This app renders what the API returns. Pricing, speed tiers, due dates, stage state, estimates and
role visibility are decided by the Django API in the sibling `printy_api` repo. The UI must never
recompute money or workflow.

- **Framework:** Nuxt 4.4.6, Vue 3.5.34, TypeScript 5.9, Pinia 3.
- **Styling:** Tailwind CSS 4.3 via `@tailwindcss/vite`, CSS variables and `@theme` tokens.
- **HTTP:** `ofetch` through a typed API plugin.
- **Tests:** Vitest 5 with `@nuxt/test-utils` and happy-dom.
- **Package manager:** Yarn 1.22.22.
- **Domain:** English + Kiswahili, mobile-first, `Africa/Nairobi`.

---

## Quick start

Prerequisites: Node.js, Yarn, and the API running locally.

```bash
yarn install
cp .env.local.example .env
yarn dev
```

The app starts at `http://localhost:3000`. In development, browser requests to `/api/**` go through
the Nitro dev proxy to Django at `http://127.0.0.1:8000` by default, so local development does not
need browser CORS.

Start the API separately:

```bash
cd ../printy_api
python manage.py runserver
```

If the API is not on the default port, set `NUXT_PROXY_TARGET`:

```bash
NUXT_PROXY_TARGET=http://127.0.0.1:8001 yarn dev
```

### Environment variables

| Variable | Purpose | Default |
| --- | --- | --- |
| `NUXT_PUBLIC_API_BASE_URL` | API base. `/api` is appended automatically when missing. In development, leave unset to use the same-origin proxy. | `/api` in dev; `https://api.printy.ke/api` in production |
| `NUXT_PROXY_TARGET` | Django origin used by the development `/api/**` and `/media/**` proxy. | `http://127.0.0.1:8000` |
| `NUXT_PUBLIC_SITE_URL` | Canonical site URL used in metadata and sitemap. | `https://printy.ke` |

Production template:

```dotenv
NUXT_PUBLIC_API_BASE_URL=https://api.printy.ke/api
NUXT_PUBLIC_SITE_URL=https://printy.ke
```

`NUXT_PUBLIC_API_BASE_URL` also accepts `https://api.printy.ke` without `/api`; the runtime helper
normalises it. Localhost API URLs are ignored in production builds and replaced with the production
API base.

---

## Scripts

| Command | What it does |
| --- | --- |
| `yarn dev` | Start the Nuxt dev server. |
| `yarn build` | Production build. |
| `yarn preview` | Preview the production build. |
| `yarn generate` | Static generation where routes allow it. |
| `yarn test` | Run the Vitest suite once. |
| `yarn test:watch` | Run Vitest in watch mode. |
| `yarn typecheck` | Run `nuxt typecheck`. |

---

## Routes

### Public

| Route | Purpose |
| --- | --- |
| `/` | Marketing homepage and public calculator entry. |
| `/about`, `/contact`, `/how-it-works` | Marketing and support pages. |
| `/for-managers`, `/for-shops` | Role-specific landing pages. |
| `/join/manager` | Manager recruitment link: email-first sign-up plus the shareable invite card. |
| `/legal` | Terms and privacy. |
| `/track`, `/track/[token]` | Signed-out or token-based job tracking. |
| `/client/[token]` | Phone-first client link: view quote/job, OTP, artwork, acknowledge, pay. |
| `/sign-in`, `/sign-up` | Auth entry. |
| `/auth/confirm-email`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/change-password` | Auth flows. |

### Signed-in app

| Route | Role | Purpose |
| --- | --- | --- |
| `/app` | Any signed-in user | Role-aware redirect to the correct dashboard. |
| `/app/buyer` | `client` | Buyer orders, quotes, payments and tracked jobs. |
| `/app/manager` | `partner` | Manager queue, production options, quote preparation. |
| `/app/manager/quotes`, `/app/manager/jobs`, `/app/manager/clients` | `partner` | Manager work areas. |
| `/app/manager/rates` | `partner` | Manager rate/shop view. |
| `/app/printer` | `production` | Printer jobs and one-action stage flow. |
| `/app/printer/rates`, `/app/printer/shop` | `production` | Rate card and shop settings. |
| `/app/admin` | `super_admin` | Admin overview. |
| `/app/admin/quotes`, `/app/admin/jobs`, `/app/admin/managers`, `/app/admin/printers` | `super_admin` | Operations views. |
| `/app/admin/custody`, `/app/admin/disputes` | `super_admin` | Custody and dispute handling. |
| `/app/messages` | Signed-in | Messages. |
| `/app/settings` | Signed-in | Profile and settings. |
| `/app/notifications`, `/notifications`, `/notifications/[id]` | Signed-in | Notification list/detail. |
| `/app/client-invite` | Signed-in | Claim a manager-created client invite. |
| `/app/offline-claim` | Signed-in | Claim an offline/guest quote. |

`/app/**`, `/auth/**`, `/sign-in`, `/sign-up` and `/track/**` are marked `noindex`.

---

## Architecture

```
app/
  pages/                 file-based routes; pages are thin wrappers around view components
  components/workbench/  the product UI, grouped by domain (views, admin, calculator, tracker, ...)
  stores/                Pinia stores: auth, calculator, manager, printer jobs, tracked jobs, ...
  composables/           shared behavior: API access, toasts, breadcrumbs, role theme, count-up
  middleware/            auth, buyer-entry, guest, role/home redirects, auth refresh
  plugins/               API client, i18n state
  shared/                API paths, types, URL helpers, role/workspace mapping
  assets/css/            Tailwind entry, design tokens, workflow styles
  constants/             design/status constants
  app.vue, error.vue
locales/                 en.json and sw.json
server/api/              sitemap source and fallback API handler
deploy/                  nginx config for printy.ke
tests/unit/              Vitest suite
docs/                    frontend API route notes
```

### Pages are thin

Most `app/pages/**/*.vue` files only set a title and render a component from
`app/components/workbench/views/`. Put page behavior in the view component or a store, not in the
route wrapper.

### State

Pinia stores own request state and derived UI state:

- `auth` — user, active role, JWT cookie lifecycle, login/refresh/logout.
- `calculator`, `intake` — calculator specs and quote handoff.
- `manager`, `responses`, `client-jobs`, `tracked-jobs` — dashboard data.
- `printer-jobs`, `assignments`, `shop` — printer job and rate-card state.
- `admin`, `messages`, `notifications`, `mpesa`, `offline-claim`, `profile`, `workflow`.

The API remains the source of truth. Stores cache responses; they do not derive prices or stage order.

---

## Auth, roles and redirects

JWTs are stored in cookies, not `localStorage`:

- `printy_access_token`
- `printy_refresh_token`
- `printy_remember_me`
- `printy_active_role`

The API plugin sends `Authorization: Bearer <access>` and `X-Printy-Active-Role: <role>` on
authenticated requests. The server validates that the account really holds the active role.

Canonical API roles map to dashboard roles in `app/shared/workspace.ts`:

| API role | Dashboard role | Home |
| --- | --- | --- |
| `client` | `client` | `/app/buyer` |
| `partner` | `partner` | `/app/manager` |
| `production` | `production` | `/app/printer` |
| `super_admin` | `super_admin` | `/app/admin` |

Accounts can hold more than one role. The active role controls routing and permissions; switching to
a role the account does not hold is rejected.

### API client behavior

`app/plugins/api.ts` provides:

- `api` — authenticated client.
- `publicApi` — public client that can optionally attach auth.
- `publicApiNoAuth` — public client that never attaches auth.

`app/shared/api.ts` adds:

- single-flight refresh on 401, so parallel requests do not race refresh-token rotation;
- clear 403 normalization for buyer-only endpoints reached by a manager/printer;
- field-aware error messages for common DRF validation errors;
- session expiry redirect to `/sign-in`.

All endpoint paths live in `app/shared/api-paths.ts`. Add new routes there rather than scattering
string literals.

---

## Server-authoritative pricing and workflow

- The calculator and quote screens render price, imposition, itemized production lines, speed uplift,
  margin, fees and buyer total from API responses. No price arithmetic in the client.
- Speed options are returned only when the chosen printer opted in and can meet the resulting window.
  Unavailable options are absent, not greyed out.
- The buyer tracker renders the API's stage list, finishing sub-steps, state, due date and remaining
  minutes. The client never recomputes workflow.
- The printer dashboard shows one primary action per job from the server. The advance call has no
  required body; the server picks the next owned stage and supports a two-minute undo.
- Stage budgets are display/nudge budgets from the API. They do not replace the locked due date.
- Role projections are enforced server-side. Do not "hide" forbidden fields only in Vue.

When changing pricing, tracker or printer-flow UI, check the corresponding API contract and run the
frontend tests that assert role visibility and stage behavior.

---

## Design system

`app/assets/css/main.css` is the source of tokens.

- Fonts: **Space Grotesk** for UI/headings, **IBM Plex Mono** for labels and numeric accents.
- Primary green: `#0B7A52`; paper/surface neutrals; semantic success, warning, danger and overdue
  colors.
- Tailwind 4 `@theme` tokens plus legacy `--p-*` CSS variables used by workbench components.
- Shared primitives live in `app/components/workbench/ui/` (`ActionBtn`, `ExpandableCard`,
  `StatusPill`, `SlaRing`, `StageDots`, `JobCardFooter`, `SideNav`, breadcrumbs, notifications).
- Keep the shared card, status, breadcrumb and side-navigation patterns. Do not fork a new visual
  language for a single screen.
- Mobile-first: check the smallest layout first, then widen. The app shell and cards are designed for
  phone use in the field.

Localization is a lightweight state plugin (`app/plugins/i18n.ts`) backed by `locales/en.json` and
`locales/sw.json`; the language cookie is `printy-language`.

---

## Testing

```bash
yarn test
yarn typecheck
```

The suite uses the Nuxt test environment with happy-dom (`vitest.config.ts`). Tests cover auth,
API refresh/error handling, calculator and pricing rendering, role routing, buyer/manager/printer
views, tracker behavior, rate card, expandable cards, notifications and law-specific regressions.

When adding a screen, add or update a test in `tests/unit/` that asserts the server payload is rendered
without client-side price/time math and that forbidden role fields are absent.

---

## Build and deploy

```bash
yarn build
node .output/server/index.mjs
```

The production app is expected behind nginx on port 3000. `deploy/nginx.printeka.ke.conf` proxies
`printy.ke` / `www.printy.ke` to the Nuxt server and exposes `robots.txt` and `sitemap.xml` at the
root. Production API traffic goes directly to `https://api.printy.ke`.

Before deploying:

1. Set `NUXT_PUBLIC_API_BASE_URL` and `NUXT_PUBLIC_SITE_URL`.
2. Run `yarn test` and `yarn typecheck`.
3. Run `yarn build`.
4. Restart the Nuxt process and smoke-test sign-in, calculator, quote, payment, track and printer
   advance.

---

## Further reading

- `docs/api-routes.md` — endpoint notes used by the frontend.
- `app/shared/api-paths.ts` — canonical path list.
- `app/shared/workspace.ts` — role and home-route mapping.
- `app/assets/css/main.css` — design tokens.
- `../printy_api/README.md` — API lifecycle, money invariant and role visibility.
