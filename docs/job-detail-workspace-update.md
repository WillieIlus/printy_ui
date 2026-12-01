# Job detail workspace — Vue source update

## Where the actual changes live

The real Printy application is at `/home/user/printy-ui`, based on repository commit `15f289bad44ac76e0aa28d5a9cd4ebd815f077f4`. These are changes to its existing Vue components and detail routes, not additional `/timeline-*-prototype` pages. The older standalone prototypes remain separate in `/home/user`.

Nothing has been committed, pushed, or deployed to the remote repository.

## One job, one workspace

Existing job cards and tickets already link to the authenticated job-detail routes:

- Buyer: `/app/buyer/jobs/:id` and `/app/buyer/job-card/:id` now share the full inline buyer workflow.
- Manager: `/app/manager/jobs/:id` and `/app/manager/job-card/:id` use the updated shared job-card workspace.
- Printer: `/app/printer/jobs/:id` and `/app/printer/job-card/:id` use that same workspace with blue actions.

Users stay on that detail page while the server changes its active stage. There are no developer controls, stage jump buttons, mock prices, or prototype role selectors in these application pages. Opening an attached document in another tab does not leave the workflow.

### Workflow and actions

- A vertical timeline replaces the detail-page rail; the current stage is a floating dark card.
- Buyer actions are orange, manager actions green, printer actions blue.
- Stage order, current stage, ownership, completion, and permitted primary actions come from existing server projections. The frontend does not invent a seventh stage if an older endpoint returns fewer stages.
- Existing perform-next-action requests remain in place, including assignment, printing, production advancement, QC, dispatch, and delivery. The returned card updates the same page. Rejected requests do not advance the UI.
- Printer QC requires local inspection ticks before the existing `pass_qc` action. Ticks are **not persisted independently** and reset on reload; the backend records the QC transition.
- Buyer artwork upload, held-artwork claim, sign-off, delivery confirmation, and job messages remain on the job page. Additional clock/history details are collapsible.
- Manager resources provide file review/revisions, artwork upload, held-artwork claim decisions, and requests for buyer sign-off.
- Printer resources provide production proof uploads and issue reporting against the actual assignment id.
- Job files and available production/specification/delivery fields are read from existing endpoints. Only whitelisted fields are displayed; missing values are not replaced by samples. Buyer resources never request manager or production-detail endpoints.
- Server-priced managed-job M-Pesa checkout is reused for recognized buyer payment actions, with explicit status checks. Payment is never marked paid locally.
- Existing notes/history stay inline. The manager adjustment panel remains on the same job page.

### Boundaries

This change does not add backend contracts. Quote creation/preparation/acceptance is still a quote workflow, not reimplemented as a job action. Unknown secondary actions report that they are not available inline; they do not silently mutate data. Courier/tracking details display when present in the existing canonical delivery payload; no unverified courier-edit API was invented.

Authenticated sessions, role-scoped API data, and the existing backend are required. The live preview now serves the actual Printy application, so signing in is expected rather than bypassed by mock data.

## Changed source

- `app/components/design/job/JobDetailTimeline.vue` — new shared timeline presentation, timestamps, role accent, reduced motion, semantic ordered list.
- `app/components/design/job/JobCard.vue` — detail workspace mode, existing server actions embedded in the active stage, local QC gate, inline resources slot, buyer render-time privacy checks.
- `app/components/workbench/JobCardPage.vue` — enables workspace mode, embeds resources, rejects stale job-load responses.
- `app/components/workbench/JobWorkspaceResources.vue` — inline files, production fields, real file/assignment/artwork/payment requests.
- `app/components/workbench/tracker/BuyerJobTimeline.vue` — uses the same vertical anatomy with existing buyer artwork and delivery handlers; lazy inline messages and collapsible history.
- `app/pages/app/buyer/job-card/[id].vue` — opens the full buyer workflow rather than linking to a second detail page.
- `app/shared/job-card.ts` — optional recorded timestamps on projected workflow stages.
- `tests/unit/job-detail-workspace.test.ts` — server-response progression, action rejection, one active slot, blue accent, timestamps, buyer endpoint privacy, and local QC gate.

## Verification

Focused suite: 31 tests across the shared job card, job-card page, buyer timeline, and new workspace tests.

```bash
# Node 22.22+ recommended by the repository's dependency versions
npm install --legacy-peer-deps
npx nuxt prepare
npx vitest run tests/unit/job-card.test.ts tests/unit/job-card-page.test.ts tests/unit/buyer-job-timeline.test.ts tests/unit/job-detail-workspace.test.ts --maxWorkers=1
```

Client, SSR, and Nitro build completed in this 2 GB sandbox using runtime-only build overrides to disable source maps and the unrelated public-page prerender step. No build configuration changes were committed. The ordinary build with public-page prerendering exceeded the sandbox memory limit. Full-repository type checking was attempted but did not complete within the resource/time budget; it is not claimed as passing.

Live authenticated end-to-end operations have **not** been verified against the production backend. Tests use mocked API responses and assert the existing request paths and state transitions; do not treat that as proof of a completed real payment, upload, or delivery.

## Applying elsewhere

`/home/user/printy-job-detail-update.patch` includes all changed/new source, tests, and this guide. From a clean checkout of the same base:

```bash
git apply --check /path/to/printy-job-detail-update.patch
git apply /path/to/printy-job-detail-update.patch
```

`/home/user/printy-job-detail-update.zip` contains the same files at their repository-relative paths plus the patch. Review before applying if your branch has diverged.
