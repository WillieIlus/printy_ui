# Printy UI/UX Audit — 2026-11-28

Scope: this repository (`printy_ui`, Nuxt 4 frontend for printy.ke). Everything below was verified
against the actual source on branch `arena/566008f7-printy-ui`. The backend (`printy_api`, Django)
is a separate repo and is not available in this sandbox; where an issue originates server-side this
is stated explicitly.

Baseline: `yarn test` — 118 files / 1048 tests, all passing before any change.

Two strings quoted in the brief ("Your Print Manager has done the pricing for you…",
"Replied 1 · QR-20261128-0045 · Awaiting production match") do **not** exist verbatim in this
frontend. They are produced by the *combination* of backend copy (`next_step.explanation`,
`stage_note`, status labels) and frontend rendering rules documented below — the frontend renders
backend stage copy verbatim even after the job has moved past that stage, and composes role labels
("No action needed", "Waiting on your manager") that produce exactly the confusing readings in the
brief. The frontend-side causes are real and fixed here; the backend strings themselves are
documented as blockers where they cannot be touched from this repo.

Severity scale: **P1** breaks trust or blocks a decision · **P2** confuses or adds real friction ·
**P3** wording/polish.

---

## A. Completed jobs show instructions from earlier stages (P1, bug + design)

**Where:** `app/utils/design/next-action.ts` (`toNextActionItem`, `buildWorkflowPanel`),
`app/components/design/job/JobCard.vue`, `app/components/design/tracker/FloatingNextStepCard.vue`,
`app/components/workbench/tracker/BuyerJobsInProgress.vue`, manager dashboard
(`app/components/workbench/views/ManagerView.vue`).

**Existing behaviour:**

1. `toNextActionItem` renders `explanation: text(step.explanation) || defaultExplanation(...)`. The
   backend's per-stage explanation (e.g. "Review the price and delivery date…") is shown **verbatim
   even when `completed` is true**. Only `headline` is overridden (`'Job completed'`). This is the
   direct cause of "your money stays safe in escrow until you confirm delivery" appearing on a
   delivered job — the card is showing the quote-stage explanation from the backend.
2. `buildWorkflowPanel` still emits `nextAction` from `job.next_step` for a completed job, so a
   delivered job can render a stale action label on the tracker/manager panel.
3. `JobCard.vue` renders the owner line as
   `Next up: {{ viewerOwnerLabel(...) || job.owner.label || waitingOnLabel(...) }}` +
   `ownerExplanation(...)`. When the job is complete (`owner.role === 'none'`) this composes:
   **"Next up: No action needed This job is complete."** — the exact reading in the brief. "Next
   up:" is literally wrong for a finished job.
4. `BuyerJobsInProgress` (dashboard section "Your jobs in progress") renders whatever the tracked
   jobs endpoint returns with no separation of completed jobs; a delivered job sits in the same
   list, in the same visual style, as active work (it only gets a thin green border via
   `TrackTicket`/`tracket--delivered`). Delivered jobs also keep the full interactive card
   (see section B).
5. `FloatingNextStepCard` correctly hides itself when `item.completed`, but the manager dashboard
   focus job is chosen as `m.jobs.find(job => job.next_step?.is_mine) ?? m.jobs[0]` — the *first
   job in the server list* even if it is complete, so the dashboard's big black next-step block can
   belong to a finished job (showing nothing) while an actionable job sits below the fold.

**Why it is a problem:** A completed job telling the user to review a quote destroys trust in every
other message. The user cannot tell whether payment is still expected.

**Expected:** A completed job says it is complete, in plain words, once. No stage instructions from
earlier phases. Completed work is visually folded below active work everywhere.

**Fix (implemented):** `toNextActionItem` overrides backend copy when completed (headline
"Job completed", explanation per escrow outcome, no waiting label, no stale reassurance);
`buildWorkflowPanel` drops `nextAction` when completed; `JobCard` replaces the "Next up:" line with
a "Complete" state when the owner is `none`/job done; dashboards fold delivered jobs under active
ones (details in section B/D).

---

## B. Overview pages are work surfaces (P1, workflow issue)

**Where:** buyer dashboard `app/components/workbench/views/BuyerView.vue`,
`app/components/workbench/tracker/BuyerJobsInProgress.vue`; manager dashboard
`app/components/workbench/views/ManagerView.vue`.

**Existing behaviour:**

1. Buyer dashboard section "Quotes waiting for you" renders **Accept / Counter / Decline buttons
   that do nothing** except `scrollTo('#quotes')`. They are not wired to any action. A user can
   believe they accepted a quote when they only scrolled the page.
2. `BuyerJobsInProgress` mounts the **full** `JobCard` on the dashboard: primary action button
   (`runPrimary` → `performJobAction`), printer select for dispatch, note form (posts messages),
   thread tabs, secondary actions. The dashboard is a second place to do (and half-do) job work,
   duplicating `/app/buyer/jobs/:id`.
3. Manager dashboard `FloatingNextStepCard` performs job actions inline (`performJobAction`)
   directly from the dashboard, duplicating the job detail page.
4. The same buyer dashboard also shows: "Needs your approval" approvals, a "Quotes to review" stat,
   the "Quotes waiting for you" section, and the full "Quotes" section — the same signal four times
   on one page, with three different counts.

**Why it is a problem:** two sources of truth for actions; fake buttons; states that can drift
between dashboard and detail (the stale-message class of bugs). The overview stops answering "what
do I do next" and starts demanding reading.

**Expected:** Overview = attention + next action + who + link. All mutating controls live on the
job/quote detail page.

**Fix (implemented):** dashboard renders of `JobCard` get an `overview` mode (prominent black
next-action block that *links* to the detail page; no perform button, no shop select, no note form,
no thread, no secondary actions); delivered jobs fold below active ones; manager dashboard
`FloatingNextStepCard` becomes read-only with a link; fake Accept/Counter/Decline buttons removed;
quote rows link to their detail; duplicate stat/section noise trimmed.

---

## C. M-Pesa error states a certainty it cannot have (P1, bug)

**Where:** `app/stores/mpesa.ts` (`initiate` catch-all), `app/components/workbench/MpesaCheckout.vue`
(`STATE_META.error`).

**Existing behaviour:**

```ts
} catch {
  this.phase = 'error'
  this.errorMessage = "We couldn't reach M-Pesa. No payment was taken. Please try again."
}
```

Every failure of the STK-push request — 400 "invalid phone", 401 session expired, 422 "quote not
payable", 429, 5xx, and timeouts **after the request may have reached Safaricom** — is flattened
into one message that (a) claims the network was the problem, (b) asserts "No payment was taken",
and (c) tells the user to retry. The UI copies it again ("No money was taken. Please try again.").

**Root cause:** the store never inspects the error. `getApiErrorMessage()` already exists and
extracts the backend's JSON detail (field errors, per-endpoint messages), but `initiate` throws it
away. There is no distinction between:

- request never sent / connection refused → *no payment was taken* is a safe claim;
- backend 4xx with a message → the message is the truth (e.g. a validation error), and it is
  definitely *not* "couldn't reach M-Pesa";
- backend 5xx / timeout after dispatch → the STK push **may have gone out**; "no payment was taken"
  is unknowable from the client and must not be asserted.

Duplicate-payment safety: the retry path itself is sound — for quote payments the store re-passes
`payment_id` so the backend reuses the same payment record, and after a hard error the user returns
to phone entry (no auto re-push). The dishonesty is in the copy, not the flow.

**Expected:** the interface states only what it knows: the backend's own message when it has one;
"we couldn't reach Printy, no request was sent" for network-level failures; "we lost the
connection while starting this — check your M-Pesa messages before retrying" when the result is
unknown.

**Fix (implemented)** in the store + checkout: three honest error classes instead of one lie, all
short. (Backend-side STK handling, callbacks and reconciliation live in `printy_api`; nothing here
could duplicate-charge the user.)

---

## D. "What needs your attention" is not the first thing, and completed jobs compete (P2, design)

**Where:** buyer dashboard, manager dashboard, jobs lists.

**Existing behaviour:**

1. Buyer dashboard order: header → "Needs your approval" (black, good) → "Your jobs in progress"
   (full cards) → "My managers" → four stat cards → "Quotes waiting for you" → trust panel →
   quotes → notifications → past jobs. Completed jobs sit inside "Your jobs in progress" and again
   in "Past jobs", in the same weight as active work.
2. Manager dashboard order: header → focus job workflow panel → floating next-step card →
   "Waiting to be quoted" → margin setup (a getting-started card pinned permanently at the top of
   the page even for established managers) → four stats → calculator section → "Needs you" →
   navigation tiles → messages → notifications. The actual "Needs you" dispatch queue is the
   *seventh* block on the page.
3. Jobs lists: `ManagerJobsView` renders the server's sections (good), but the buyer's
   `BuyerJobsListView` and the dashboards rely on `lateFirst` sorting that keeps delivered jobs
   interleaved by due date with active ones.

**Fix (implemented):** dashboards open with a single "Needs your attention" block (black next
action per affected job, in overdue → due order, then a plain "Nothing needs you" black line when
clear — never "Next up: No action needed"); delivered/folded jobs render collapsed beneath the
attention block, not beside it; margin setup stays but is no longer the first thing after the
queue. Ordering utility `attentionOrder()` shared and tested.

---

## E. Generic role labels where real names exist (P2, design)

**Where:** `app/shared/vocabulary.ts` helpers used across cards; specific occurrences:

1. `ManagerQuotesView.vue` `send()`: `"Quote sent to the existing client."` — the client's name is
   in `m.activeQuote.client_name || m.activeQuote.customer_name` at that exact moment. Same for the
   linked-client note "· existing client, already linked to this quote."
2. `JobCard.vue` owner line and waiting chip always use role phrases ("Waiting on your manager")
   even though `job.manager.name` / `job.client.name` / `job.shop.name` are on the card payload.
3. `BuyerView.vue` approvals: "Your print partner updated the price" — "print partner" is
   off-vocabulary (the product says *manager*; law 27 in `vocabulary.ts`).
4. `BuyerJobsListView.vue` / `ManagerJobsView.vue` rows fall back to the bare word "Client".
5. "Quote #12" everywhere in `QuoteResponsesPanel.vue` where a title/product name exists in
   `spec_summary`.

**Fix (implemented):** send note uses the client's name; the linked-client note drops the second
clause; `JobCard` uses the manager's name in the owner line when the viewer is the buyer and the
manager is the actor ("Waiting on Wanjiku Print Works"); "print partner" → "your manager";
name-first fallbacks in job rows. Privacy rule preserved: the printer is still never named to the
buyer.

---

## F. Quotes that already moved stay expanded (P2, workflow issue)

**Where:** `app/components/workbench/views/ManagerQuotesView.vue` (detail), `QuoteResponsesPanel.vue`
(buyer).

**Existing behaviour:**

1. After `send()` succeeds, the manager's detail view stays exactly as it was — the production
   options, margin panel, client section and **Prepare quote / Send to client buttons remain
   visible and active** (`canPrepare` never checks the quote status). A sent quote can be
   re-prepared and re-sent from a stale screen, and nothing on the screen says "waiting on {client}"
   as the current state.
2. Buyer side is already correct-by-default (cards start collapsed, `expanded = []`); accepted
   quotes stay expanded after payment completes, competing with pending work.

**Fix (implemented):** when the active quote is sent/accepted/etc., the prep controls collapse into
a short sent-state block ("Sent — waiting on {client}") with the workflow list carrying the
server's section; the buyer panel folds paid/terminal quotes below pending ones.

---

## G. Pages explaining themselves (P3, unnecessary information)

**Where:**

1. `ManagerJobsView.vue` header: "Jobs — Every paid job in one list. Open a job to see its full
   card, workflow, artwork, settlement and next action." (two sentences of documentation).
2. `BuyerJobsListView.vue`: "Every paid job in one list. Open a job to see its full detail, artwork
   and next action."
3. `ManagerQuotesListView.vue`: "Every quote request in one list. Open a quote to price it, review
   artwork, add production options or send it to the client."
4. `BuyerView.vue` hints: "Every price is locked after acceptance. Every date shift needs your
   approval." / "Every quote is within the fair-price range…" / "Prices & dates never change
   silently" / stat hints ("All under fair-price cap", "Acknowledged by you", "All price-locked").
5. `JobCard.vue` thread chip "{n} events, open" — the word "open" carries no information.
6. `ManagerView.vue` empty states explain the system ("New client requests land here the moment
   they reach you.") — acceptable, kept; trimmed only where doubled.

**Fix (implemented):** headers reduced to the minimum that still orients; repeated reassurance
stripped from dashboard sections; `JobCard` chip trimmed. Nothing that carries a decision was
removed.

---

## H. Additional findings

| # | Where | Issue | Severity |
|---|---|---|---|
| H1 | `ManagerJobsView.vue` `nextAction()` | Frontend invents workflow ("payment_confirmed ? 'Assign a printer' : 'Waiting for payment'") — the UI must render server decisions | P3 |
| H2 | `JobCard.vue` thread tab "Message" filter uses both `message`/`note`/`proof` types while the tab is labelled "Message" | minor confusion | P3 |
| H3 | `QuoteResponsesPanel.vue` accepted+paid quotes remain expanded after payment, competing with pending quotes | folded below pending | P2 |
| H4 | `FloatingNextStepCard` "Open the job card" link label is system-speak on buyer surface | "Open job" | P3 |
| H5 | Buyer "Needs your approval" section renders a "Discussion" button next to every row that links to `/app/messages` — context-free navigation noise | removed/kept on detail | P3 |
| H6 | `next-action.ts` `reassurance` shows "Every step is timestamped and visible to the job's parties" to managers on every card — repeated meta-copy | trimmed | P3 |
| H7 | `ManagerView.vue` `focusJob` falls back to `m.jobs[0]` (possibly completed) → black block shows nothing while actionable jobs exist | first actionable job | P2 |
| H8 | Dashboard polling in `BuyerJobsInProgress` re-fetches full card envelopes every 30s for every job — heavy, but out of wording scope; noted | — | note |
| H9 | BuyerJobsListView "Completed" filter exists but the default "All" list mixes delivered jobs with active ones | folded below active | P2 |

### Backend-dependent items (documented, cannot be fixed in this repo)

| # | Item | Evidence needed |
|---|---|---|
| B1 | `next_step.explanation` strings served per stage (the literal "has done the pricing" copy) — the frontend now overrides completed jobs locally, but live active-stage wording is served by Django | `printy_api` repo |
| B2 | M-Pesa STK push, callback, reconciliation, duplicate-payment guard | `printy_api` + Daraja logs; sandbox has no credentials (`NUXT_PROXY_TARGET` unset, no Django running) |
| B3 | `stage_note` / `status_label` served on tracked jobs | `printy_api` |

---

## Remediation plan (order applied)

1. **P1 stale messages** — `next-action.ts`, `JobCard.vue`, `buildWorkflowPanel` (A).
2. **P1 overview = no work** — JobCard `overview` mode, dashboards, fake quote buttons (B).
3. **P1 M-Pesa honesty** — `mpesa.ts` + `MpesaCheckout.vue` (C).
4. **P2 attention ordering + folding** — dashboards, jobs lists, buyer panel (D, H7, H9).
5. **P2 names** — send note, owner lines, approvals (E).
6. **P2 quote folding** — manager quote detail sent-state, buyer panel terminal quotes (F, H3).
7. **P3 wording** — headers, chips, hints (G, H1–H6).

Tests: existing suite must stay green; new unit tests cover the completed-job copy, overview-mode
JobCard, attention ordering, M-Pesa error classes, and the manager sent-state.

---

# Deliverable 4 — Verification report

Verification performed on branch `arena/566008f7-printy-ui`:

- `yarn test` (Vitest, 119 files): **1061 passed, 0 failed** (baseline was 1048; +13 tests cover the fixes).
- `nuxt typecheck`: **clean**.
- Dev server smoke test (`yarn dev`): `/`, `/track`, `/sign-in`, `/how-it-works` render **200**; `/app/**` correctly redirects unauthenticated visitors to sign-in.

| Issue | Fix implemented | Files changed | Tests |
|---|---|---|---|
| A — completed job shows stage copy ("Next up: No action needed This job is complete"; stale escrow copy after delivery) | Completed projection overrides backend `explanation`/`next_action`/`waiting_label`; `buildWorkflowPanel` drops the stale next action; JobCard owner line becomes "Complete — Delivered and closed."; waiting chip suppressed on completed cards | `app/utils/design/next-action.ts`, `app/components/design/job/JobCard.vue` | `next-action-completed.test.ts` (4 new), `job-card.test.ts` (updated + 2 new cases) |
| B — dashboards are work surfaces; fake Accept/Counter/Decline buttons | JobCard `overview` mode (black next-action block **links** to detail; no perform button, shop select, note form, thread, secondary actions); FloatingNextStepCard `link-only` on manager/printer dashboards; buyer "Quotes waiting for you" rows are links to the request page; decoy buttons removed | `JobCard.vue`, `FloatingNextStepCard.vue`, `BuyerJobsInProgress.vue`, `BuyerView.vue`, `ManagerView.vue`, `PrinterView.vue` | `buyer-tracker.test.ts` (rewritten to overview contract + folding), `manager-dashboard-b11.test.ts` (new link-only + focus test), `design-buyer.test.ts` (updated contract) |
| C — M-Pesa error states a certainty it cannot have | Three honest classes: backend's own 4xx message verbatim; 5xx → "did not finish starting, check your M-Pesa messages before retrying" (no claim about money); no response → "couldn't reach M-Pesa. Nothing was sent to your phone and no money moved." | `app/stores/mpesa.ts`, `app/components/workbench/MpesaCheckout.vue` | `mpesa-store.test.ts` (rewritten + 2 new classes) |
| D — attention ordering; completed jobs compete | Buyer jobs list: active first, delivered after. Dashboard strip: delivered jobs fold into a collapsed "N jobs completed" block. Manager dashboard: "Needs you" dispatch queue moved above the margin card (01 → 02 → 03). Focus job never a completed job | `BuyerJobsListView.vue`, `BuyerJobsInProgress.vue`, `ManagerView.vue`, `PrinterView.vue` | `buyer-jobs-list.test.ts` (new ordering test), `buyer-tracker.test.ts`, `manager-dashboard-b11.test.ts` |
| E — generic labels where names exist | "Quote sent to the existing client." → "Quote sent to {name}."; linked-client note names the client; JobCard owner line "Waiting on {manager name}" for buyer view; "print partner" → "your manager"; quote rows show the holder's name at a glance; "Held by X" → "With X" | `ManagerQuotesView.vue`, `JobCard.vue`, `BuyerView.vue`, `QuoteResponsesPanel.vue` | `manager-send-client.test.ts` (updated), `job-card.test.ts` |
| F — sent quotes stay expanded; stale prep controls | Sent/accepted/paid/closed quotes fold: prep options, margin panel, client section and Prepare/Send buttons hidden; one line "Sent to {name}. Waiting on them to accept." Paid buyer quote collapses after payment | `ManagerQuotesView.vue`, `QuoteResponsesPanel.vue` | `manager-send-client.test.ts` (2 new tests) |
| G — pages explaining themselves | Jobs/Quotes list headers reduced to the title; dashboard hint/stat noise removed; thread chip "{n} events"; "Open the job card" → "Open job"; repeated reassurance dropped | `ManagerJobsView.vue`, `BuyerJobsListView.vue`, `ManagerQuotesListView.vue`, `ManagerQuotesView.vue`, `BuyerView.vue`, `JobCard.vue`, `FloatingNextStepCard.vue` | full suite green |
| H1 — invented workflow text in manager jobs rows | Row renders only the server's `timing.next_action` | `ManagerJobsView.vue` | full suite green |
| H3/H6/H7 | see A/B/D rows | — | — |

## M-Pesa root cause and evidence

**Root cause (frontend):** `useMpesaStore.initiate()` wrapped the entire STK-push request in a bare
`catch {}` that discarded the error and emitted a single canned message — *"We couldn't reach M-Pesa.
No payment was taken. Please try again."* — for **every** failure. Evidence in the pre-fix source
(`app/stores/mpesa.ts`, line 158-161 of the base commit):

```ts
} catch {
  this.phase = 'error'
  this.errorMessage = "We couldn't reach M-Pesa. No payment was taken. Please try again."
}
```

Consequences: a 400 validation error (e.g. invalid phone), a 401 session error, or a 502 were all
reported as a network failure with a definitive "no payment was taken". Worse, for a 5xx or a
timeout after the request reached Printy, the client cannot know whether Safaricom accepted the
push — the definitive claim was unverifiable. The retry flow itself was already duplicate-safe
(`payment_id` is re-passed for quote payments, so the backend reuses the same payment record; see
`mpesa-store.test.ts`, "a quote retry sends payment_id so the backend reuses the failed payment").

Fix: error classified by HTTP status and backend detail (three classes, tested). No duplicate
payment can be triggered by the retry path: the user returns to phone entry, and canonical payments
reuse the server's pending payment record.

**Backend evidence not available in this sandbox:** the Daraja credentials, callback logs and the
Django `printy_api` repository are not in this checkout, so the server-side STK push, callback
processing and reconciliation could not be executed or inspected here. The frontend now reports
only what the client can verify; any residual server-side mislabelling must be checked against
`printy_api` + Daraja logs (blocker: external credentials/production logs).

---

# Deliverable 5 — Final simplicity assessment

**Can a first-time user understand what needs their attention?**
Yes. Every dashboard and list now leads with actionable work: the buyer's desk opens with "Needs
your approval" and live jobs in the overview contract (black next action → one tap to the detail
page); the manager's desk opens with the next-step block and the dispatch queue as section 02; the
buyer jobs list puts active work first and folds delivery history. A clear "nothing needs you"
state exists where there is genuinely nothing.

**Can they identify who needs to act?**
Yes — and now with names where the data exists: the manager's name on the buyer's job card and
quote rows, the client's name in the send confirmation and linked-client note, the holder on quote
rows. The printer remains unnamed to the buyer, per the product's privacy rule (law 31).

**Can they complete their work without navigating unnecessary screens?**
Work happens in one place per object: job actions, notes and thread on the job card; quote
accept/decline/pay on the request surfaces; dispatch on the manager job detail. The overview shows
the same next action but performs nothing — the block is a link, not a trap.

**Are completed jobs separated from active work?**
Yes: folded below active jobs on the dashboard strip and the jobs list, muted by the server's
sections elsewhere, and labelled "Complete — Delivered and closed." instead of an instruction.

**Does every message reflect the actual job state?**
Within this repository, yes: completed jobs can no longer render quote/production copy regardless
of what the backend sends, sent quotes fold, and payment errors state only what is knowable.
Server-served copy for *active* stages is still the backend's (documented blocker B1).

**Is there anything left that can be removed without losing clarity?**
Remaining candidates, deliberately left: the manager dashboard's margin card (getting-started
revenue info the product pins deliberately, now below the attention queue) and the buyer's four
stat cards (compact, one line each). The next honest simplification lives on the backend: the
per-stage `explanation` strings themselves.

**Honest verdict:** the interface is now simpler in the ways the brief demanded — fewer words, one
next action, one place to work, no stale instructions, truthful payment errors. The biggest
remaining risk is not in this repo: server-served stage copy and the M-Pesa integration need the
`printy_api` repo and Daraja logs to audit end-to-end. If the live API still serves wordy stage
copy, the frontend's completed-state override covers the worst failure mode, but the active-stage
strings should be shortened there too.
