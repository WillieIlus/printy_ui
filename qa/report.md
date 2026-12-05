# Printy end-to-end QA report

**Date:** 2026-12-04. **Mode:** read-only. No code, config or data models were changed in either repo.
**Full bug log:** `qa/results.txt` (BUG-001 to BUG-044). **Screenshots:** `printy_ui/qa/screenshots/`. **Raw logs:** `qa/logs/`.

## What was tested: the local stack, not printy.ke

`https://printy.ke` and `https://api.printy.ke` failed the TLS handshake from the sandbox, so everything below ran against a **local copy**:

| Piece | How it ran |
|---|---|
| Front end | printy_ui @ `347ddd8`, the real production build (`.output`). A small proxy on :3000 forwards `/api` and `/media` to Django and rewrites the hard-coded `https://api.printy.ke` to the same origin. A node preload (`qa/ssr-rewrite.mjs`) does the same for SSR fetches. |
| API | printy_api @ `e38d2a0`, Django runserver on :8000, embedded PostgreSQL. Test-only settings overlay `qa/qa_settings.py` removes X-Frame-Options and sets SameSite=None cookies so the admin could be shown in the preview frame. |
| M-Pesa | `MPESA_FORCE_STUB=1`, so no Daraja call and no money moved. The stub never confirms on its own, so the success callback was **simulated** with a Safaricom-shaped `stkCallback` POST. |
| E-mail | File backend (`qa/sent_emails/`). |
| Browser | Playwright with headless Chromium 143. Headed mode was impossible because there is no display. Viewports were 1440×900 and 390×844. |
| Accounts | Buyer `wanjiku.qa@example.com`, printer `kamau.print.qa@example.com`, manager `otieno.mgr.qa@example.com`, all signed up through the UI. Because of BUG-001, e-mail confirmation went through the API. The manager approval (`manager_verified`, `manager_public_opt_in`) was **set in the DB**: the user hit "CSRF cookie not set" in the framed admin and said to go ahead without it. |

**Journeys A–F were all attempted and logged.** One job (QR-20261204-0001 / MJ-20261204-0001, KSh 798) was taken from quote request all the way to **Completed** on all three desks. Getting there needed **seven API workarounds (W1–W7 in results.txt)**, because six steps of the core money path have no working UI.

---

## 1. Bugs by stage

| Stage | Bugs | Worst severity | IDs |
|---|---:|---|---|
| Landing | 6 | Minor | 032, 033, 034, 035, 041, 042 |
| Calculator | 3 | Major | 010, 011, 012 |
| Sign-up/Sign-in | 3 | Major | 009, 036, 043 |
| Email verification | 1 | **Blocker** | 001 |
| Quote request | 1 | Major | 013 |
| Artwork upload | 3 | **Blocker** | 005, 023, 024 |
| Manager quote prep | 5 | **Blocker** | 002, 007, 015, 019, 020 |
| Quote sent/received | 4 | **Blocker** | 003, 014, 021, 022 |
| Payment (M-Pesa) | 3 | **Blocker** | 004, 029, 044 |
| Production | 5 | Major | 016, 018, 025, 027, 030 |
| QC | 1 | Minor | 028 |
| Delivery | 2 | **Blocker** | 006, 026 |
| Tracking | 3 | Major | 017, 031, 040 |
| Desk navigation | 3 | Major | 008, 037, 038 |
| Static pages | 1 | Minor | 039 |
| **Total** | **44** | 6 Blocker · 14 Major · 20 Minor · 4 Cosmetic | |

---

## 2. Every place that can throw "P.value.trim is not a function"

The minified name `P` is chunk-local. Only **two** sites in the production bundle contain the literal `P.value.trim()`:

| # | Bundle | Source | Can it throw? | Trigger |
|---|---|---|---|---|
| 1 | `_nuxt/Dfr3c5o9.js` — `turnaroundHours:P.value.trim()?Number(P.value):null` | **`app/pages/app/manager/setup.vue:108`** (saveProfile). The ref is created at `:54` as `ref('')`, hydrated as a String at `:69`, and bound at **`:169`** with `v-model` on `<input type="number">`. | **YES. Reproduced and stack captured.** | As a manager, open **/app/manager/setup**, **type anything in "Turnaround (hours)"** ("48", "300 ", "0", "-5", "1e3"), then click **Save**. Vue's number input turns the value into a Number (300), so `.trim()` throws. The page's try/catch catches it and shows the raw message as a red alert, so nothing is saved and no uncaught `pageerror` fires. Saving with the field **empty** works. |
| 2 | `_nuxt/ciXUfZkg.js` — `const u=P.value.trim()` ("Give the machine a name.") | `app/pages/app/printer/shop.vue:160` (`machineName`, `ref('')` at :59, plain text input at :354, reset to `''` at :182) | No. It only ever holds a string. Adding a machine with an empty name, spaces or valid input never threw (E8). | n/a |

**Captured stack for #1:**
```
TypeError: P.value.trim is not a function
    at $ (/_nuxt/Dfr3c5o9.js:1:2868)                 ← setup.vue saveProfile
    at jr (/_nuxt/BfX1-jUG.js:2:21730)               ← Vue callWithErrorHandling
    at mt (/_nuxt/BfX1-jUG.js:2:21800)               ← callWithAsyncErrorHandling
    at HTMLButtonElement.n (/_nuxt/BfX1-jUG.js:4:50247)  ← @click invoker
value at throw: typeof P.value === "number", P.value === 300
```

**Other `.trim()` calls on values that may not be strings.** These would throw a *different* minified message, but they are the same class of bug:

| Source | Why it could be non-string | Message it would give |
|---|---|---|
| `app/components/marketing/ManagerCards.vue:28-29` (and the name helpers at :91 and :104) | `display_name` from `/api/public/recommended-managers/` can be null | `Cannot read properties of null (reading 'trim')` |
| `app/stores/calculator.ts:506` `options?.selectedManagerPublicId?.trim()` | Fed from `pendingManagerSelection()` (localStorage). A numeric id saved there throws. | `…selectedManagerPublicId?.trim is not a function` |
| `app/shared/calculator-config.ts:99` `(option.label ?? option.display_name ?? '').trim()` | A config option with a numeric label (e.g. a quantity chip) | `(…).trim is not a function` |
| `app/error.vue:15-17` `statusMessage?.trim()` / `message?.trim()` | Non-string `statusMessage` passed to `createError` | `…trim is not a function` inside the error page itself |
| `app/pages/app/printer/shop.vue:104, :111` `newShopName.value.trim()` | Prefilled from `peekSignupDetails().organisation` (localStorage, :226) | Low risk (only if storage is tampered with) |

I statically reviewed all 117 `.trim()` calls (62 of them `.value.trim()`). Every other `.value.trim()` reads a ref that is bound to a text, tel, email or textarea input and initialised to `''`, so they are safe.

---

## 3. Top 10 bugs, ordered by how many users each would block

| Rank | Bug | Who is blocked | Why it ranks here |
|---:|---|---|---|
| 1 | **BUG-001** Confirmation link always says "missing its key" | **Every new user of every role** | No new account can be verified from the e-mail, so nobody new gets past sign-in. |
| 2 | **BUG-002** Manager quote page hides the prep panel for every new request | Every manager **and** every buyer waiting on a quote | The API's "submitted" status is shown as "sent", so no quote can be prepared or sent from the UI. |
| 3 | **BUG-003** No Accept button on a received quote | Every buyer | No buyer can say yes to a price. |
| 4 | **BUG-004** Pay only works for an existing managed job, which only exists after payment | Every buyer | No first payment is possible from the UI. |
| 5 | **BUG-006** Dispatch and receipt need a handover code the UI never asks for | Every job, every role | No job can reach Delivered or Completed. Money stays in escrow and payouts never start. |
| 6 | **BUG-005** Uploaded artwork can't be approved by the manager | Every buyer who uploads artwork (the main path) | The STK push is refused with "Waiting for your manager to approve the artwork". |
| 7 | **BUG-008** An expired 30-minute access token makes any reload or bookmark sign the user out | Every signed-in user, several times a day | Recoverable by signing in again, but it hits everyone. I had earlier dismissed this as a setup artefact; the root cause is now confirmed in `stores/auth.ts:15-18`. |
| 8 | **BUG-013** The "Deliver to" address is required, then thrown away | Every buyer and their rider | Every order arrives without an address. |
| 9 | **BUG-011** Clearing the quantity box snaps to 1, so typing "250" gives 1,250 | Every calculator user who edits quantity the usual way | 5× wrong prices and orders. |
| 10 | **BUG-007** "P.value.trim is not a function" on manager setup | Every manager who sets a turnaround | The profile can't be saved with a turnaround. |

Just outside the top 10: BUG-009 (sign-up rejects `+254 722 000 111`), BUG-017 (public tracking shows "Quote accepted — Current" on completed jobs), BUG-012 (switching back to Standard speed raises the price above Fastest), BUG-020 (managers can learn the e-mail behind any phone number) and BUG-016 (a second rate-card save silently fails with 409).

### Cross-role check (Journey F)
- **Prices agreed at every step:** buyer KSh 798; manager KSh 798 client and KSh 570 cost; printer KSh 570 payout.
- **Status labels, references and owners did not agree (BUG-018).** At the same moment:
  - The printer showed "Accepted", the manager "Assigned" and the buyer "Production".
  - The printer and public tracking used "MJ-…", while the manager and buyer used "QR-…".
  - The buyer was told "Waiting on your manager" while the ball was with the printer.
- **The manager is shown the wrong earnings (BUG-019).** The card shows "Margin 228", but the settlement pays the broker 137, with a Printy fee of 91.

---

## 4. What could not be tested, and why

| Not tested / only partly tested | Reason |
|---|---|
| **Production site printy.ke** | TLS failure from the sandbox. All results are from the local stack at the commits above. Domain cookies, CDN, real CSP and real throttle settings on prod may behave differently. |
| **Headed browser** | No display in the sandbox. Only headless Chromium was used, with no Safari/iOS and no real Android keyboard. |
| **Real M-Pesa (Daraja sandbox)** | Stub only (`MPESA_FORCE_STUB=1`), with a simulated success callback. Cancelled, timeout and wrong-PIN callbacks (e.g. ResultCode 1032) and the UI polling/receipt states were not exercised, because the UI can't start a payment (BUG-004). |
| **Admin verification by the user** | The admin login inside the preview frame failed with "CSRF cookie not set" (third-party cookies blocked in the frame). With the user's agreement the manager was approved directly in the DB. |
| **UI for accept, artwork approval, payment, dispatch and receipt** | These are impossible by design of the current build (BUG-003/004/005/006). The flow was continued via the API (W3–W7), so anything that UI *would* do (button states, double-click, pay-button disabled states, the M-Pesa ticker) is untested. |
| **"Price updated" state and revised quotes** | The manager can't revise in the UI, and the quote was sent without speed options, so the buyer's speed picker and the "price updated" banner never appeared. |
| **Finishing-price effect on the live calculator** | My edit landed on the wrong finishing row, and every later save hit the 409 (BUG-016). After that the printer account was rate-limited (HTTP 429, "available in ~2,250 s") because of my test volume, so I couldn't confirm the version mismatch server-side either. |
| **Payouts (B2C) to printer and manager** after completion | Not reached in the time available. Settlement figures were read from the job card only. |
| **Disputes, "Raise a problem", reassign/decline flows, offline-client claim link** | Not exercised. Decline was visible but not clicked, to keep the single test job intact. |
| **SMS/WhatsApp notifications** | Not configured locally. Only the file e-mail backend was checked (it showed the duplicate e-mail, BUG-021). |
| **Large-format pricing** | No printer has large-format rates, so it shows KES 0.00 (BUG-010). Real large-format quotes are untested. |
| **True two-tab races in the UI** | Simulated with parallel API calls (send-to-client, STK push) rather than two real browser tabs. |

## Withdrawn findings
- **"Printer lands on /app/buyer after sign-in"** — re-tested from a fresh context: the printer lands on `/app/printer`. Withdrawn.
- **"Hard reload bounces to sign-in" as a setup artefact** — that dismissal was wrong. This is a real bug, now logged as **BUG-008**.
