/**
 * Batch 4 item 1 (QA BUG-018): one status vocabulary, one "who has the ball"
 * and one job reference for every desk.
 *
 * Before this file each desk built its own words from whatever its payload
 * happened to carry: at the same moment the printer read "Accepted"
 * (assignment status), the manager "Assigned" (managed-job status) and the
 * buyer "Production" (timing stage label); the printer and /track printed the
 * MJ- managed reference while the manager and buyer printed the QR- code; and
 * the buyer was told "Waiting on your manager" while the printer had the job.
 *
 * Every list row, job card and track view now goes through `jobStatusView()`.
 * It accepts any of the job shapes the API returns (buyer and manager list
 * rows, printer assignment rows, the role-aware card, the track payloads) and
 * returns the same label, owner and code for the same job, whoever looks.
 *
 * Sources of truth (backend, read-only here):
 * - Stage + sub-state: the seven-stage `workflow` projection
 *   (jobs/workflow_projection.py, law 23-24). Rows that carry `workflow.current`
 *   use it as-is. Printer assignment rows do not carry it, so the same rules
 *   (`_current_stage_key` / `_substate_label`) are applied to the managed-job
 *   status and the printer's own stage, which is exactly what the server uses.
 * - Owner: jobs/action_resolver.py `_status_owner`. The server hides the
 *   printer from the buyer by reporting "manager" (`_role_for_owner`), so the
 *   true holder is re-derived from the status and the production sub-state.
 *   The buyer sees "the printer" as a role only, never the shop's identity.
 * - Code: law 10.1 (jobs/job_codes.py) — the QR- quote reference *is* the job
 *   code; the MJ- managed reference is only a fallback for jobs without one.
 */

export type JobParty = 'buyer' | 'manager' | 'printer' | 'none'
export type JobViewer = 'buyer' | 'manager' | 'printer' | 'public'

/** The seven canonical stages, in order (workflow_projection.STAGES). */
export const JOB_STAGES = [
  { key: 'quote', label: 'Quote' },
  { key: 'artwork', label: 'Artwork' },
  { key: 'payment', label: 'Payment' },
  { key: 'production', label: 'Production' },
  { key: 'finishing', label: 'Finishing' },
  { key: 'qc', label: 'Quality check' },
  { key: 'delivery', label: 'Delivery' },
] as const

export type JobStageKey = (typeof JOB_STAGES)[number]['key']

/** The delivered (dispatched, not yet confirmed) sub-state on every desk. */
export const DISPATCHED_DETAIL = 'Dispatched · waiting for the buyer\'s handover code'

export interface JobStatusView {
  /** Canonical stage key (one of JOB_STAGES). */
  stageKey: JobStageKey
  /** 1-based position in JOB_STAGES. */
  stageIndex: number
  stageCount: number
  stageLabel: string
  /** The sub-state inside the stage, e.g. "Artwork check". May be empty. */
  detail: string
  /** The one status line every desk shows: "Production · Artwork check", "Completed". */
  label: string
  owner: JobParty
  /** Viewer-relative: "Waiting on you", "Waiting on the printer", … */
  ownerLabel: string
  /** Short name for an owner chip: "You", "Printer", "Nobody · done". */
  ownerName: string
  isMine: boolean
  completed: boolean
  cancelled: boolean
  disputed: boolean
  /** The single job reference (law 10.1). */
  code: string
}

type Dict = Record<string, unknown>

function obj(value: unknown): Dict | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Dict : null
}

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

const STAGE_KEYS = new Set<string>(JOB_STAGES.map(stage => stage.key))
const PARTIES = new Set<string>(['buyer', 'manager', 'printer'])

/* ── the job code ──────────────────────────────────────────────────────── */

/**
 * The one reference for a job, whichever payload it came from (law 10.1).
 * Prefers a QR- code; never returns a Q- shop quote or PA- assignment
 * reference while a job code is available.
 */
export function jobCode(payload: unknown): string {
  const source = obj(payload)
  if (!source) return ''
  const job = obj(source.job)
  const candidates = [
    source.code, source.from_quote_ref, source.quote_request_reference, source.job_code,
    job?.from_quote_ref, job?.code, job?.job_code,
    source.job_reference, source.managed_reference, source.reference, source.tracking_reference,
    job?.job_reference, job?.reference,
  ].map(str).filter(Boolean)
  return candidates.find(code => /^QR-/i.test(code)) || candidates.find(code => !/^(Q|PA)-/i.test(code)) || ''
}

/** "QR-2026…" codes look like this; MJ- is accepted too (both resolve, law 10.1). */
export const JOB_CODE_PATTERN = /^(QR|MJ)-?\d{4,}(-\d+)?$/i

export function normalizeJobCode(value: string): string {
  return String(value || '').trim().toUpperCase().replace(/\s+/g, '')
}

export function looksLikeJobCode(value: string): boolean {
  return JOB_CODE_PATTERN.test(normalizeJobCode(value))
}

export function trackHref(code: string): string {
  return code ? `/track?code=${encodeURIComponent(code)}` : '/track'
}

/* ── stage + sub-state ─────────────────────────────────────────────────── */

function finishingLabel(printerStage: string): string {
  const cleaned = printerStage.replace(/^finishing:/, '').replace(/[-_]/g, ' ').trim()
  return cleaned ? cleaned.replace(/\b\w/g, char => char.toUpperCase()).replace(/\B\w+/g, word => word.toLowerCase()) : 'Finishing'
}

/** workflow_projection._current_stage_key for rows without `workflow`. */
function stageFromStatus(status: string, printerStage: string): JobStageKey {
  if (status === 'draft' || status === 'quoted') return 'quote'
  if (status === 'awaiting_payment') return 'payment'
  if (status === 'payment_confirmed' || status === 'assigned' || status === 'in_production') return 'production'
  if (status === 'finishing') {
    if (printerStage === 'quality_check') return 'qc'
    if (printerStage === 'ready_for_dispatch') return 'delivery'
    return 'finishing'
  }
  if (status === 'ready' || status === 'delivered' || status === 'completed') return 'delivery'
  return 'production'
}

/** workflow_projection._substate_label for rows without `workflow`. */
function detailFromStatus(stage: JobStageKey, status: string, printerStage: string, hasAssignment: boolean, assignmentStatus = ''): string {
  if (status === 'cancelled') return 'Cancelled'
  if (status === 'disputed') return 'Disputed'
  if (stage === 'production') {
    if ((status === 'payment_confirmed' || status === 'assigned') && !hasAssignment) return 'Ready to dispatch'
    if (printerStage === 'accept') return assignmentStatus === 'pending' ? 'Waiting for printer to accept' : 'Printer accepted'
    if (printerStage === 'artwork_check') return 'Artwork check'
    if (printerStage === 'printing') return 'Printing'
    if (printerStage.startsWith('finishing:')) return finishingLabel(printerStage)
    return 'In production'
  }
  if (stage === 'finishing') return printerStage.startsWith('finishing:') ? finishingLabel(printerStage) : 'Finishing'
  if (stage === 'qc') return 'Quality check'
  if (stage === 'delivery') {
    if (status === 'completed') return 'Completed'
    if (status === 'delivered') return 'Delivered'
    return 'Ready for dispatch'
  }
  if (stage === 'payment') return 'Awaiting payment'
  if (stage === 'quote') return status === 'quoted' ? 'Quote sent' : 'Draft'
  return ''
}

/** The legacy law 7.6 track keys mapped onto the seven canonical stages. */
const TRACK_STAGE: Record<string, JobStageKey> = {
  quote_accepted: 'payment',
  artwork_approval: 'artwork',
  production: 'production',
  qc: 'qc',
  delivery: 'delivery',
}

interface Facts {
  status: string
  printerStage: string
  stageKey: JobStageKey | ''
  detail: string
  apiOwner: string
  assignmentStatus: string
  hasAssignment: boolean
}

/** Read the facts this file needs from any job-shaped payload. */
export function readJobFacts(payload: unknown): Facts {
  const source = obj(payload) ?? {}
  const workflow = obj(source.workflow)
  const current = obj(workflow?.current)
  const nextStep = obj(source.next_step)
  const timing = obj(source.timing)
  const printerWorkflow = obj(source.printer_workflow)
  const isAssignmentRow = 'managed_job_status' in source
  const status = (str(source.managed_job_status) || str(source.raw_status) || str(source.internal_status)
    || (isAssignmentRow ? '' : str(source.status))).toLowerCase()
  const printerStage = str(printerWorkflow?.current_stage).toLowerCase()
  const currentKey = str(current?.key)
  let stageKey: Facts['stageKey'] = STAGE_KEYS.has(currentKey) ? currentKey as JobStageKey : ''
  let detail = str(current?.substate)
  if (!stageKey && !status) {
    const legacyKey = str(source.current_stage) || str(timing?.current_stage)
    if (TRACK_STAGE[legacyKey]) stageKey = TRACK_STAGE[legacyKey]
  }
  if (stageKey === '' && workflow?.completed === true) {
    stageKey = 'delivery'
    detail = detail || 'Completed'
  }
  const ownerOf = (value: unknown) => {
    const role = str(obj(value)?.role) || str(value)
    return PARTIES.has(role) ? role : role === 'none' ? 'none' : ''
  }
  const apiOwner = ownerOf(workflow?.owner) || ownerOf(nextStep?.owner_role) || ownerOf(source.owner)
    || ownerOf(source.who_has_the_ball) || ownerOf(timing?.stage_owner) || ''
  const assignmentStatus = (isAssignmentRow ? str(source.status) : str(source.assignment_status)).toLowerCase()
  // Law 7.6 track payloads: artwork_approval completes at dispatch, so a
  // current stage past it means a printer holds the job.
  const trackKey = str(source.current_stage) || str(timing?.current_stage) || str(obj(source.timeline)?.current_stage)
  const hasAssignment = isAssignmentRow
    || Boolean(source.assigned_shop_id || source.assigned_shop_name || source.dispatched_at || obj(source.shop))
    || (detail !== '' && detail !== 'Ready to dispatch' && stageKey === 'production')
    || (!current && ['production', 'qc', 'delivery'].includes(trackKey))
  return { status, printerStage, stageKey, detail, apiOwner, assignmentStatus, hasAssignment }
}

/* ── who has the ball ──────────────────────────────────────────────────── */

const PRINTER_SUBSTATES = new Set(['Printer accepted', 'Artwork check', 'Printing', 'In production'])

/**
 * jobs/action_resolver.py `_status_owner`, without the buyer mask.
 * Only "buyer" from the API is trusted as-is (the buyer is never masked).
 */
export function trueOwner(facts: Facts): JobParty {
  const { status, apiOwner, stageKey, detail, assignmentStatus } = facts
  if (status === 'completed' || status === 'cancelled' || status === 'disputed') return 'none'
  if (!status && stageKey === 'delivery' && detail === 'Completed') return 'none'
  if (apiOwner === 'buyer') return 'buyer'
  if (status === 'delivered') return 'buyer'
  if (status === 'in_production' || status === 'finishing') return 'printer'
  if (status === 'assigned') {
    if (['reassignment_required', 'rejected', 'cancelled'].includes(assignmentStatus)) return 'manager'
    if (detail === 'Ready to dispatch') return 'manager'
    if (facts.hasAssignment || PRINTER_SUBSTATES.has(detail)) return 'printer'
    return 'manager'
  }
  if (!status && stageKey && ['production', 'finishing', 'qc'].includes(stageKey) && PRINTER_SUBSTATES.has(detail)) return 'printer'
  if (status === 'payment_confirmed' || status === 'ready') return apiOwner === 'printer' ? 'printer' : 'manager'
  if (status === 'draft' || status === 'quoted' || status === 'awaiting_payment') return 'buyer'
  return PARTIES.has(apiOwner) ? apiOwner as JobParty : 'none'
}

export function ownerLabel(owner: JobParty, viewer: JobViewer, completed = false): string {
  if (owner === 'none') return completed ? 'Nobody · job complete' : 'Waiting on Printy'
  if (owner === viewer) return 'Waiting on you'
  if (owner === 'buyer') return 'Waiting on the buyer'
  if (owner === 'manager') return viewer === 'buyer' ? 'Waiting on your manager' : 'Waiting on the manager'
  return 'Waiting on the printer'
}

function ownerName(owner: JobParty, viewer: JobViewer, completed: boolean): string {
  if (owner === 'none') return completed ? 'Nobody · done' : 'Printy'
  if (owner === viewer) return 'You'
  return owner.charAt(0).toUpperCase() + owner.slice(1)
}

/* ── the one view ──────────────────────────────────────────────────────── */

/**
 * The status, owner and code for one job as seen by `viewer`.
 * Pass several payloads for the same job (e.g. the list row and the card);
 * they are merged in order, later ones filling gaps only.
 */
export function jobStatusView(viewer: JobViewer, ...payloads: unknown[]): JobStatusView {
  const merged: Dict = {}
  for (const payload of payloads) {
    const source = obj(payload)
    if (!source) continue
    for (const [key, value] of Object.entries(source)) {
      if (merged[key] === undefined || merged[key] === null || merged[key] === '') merged[key] = value
    }
  }
  const facts = readJobFacts(merged)
  const stageKey: JobStageKey = facts.stageKey || stageFromStatus(facts.status, facts.printerStage)
  let detail = facts.detail
  if (!facts.stageKey) detail = facts.status ? detailFromStatus(stageKey, facts.status, facts.printerStage, facts.hasAssignment, facts.assignmentStatus) : ''
  // "Delivered" read as finished (QA BUG-006); the job still waits for the
  // buyer's handover code, so every desk says so in the same words.
  if (facts.status === 'delivered' || (!facts.status && detail === 'Delivered')) detail = DISPATCHED_DETAIL
  const completed = facts.status === 'completed' || (!facts.status && stageKey === 'delivery' && detail === 'Completed')
  const cancelled = facts.status === 'cancelled' || detail === 'Cancelled'
  const disputed = facts.status === 'disputed' || detail === 'Disputed'
  const index = JOB_STAGES.findIndex(stage => stage.key === stageKey)
  const stageLabel = JOB_STAGES[index]?.label ?? 'Production'
  const label = completed ? 'Completed'
    : cancelled ? 'Cancelled'
      : disputed ? 'Disputed · under review'
        : detail && detail !== stageLabel && detail !== 'In production' ? `${stageLabel} · ${detail}` : stageLabel
  const owner = trueOwner(facts)
  return {
    stageKey,
    stageIndex: index + 1,
    stageCount: JOB_STAGES.length,
    stageLabel,
    detail: completed ? 'Completed' : detail,
    label,
    owner,
    ownerLabel: ownerLabel(owner, viewer, completed),
    ownerName: ownerName(owner, viewer, completed),
    isMine: owner !== 'none' && owner === viewer,
    completed,
    cancelled,
    disputed,
    code: jobCode(merged),
  }
}
