# Printy — Figma Export

A complete, Figma-ready export of the **Printy** website so the site can be
rebuilt in Figma as **editable components**. This folder contains everything needed:
design tokens, brand assets, fonts, a component reference sheet, and full-page
captures of every template at desktop (1440px) and mobile (390px) widths — both the
public site and the authenticated `/app/*` dashboards.

> **Scope:** the full site — public pages (marketing, auth, track) **and** all four
> role dashboards (admin, buyer, manager, printer). See the dashboard data note in
> section 8.

---

## 1. What's in this folder

```
figma-export/
├── tokens/
│   ├── tokens.json          # DTCG design tokens (import as Figma variables)
│   └── tokens.md            # human-readable token reference
├── svg/                     # brand logos + icons (optimized SVG)
├── fonts/                   # Aglet Sans + Montserrat (see fonts.md for licence)
│   └── fonts.md
├── images/                  # key raster imagery (hero, products, proofs, …)
├── desktop/                 # 1440px full-page captures (PNG + rendered HTML)
├── mobile/                  # 390px full-page captures  (PNG + rendered HTML)
├── pdf/                     # editable vector PDFs (desktop/ + mobile/) — open in Illustrator
└── scripts/                 # token + asset generation + capture scripts
```

| Folder       | Use in Figma                                   |
| ------------ | ---------------------------------------------- |
| `tokens/`    | Import `tokens.json` as **Variables** (DTCG)   |
| `svg/`       | Drop into Figma as **SVG components**           |
| `fonts/`     | Install locally, or use the Google Fonts link  |
| `images/`    | Place onto frames as image fills               |
| `desktop/`   | One frame per template, 1440px wide            |
| `mobile/`    | One frame per template, 390px wide             |
| `pdf/`       | Vector PDF of each template, editable in Illustrator |

---

## 2. Design tokens

`tokens/tokens.json` is a **DTCG** file with role-based names — never raw hex.
Token names are namespaced under `printy.*` and grouped by type:

- `printy.color` — brand + semantic colours (e.g. `printy-primary`, `printy-bg`, `printy-text-muted`)
- `printy.role.{client,partner,production}` — role colour overrides
- `printy.typography.{font-family,font-size,font-weight,letter-spacing}`
- `printy.spacing`, `printy.radius`, `printy.shadow`, `printy.motion`

**Import into Figma:**

1. Figma → **Settings** → **Variables** tab → scroll to **Variables**.
2. Click the **file icon** next to a set and choose **Import JSON**.
3. Select `figma-export/tokens/tokens.json`.
4. Choose **Modes** mapping — the default single mode is fine; you can add
   light/dark or client/partner/production modes from the `printy.role` groups.
5. Set colours to **Color** type, typography to **Font** type, etc., where Figma
   inferred them. Review and fix any types it guessed wrong.

Reference the full list with descriptions in `tokens/tokens.md`.

---

## 3. Fonts

Two families are used across the site:

| Family        | Weights         | Licence            | Notes |
| ------------- | --------------- | ------------------ | ----- |
| **Aglet Sans** | 200–900 + italics | Proprietary       | Install the TTFs in `fonts/` locally. **Confirm a commercial licence** before shipping to production. |
| **Montserrat** | Variable (woff2) | OFL                | Also available via [Google Fonts](https://fonts.google.com/specimen/Montserrat). |

See `fonts/fonts.md` for full licence and source details.

**Install locally:** double-click each `.ttf`/`.woff2` in `fonts/` and install via
your system font manager, then restart Figma. If you prefer, load Montserrat from
the Google Fonts link above and only install Aglet Sans locally.

---

## 4. Brand assets (`svg/`)

Optimized, minified SVGs with `viewBox` kept and hardcoded `width`/`height` stripped
so they scale freely in Figma.

**Logo components** — `printy-logo-{brand,mono,on-dark}.svg`,
`printy-mark-{brand,mono,on-dark}.svg`, `printy-wordmark-{brand,mono,on-dark}.svg`

**Icons** — `icon-favicon.svg`, `icon-nairobi-skyline.svg`

Tip: drop each into Figma, then convert repeated logo/mark usage into **Components**
with variants for tone (brand / mono / on-dark) so the whole team stays in sync.

---

## 5. Component sheet

`desktop/component-sheet.png` (and the matching `.html`) is a reference sheet that
renders every reusable component on a plain background, in all of its key states
(default / hover / active / disabled / error), each labelled with its name.

Components covered:

- **Branding:** PrintyLogo (logo / mark / wordmark × brand / mono / on-dark)
- **Layout:** Wordmark
- **UI:** ButtonLink, Card, Alert, StatusPill, FieldError, SectionLabel, Stat,
  NavChip, MonoChip, EmptyNote, Loading, NextStepCard
- **Marketing:** SectionHead

Use this sheet to build matching **Figma components** with variants and
auto-layout before laying out the templates.

---

## 6. Template captures

Each template was captured full-page at two widths. For every template you
get:

- `desktop/<template>.png` — full-page screenshot @ **1440px**
- `desktop/<template>.html` — the **rendered HTML** for html.to.design
- `mobile/<template>.png`  — full-page screenshot @ **390px**
- `mobile/<template>.html` — the **rendered HTML** for html.to.design

**Templates included (45 total = 18 public + 27 dashboard):**

Public — Marketing: `marketing-home`, `marketing-about`, `marketing-how-it-works`,
`marketing-for-managers`, `marketing-for-shops`, `marketing-help`,
`marketing-contact`, `marketing-quote`, `marketing-privacy`, `marketing-terms`,
`marketing-legal`.
Auth: `auth-sign-in`, `auth-sign-up`, `auth-forgot-password`,
`auth-reset-password`, `auth-confirm-email`.
App: `track-index`.

Dashboards — **Admin**: `admin-overview`, `admin-jobs`, `admin-quotes`,
`admin-managers`, `admin-printers`, `admin-custody`, `admin-disputes`.
**Buyer**: `buyer-overview`, `buyer-new-job`, `buyer-job-detail`.
**Manager**: `manager-overview`, `manager-jobs`, `manager-quotes`,
`manager-clients`, `manager-rates`, `manager-setup`, `manager-quote-detail`.
**Printer**: `printer-overview`, `printer-shop`, `printer-rates`,
`printer-setup`, `printer-payouts`, `printer-job-detail`.
**Shared**: `app-messages`, `app-settings`, `app-offline-claim`,
`app-client-invite`.

### Recommended rebuild workflow

1. **Install fonts** (section 3) so captures and Figma match.
2. **Import each template** via the **html.to.design** Figma plugin:
   - Open the plugin, point it at the **rendered HTML** file.
   - For desktop, use `desktop/*.html`; for mobile, use `mobile/*.html`.
   - Do this for both widths to get desktop + mobile frames in one file.
3. **Import tokens** as Figma Variables (section 2) and wire them to the imported
   colours/typography.
4. **Turn repeated parts into components** — nav, footer, buttons, cards, chips,
   status pills, section heads — referencing the **component sheet** (section 5)
   for the canonical states and variants.
5. Use the PNG captures as a visual reference while you assemble auto-layout.

> **Note on html.to.design:** the HTML files are the live-rendered DOM, so the plugin
> reconstructs a faithful, editable version. Replace any web-font-dependent text with
> the installed fonts for pixel-accurate output.

---

## 7. Editable PDFs (Illustrator)

Since a native `.fig` isn't possible, every template is also exported as a **fully
editable vector PDF** in `pdf/desktop/` and `pdf/mobile/` (one `.pdf` per template,
same naming as the PNG/HTML captures). These open directly in **Adobe Illustrator**
for direct editing — no plugin needed.

**What makes them editable:**

- **Vector, not raster** — text and shapes are real vector paths, not screenshots.
  Scale freely without losing quality.
- **Editable text** — text is real, selectable text (glyph operators), not an image.
- **Fonts embedded & subsetted** — Aglet Sans and Montserrat are embedded, so the
  type renders correctly on any machine. (Aglet Sans is a variable font, so Chromium
  embeds it as **Type 3** glyph outlines — these are editable vector paths in
  Illustrator. Retype the copy in Figma/Illustrator for live, font-driven text.)
- **Full page** — each PDF is a complete full-page sheet matching the PNG capture.

**Page sizes:** each PDF is sized to the template's exact content dimensions
(1440px or 390px wide × full content height). A small number of very tall pages
(the long legal docs, some dashboards) can't render as a single oversized page in
Chromium's print engine, so those fall back to a **paginated A3 landscape** sheet —
still fully vector and editable, just split across multiple A3 pages.

**Tip:** open a PDF in Illustrator, use **Select** / **Direct Selection** to edit
paths and text, and **File → Place** or copy-paste into a Figma canvas to rebuild.

---

## 8. Regenerating everything

The scripts in `scripts/` reproduce this folder from source:

```bash
# Design tokens (from app/assets/css) → tokens/tokens.json + tokens.md
python3 figma-export/scripts/build_tokens.py

# Optimize + copy brand SVGs → svg/
python3 figma-export/scripts/optimize_svgs.py
npx -y svgo@3 -f figma-export/svg -o figma-export/svg --multipass

# Full-page public captures → desktop/ + mobile/
node figma-export/scripts/capture.mjs   # requires the Nuxt dev server on :3000

# Dashboard captures (mocked auth + API) → desktop/ + mobile/
node figma-export/scripts/capture-dashboards.mjs   # requires the dev server on :3000

# Editable vector PDFs (Illustrator) → pdf/desktop/ + pdf/mobile/
node figma-export/scripts/export-pdf.mjs   # requires the dev server on :3000
```

Capture scripts read `PRINTY_BASE_URL` (default `http://localhost:3000`). The
dashboard and PDF scripts mock the session and all `/api/**` responses in the browser
(`scripts/dashboard-mock.js`) because no backend is running locally.

---

## 9. Notes & caveats

- **Aglet Sans is proprietary.** Confirm a commercial licence before production use.
- **Dashboard captures use mocked data.** The repo is frontend-only — no backend
  is running locally — so the `/app/*` dashboards were captured by injecting a
  logged-in session and intercepting every `/api/**` request with sample data
  (`scripts/dashboard-mock.js`). The **layout, navigation, and components are
  faithful**, but the sample records (job/quote/client names, amounts, statuses)
  are illustrative placeholders. Swap them for real data when rebuilding.
- **Auth-gated static routes** — `/auth/change-password` and `/notifications`
  redirect to sign-in when logged out, so they don't produce a standalone public
  template and were excluded (they'd duplicate the sign-in capture).
- Token-gated dynamic routes (`/track/[token]`, `/notifications/[id]`,
  `/client/[token]`) need valid tokens to render content and were therefore not
  captured as static templates.
- Lucide icons render at runtime inside Vue components; there are no standalone icon
  files to export — recreate the icon set as a Figma icon library from the lucide
  collection, or use the icons shown inside the captured components.
