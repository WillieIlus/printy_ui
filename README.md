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
| `yarn dev` | Start the Nuxt dev server (with the local `/api/**` proxy). |
| `yarn build` | Static production build (`nuxt generate`) into `.output/public`. |
| `yarn build:server` | Optional Nitro/SSR server build (`nuxt build`) — not used in production. |
| `yarn preview` | Preview the generated static output. |
| `yarn generate` | Alias for `yarn build`; static generation into `.output/public`. |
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
| `/app/admin/custody`, `/app/admin/disputes`, `/app/admin/payout-run` | `super_admin` | Custody, disputes and batched payout runs. |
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
server/api/              local development /api proxy (not deployed)
server/routes/           sitemap.xml source, prerendered to the static output
deploy/                  DigitalOcean static app spec and static nginx fallback
tests/                   Vitest suite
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

## Build and deploy (static)

The frontend is deployed as a **static site** on DigitalOcean App Platform behind Cloudflare.
There is no Nuxt/Nitro, Node, pm2 or nginx process for the frontend in production.

```bash
yarn test
yarn typecheck
yarn build          # nuxt generate -> .output/public
```

`yarn build` (= `yarn generate`) emits `.output/public`:

- prerendered public pages such as `index.html`, `sign-in`, `terms`, `track`, `/join/manager`;
- `200.html` / `404.html` empty SPA fallbacks for signed-in `/app/**` routes and dynamic URLs;
- `robots.txt` and the build-time prerendered `sitemap.xml`;
- fingerprinted `/_nuxt/**` assets and static files from `public/`.

DigitalOcean App Platform static-site settings:

| Setting | Value |
| --- | --- |
| Repository / branch | `WillieIlus/printy_ui` / `main`, auto-deploy on push |
| Build command | `yarn build` (or `yarn generate`) |
| Output directory | `.output/public` |
| Environment | `node-js` build only; static hosting serves the output |
| Catchall document | `200.html` (SPA fallback for deep links such as `/app/admin/payout-run`) |
| Build env | `NUXT_PUBLIC_API_BASE_URL=https://api.printy.ke/api`, `NUXT_PUBLIC_SITE_URL=https://printy.ke` |

`deploy/digitalocean-app.yaml` is the reference App Platform spec (static site, FRA region,
catchall `200.html`). Apply it to an existing app with
`doctl apps update <app-id> --spec deploy/digitalocean-app.yaml`, or set
**Settings → Static Site → Custom Pages → Catchall** to `200.html` in the DigitalOcean dashboard.
If the catchall setting is absent, App Platform falls back to the generated `404.html` SPA shell
(deep links still boot client-side but respond with HTTP 404). No Node service should be started.

The browser calls `https://api.printy.ke/api` directly (cookies/CORS are handled by the Django
API); no `/api` proxy or Node server is needed in production. `deploy/nginx.printeka.ke.conf` is
an optional **static** nginx fallback for self-hosting `.output/public` with `try_files ... /200.html`.
The old SSR instructions (`node .output/server/index.mjs` behind nginx port 3000) are obsolete;
`yarn build:server` exists only for optional local/SSR debugging.

Before publishing a static build: set `NUXT_PUBLIC_API_BASE_URL` and `NUXT_PUBLIC_SITE_URL`, run
`yarn test`, `yarn typecheck` and `yarn build`, then smoke-test sign-in, calculator, quote, payment,
track and the role desks against the deployed static output.

---

## Further reading

- `docs/api-routes.md` — endpoint notes used by the frontend.
- `app/shared/api-paths.ts` — canonical path list.
- `app/shared/workspace.ts` — role and home-route mapping.
- `app/assets/css/main.css` — design tokens.
- `../printy_api/README.md` — API lifecycle, money invariant and role visibility.
