# Printy batch 5 report: fixes (Part A) and full re-verification (Part B)

Branch: `arena/18f266f9-printy-ui`. Part A is commit `9c0dc57`. Part B was read-only.
Date: 5 Dec 2026, local stack (Django `:8000` with `MPESA_FORCE_STUB=1`, Nuxt dev `:3010`).
`law.txt` is not on this machine, so the rules come from the backend "law X.Y" docstrings, as in batches 1–4.

## Recommendation: NO-GO for production (yet)

The whole money path now works in the UI with no API workarounds, at 1440 and 390 px:
sign-up → email confirmation → quote → accept → M-Pesa (stubbed callback) → artwork → production → handover code → receipt → completion → payout release.
All 44 original bugs are fixed in the UI except three that need backend changes (020, the 021 race, and the 022 email subject).

Four new Major problems should block a public launch:

| # | Why it blocks |
|---|---|
| N5 | The printer cannot open the buyer's artwork. "Open file ↗" gives a 401, so a real printer would print blind or stop. |
| N10 | The manager is told "You keep KSh 760" when sending the quote but is paid KSh 595. That is a money promise the platform breaks. |
| N4 | A new, unpriced request sits in the manager's REPLIED lane, and Unresponded shows 0. Managers will miss new work. |
| N3 | A manager the buyer picked on the homepage is not shown as picked on the quote form, but is still sent. The buyer cannot see who gets the job. |

N1 (no UI for the public opt-in; staff tick a second admin box) is an operations blocker for onboarding managers at scale, but it has a workaround.
All five are small, local UI fixes (file:line below). After them and a rerun of journeys C–F, this is a GO.

## How Part B was run

- Playwright scripts in `qa/batch5/partB/*.mjs`. The log of every step is `qa/batch5/partB/log.jsonl` (108 steps). Screenshots are in `qa/screenshots/batch5/partB/` (70 files).
- New accounts made through the sign-up UI and confirmed from the emailed link: `amani.b5@example.com` (buyer, 390 px), `njeri.mgr.b5@example.com` (manager, 1440), `mwangi.print.b5@example.com` (printer, 1440).
- Job: `QR-20261205-0006` (quote request 6, managed job 5, assignment 4, payment 5).
- The only non-UI steps:
  - the stubbed M-Pesa callback (allowed);
  - staff work in the Django admin, which is the real back-office UI: verifying the manager, ticking `manager_public_opt_in` (see N1) and running "release payouts".
- None of the old workarounds W1–W7 were needed.
- Every button that writes was double-clicked. Each sent exactly one request.

## Original bugs: status

"Batch" means fixed in batches 1–4 with tests, and Part B either re-ran the step or ran the same code path.

| Bug | Sev | Stage | Status | Evidence (Part B unless noted) |
|---|---|---|---|---|
| 001 | Blocker | Email verification | Fixed | B4: all 3 confirmation emails arrived; the link confirmed and sign-in worked |
| 002 | Blocker | Manager quote prep | Fixed | D3/D7: priced at 40% margin, sent and locked (1 POST) |
| 003 | Blocker | Quote | Fixed | C5–C7: buyer saw KSh 4,627 and accepted (1 POST) |
| 004 | Blocker | Payment | Fixed | C8/C9: STK 201; after the callback the page updated by itself to "Payment received KSh 4,627, receipt B5QA4627" |
| 005 | Blocker | Artwork | Fixed | C3 upload of `amani-cards.pdf`; D3 approved |
| 006 | Blocker | Delivery | Fixed | D11 code NNDLNG; C12/C13 job Completed |
| 007 | Major | Manager quote prep | Fixed | D1: setup with turnaround hours saved, no trim error; see inventory below |
| 008 | Major | Desk navigation | Fixed | All 3 roles landed on their desks; no redirect loop |
| 009 | Major | Sign-up | Fixed (b5) | B2: "+254 711 222 333" accepted |
| 010 | Major | Calculator | Fixed (b5) | A3: no "KES 0.00"; explains and offers a quote |
| 011 | Major | Calculator | Fixed (batch) | Not re-typed in Part B; covered by tests |
| 012 | Major | Calculator | Fixed (batch) | A3 tiers shown; ordering covered by tests |
| 013 | Major | Quote request | Fixed | C14: quote page shows "DELIVER TO Westlands, Woodvale Grove, 0711 222 333" |
| 014 | Major | Quote | Fixed (batch) | C14: buyer desk lists the job; lanes covered by tests |
| 015 | Major | Manager quote prep | Fixed | After reload only "Revise and resend" shows |
| 016 | Major | Production | Fixed | E3/E4: rates saved and shop live in one double-click, no 409 |
| 017 | Major | Tracking | Fixed | A11: `/track` for job 5 shows all 5 steps done (390 and 1440) |
| 018 | Major | Production | Fixed, with a related new Minor (N6) | At completion all roles say Completed; earlier headlines wrong, see N6 |
| 019 | Major | Manager quote prep | Fixed on the job card; new Major in quote prep (N10) | Card: earnings 595 = payout 595 |
| 020 | Major | Manager quote prep (privacy) | **Still broken (backend)** | D14: adding client "mama mboga b5" with 0712 345 678 shows "wanjiku.qa@example.com linked Printy client" |
| 021 | Minor | Quote | Fixed (UI); backend race open | UI sent 1 POST and 1 "sent a quote" email for quote 6; concurrent requests still need a server lock |
| 022 | Minor | Quote | **Still broken in the email (backend)**; UI copy fixed | Email subject is still "Verified Print Partner sent a quote" |
| 023 | Minor | Artwork | Fixed | Manager approval recorded: "Artwork approved … No artwork action needed" |
| 024 | Minor | Artwork | Fixed (batch) | Not re-tested (only a valid PDF was uploaded) |
| 025 | Minor | Production | Fixed | D15 at 390: no artwork actions after dispatch or completion |
| 026 | Minor | Delivery | Fixed | "Coordinate delivery" only after Ready for dispatch |
| 027 | Minor | Production | Fixed (UI) | Desks show "500 business cards"; the stored title is still the boilerplate in Django admin (backend data); see N11a |
| 028 | Minor | QC | Fixed (gate), with a related new Minor (N8) | QC could not pass until a proof was uploaded; proof status text never moves on |
| 029 | Minor | Payment | Fixed (batch) | Not exercised |
| 030 | Minor | Production | Fixed (batch) | Valid numbers only in Part B |
| 031 | Minor | Tracking | Fixed | A8: wrong phone gives a plain message |
| 032 | Minor | Landing | Fixed (b5) | A5: useful empty state; signed-in label correct |
| 033 | Minor | Landing | Fixed (b5) | A3: tiers with "Usually ready in about N working days · estimate, not a guarantee" |
| 034 | Minor | Landing | Fixed | 0 `_payload.json` 404s in 108 steps |
| 035 | Minor | Landing | Fixed (b5) | 0 hydration warnings captured (the harness records them) |
| 036 | Minor | Sign-up | Fixed (b5) | Friendly errors on the right field; unconfirmed sign-in offers "resend" |
| 037 | Minor | Desk navigation | Fixed (batch) | Not exercised |
| 038 | Minor | Desk navigation | Fixed (batch) | Not exercised |
| 039 | Minor | Static pages | Fixed (b5) | A9: footer Terms, Privacy, Help, How it works and `/legal` work; 404 copy neutral; `/legal` prerenders in the production build |
| 040 | Minor | Tracking | Fixed | A8: unknown code gives a clear message |
| 041 | Cosmetic | Landing | Fixed (b5) | A1: worked-example ticket, no "Ym" |
| 042 | Cosmetic | Landing | Fixed (b5) | A1 at 390: Track link in the header; no stray "+" |
| 043 | Cosmetic | Sign-up | Fixed (b5) | Password box full width |
| 044 | Cosmetic | Payment | Fixed | C13: "Paid · released after delivery" |
| — | — | Landing | Fixed (b5) | Recommended managers empty state (Part A request) |

Totals: **41 fixed, 3 still broken (all backend: 020, 021 race, 022 email subject).**

## New bugs found in Part B

| # | Sev | Stage | Steps | Expected | Actual | Suspected file:line |
|---|---|---|---|---|---|---|
| N1 | Major | Manager onboarding | Verified manager saves `/app/manager/setup` | A "show me to buyers" control | No control; staff must tick `manager_public_opt_in` in Django admin or the manager never appears | `app/pages/app/manager/setup.vue` (missing); API reason `manager_unavailable` at `printy_api/api/manager_views.py:63` |
| N2 | Minor | Printer onboarding | "Create my shop" | Machines list shows the new shop's machines | Stale until a reload | `app/pages/app/printer/shop.vue:102-125` (`createShop` does not reload machines) |
| N3 | Major | Quote request | Pick Njeri on the homepage → "Request quote" → `/app/buyer/new` | Njeri preselected | No manager shown as picked, yet the hidden homepage pick is still sent | `app/pages/app/buyer/new.vue:22` `ref(null)` ignores `pendingManagerSelection()` (`app/stores/calculator.ts:402`); sent at `calculator.ts:556` |
| N4 | Major | Manager quote prep | Buyer requests a quote with no price | Request in "Unresponded" | In REPLIED; Unresponded = 0; detail header says "Sent" | `app/pages/app/manager/quotes/index.vue:23` (`UNRESPONDED` lacks `submitted`), `:31-37` (`groupOf` falls back to replied) |
| N5 | Major | Artwork / Production | Printer on `/app/printer/jobs/4` clicks "Open file ↗" | The file opens | New tab to `http://127.0.0.1:8000/api/job-files/6/download/` with no auth → DRF "401 Unauthorized" | `app/components/workbench/JobWorkspaceResources.vue:155-159` (`fileUrl`), `:184` (plain `<a target=_blank>`); needs an authenticated fetch and blob |
| N6 | Minor | Production / Delivery | Dispatch job, before the printer accepts; later QC passed | "Waiting for printer"; then "Ready for handover" | "Production · Printer accepted"; then "Delivery · Dispatched" before any handover | `app/shared/job-status.ts:149` (`printerStage==='accept'`) |
| N7 | Minor | Delivery | Printer after "Ready for dispatch" | One owner for the handover | Printer card shows "Hand over the parcel / Mark dispatched / Make a code" while also "Ball is with Manager" | printer job page next-step panel |
| N8 | Minor | Production / QC | Printer timeline | Stable stage count; proof status moves on | "Stage 1 of 5", 6 h planned changes to "Stage 1 of 4", 5 h after Accept; proof stays "waiting for manager review" through completion | `app/shared/printer-stage.ts`, `app/shared/job-progress.ts` |
| N9 | Minor | Payouts | Printer desk after completion, before release | Pending KSh 3,470 | "PAYOUTS PENDING KSh 0", lane "COMPLETED AND PAID", while the job says "Not paid out yet" | `app/pages/app/printer/index.vue:45-48`: pending excludes every `completed` job and `paidOut` counts completed as paid, ignoring the payout status |
| N10 | Major | Manager quote prep / Payouts | Price at 40% on 3,305 | "You keep" equals the real payout | Quote prep: "You keep KSh 760". Card and payout: 595. 4,627 = 3,470 printer + 595 manager + 562 fee. The 165 printer-side fee is ignored | `app/shared/quote-flow.ts:348` computes `margin − printyFee` locally instead of reading `broker_payout` |
| N11 | Cosmetic | Several | — | — | (a) manager list title "Print job for Amani Buyer B5" vs card "500 business cards"; (b) empty-text `<button>` on the buyer job page (a11y); (c) picker shows "Njeri Manager B5" twice instead of "Njeri M."; (d) Faster/Fastest say "Timing confirmed with your quote" (`app/composables/usePublicCalculator.ts:56` still uses the old "Ready in about Xh"); (e) unknown manager "Dale Carnegie" in the picker (local data) | as listed |
| N12 | Minor (backend) | Notifications | Whole journey | Emails at dispatch, completion and payout | No email after "Payment Confirmed" and "New Job Created". "Quote accepted" goes to the printer before any dispatch | backend notification hooks |

### Harness notes (not product bugs)

There were 7 FAIL steps in the log. One is the real BUG-020 (D14). The other six were harness misses, each re-checked by eye or by the request log:
- D0d: admin success text not matched.
- C4: the picker has no `aria-pressed`.
- C7: Accept opens a confirmation first; C7b passed.
- D12: the code box was read as "", but the POST carried NNDLNG.
- C11: the wrong-code message was read before it rendered; the screenshot shows it.
- D1: same moment as N1.

E9.0 logged a false PASS for "Open file ↗". That is N5.

### Console errors and failed requests (all journeys, both widths)

- 11 failed requests. All were deliberate negative tests:
  - 6 × `400 /api/auth/login/`: sign in before confirming, and a wrong password, for each role;
  - 2 × `404 /api/track/…?phone=0799…`: wrong phone;
  - 2 × `404 /nope-b5`: the 404 page;
  - 1 × `400 /delivery/confirm/`: wrong handover code.
- Console: 11 "Failed to load resource" lines matching the above, plus **1 × 401 from N5**.
- No page errors, no hydration warnings, no `_payload.json` 404s.
- Horizontal overflow: 0 on every measured screen at 390 and 1440.

## Stage-by-stage

| Stage | Open bugs | Worst severity |
|---|---|---|
| Landing / Calculator / Static pages | 1 (N11d) | Cosmetic |
| Sign-up / Sign-in / Email verification | 0 | — |
| Manager onboarding | 1 (N1) | Major |
| Printer onboarding | 1 (N2) | Minor |
| Quote request | 2 (N3, N11c) | Major |
| Manager quote prep | 4 (020, N4, N10, N11a) | Major |
| Quote sent / received | 2 (021 race, 022 email) | Minor |
| Payment (M-Pesa) | 0 | — |
| Artwork | 1 (N5) | Major |
| Production / QC | 3 (N6, N8, N11b) | Minor |
| Delivery / handover | 2 (N6, N7) | Minor |
| Tracking | 0 | — |
| Payouts | 2 (N9, N10) | Major |
| Notifications (backend) | 1 (N12) | Minor |

## P.value.trim risk inventory (re-checked)

There are 120 `.trim()` calls left in `app/`, excluding `safeTrim`. Each was classed by where its value comes from:

- **Form refs bound to text, tel, email or textarea inputs** (sign-in, sign-up, shop, clients, quotes, offline claim, handover, track, M-Pesa phone): always strings. The refs start as `''` and are filled from API fields with `|| ''`, for example `shop.vue:84-89`.
- **Wrapped first**: `String(x ?? '').trim()` or behind a `typeof === 'string'` guard (`vocabulary.ts`, `job-codes.ts`, `job-status.ts`, `printer-stage.ts`, `api.ts`, `breadcrumbs.ts`, `rate-card.ts`, `settlement.ts`, `auth-errors.ts`): safe.
- **`v-model` on `type="number"`**: only three. `manager/setup.vue:171` was the BUG-007 crash and now goes through `parseOptionalNumber`. `printer/shop.vue:365,368` (machine width and height) are read with `Number(...)` and never trimmed.
- **Typed `string` parameters fed by the API**: `useBuyerJourney.ts:66` `sentence(status)` and `buyer/index.vue:56` `humanize(request.status)`. They would throw only if the API sent a non-string status. **Residual low risk.** Wrapping them in `safeTrim` would close it.
- Name initials: `AccountMenu.vue:14` and `settings.vue:31` use `auth.user?.name || …`. A numeric name would throw. Low risk.

The QA-reported crash path is gone. Part B saw no page errors.

## QA data to delete

**Production:**
- users 33, 34, 35;
- shop 10;
- quote request 51;
- the phone-only client.

**Local DB (this machine only):**
- `dup.phone.qa@example.com` (user id 9; created by a `dry_run` sign-up probe);
- `amani.b5@example.com`, `njeri.mgr.b5@example.com`, `mwangi.print.b5@example.com`;
- shop "Mwangi Print Hub" and its rate card;
- quote request 6 (`QR-20261205-0006`) with its quote and response 8;
- managed job 5, assignment 4, payment 5 (`TEST-CR-10`, receipt B5QA4627), job files including the proof, the payout rows from the release;
- client "mama mboga b5" (D14, linked to Wanjiku);
- the files in `/home/user/qa/sent_emails`.
