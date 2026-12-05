/**
 * ONE read model for every job surface.
 *
 * The backend already decides the stage, owner, next action and code. This
 * module is the only frontend place that turns those fields into the labels a
 * desk renders. Buyer, manager, printer and the track page must call it instead
 * of reading `job.status`, `assignment.production_stage_label`,
 * `job.timing.stage_label` or a reference field directly.
 *
 * Law 25: users only see the five canonical stages.
 * Law 26: the frontend never recomputes the next action or its owner.
 * Law 36: the card remains an envelope.
 */
import type { JobCardJob, JobWorkflow, JobWorkflowStage } from './job-card'
import { API } from './api-paths'
import {
  STAGE_KEYS,
  STAGE_LABELS,
  normalizeRole,
  normalizeStageKey,
  roleLabel,
  viewerOwnerLabel,
  waitingOnLabel,
  type CanonicalStageKey,
  type ViewerRole,
} from './vocabulary'

type AnyRecord = Record<string, any>

export type JobStageState = 'done' | 'current' | 'upcoming'

export interface JobViewStage {
  key: CanonicalStageKey
  label: string
  state: JobStageState
  is_current: boolean
  is_done: boolean
  is_action_needed: boolean
  started_at?: string | null
  completed_at?: string | null
}

export interface JobView {
  /** The one code every surface shows. */
  code: string
  title: string
  /** Canonical stage key, never an internal status. */
  stageKey: CanonicalStageKey
  /** Canonical stage label, never "Assigned", "Accepted" or "Finishing". */
  stageLabel: string
  /** Stage label, or the terminal state when the job is closed. */
  statusLabel: string
  ownerRole: string
  ownerLabel: string
  /** Short owner for chips/avatars: You, Printer, Your manager, Printy. */
  ownerDisplay: string
  waitingLabel: string
  nextActionCode: string
  nextActionLabel: string
  completed: boolean
  delivered: boolean
  cancelled: boolean
  disputed: boolean
  late: boolean
  isActionNeeded: boolean
  stages: JobViewStage[]
  currentStageKey: CanonicalStageKey | null
  dueAt: string | null
  rawStatus: string
}

export interface JobViewInput {
  card?: Partial<JobCardJob> | null
  job?: AnyRecord | null
  assignment?: AnyRecord | null
  viewer: ViewerRole
}

export interface ManagerEarnings {
  clientTotal: string | null
  productionCost: string | null
  grossMargin: string | null
  managerPayout: string | null
  printyFee: string | null
  printerPayout: string | null
}

const CLOSED_PRODUCTION_SUBSTATES = new Set([
  'ready to dispatch',
  'awaiting artwork',
  'artwork approval',
  'artwork changes requested',
])

const STAGE_STATE_RANK: Record<JobStageState, number> = {
  upcoming: 0,
  done: 1,
  current: 2,
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function lower(value: unknown): string {
  return text(value).toLowerCase()
}

function firstText(...values: unknown[]): string {
  for (const value of values) {
    const found = text(value)
    if (found) return found
  }
  return ''
}

function firstMoney(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim()
    if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  }
  return null
}

/**
 * Map every stored key (including the backend's seven-stage workflow) onto the
 * five canonical stages. `payment` is part of quote acceptance, `finishing` is
 * part of production.
 */
export function canonicalStageKey(value: unknown): CanonicalStageKey | null {
  const raw = lower(value)
  if (!raw) return null
  if (raw === 'payment' || raw === 'payment_confirmed' || raw === 'paid') return 'quote_accepted'
  if (raw === 'finishing') return 'production'
  return normalizeStageKey(raw)
}

function stageFromStatus(status: unknown): CanonicalStageKey {
  const value = lower(status)
  if (value === 'completed' || value === 'delivered' || value === 'dispatched' || value === 'ready') return 'delivery'
  if (value === 'qc' || value === 'quality_check' || value === 'disputed') return 'qc'
  if (['in_production', 'printing', 'finishing', 'accepted', 'assigned'].includes(value)) return 'production'
  return 'quote_accepted'
}

function workflowOf(input: JobViewInput): Partial<JobWorkflow> | null {
  return (input.card?.workflow ?? null) as Partial<JobWorkflow> | null
}

function currentWorkflowStage(workflow: Partial<JobWorkflow> | null): Partial<JobWorkflowStage> | null {
  if (!workflow) return null
  if (workflow.current?.key) {
    return {
      key: workflow.current.key,
      label: workflow.current.label,
      state: workflow.current.state === 'done' ? 'done' : 'current',
      is_current: workflow.current.state !== 'done',
      is_done: workflow.current.state === 'done',
    }
  }
  return (workflow.stages ?? []).find(stage => stage.is_current || stage.state === 'current') ?? null
}

function readStage(input: JobViewInput): CanonicalStageKey {
  const card = input.card
  const workflow = workflowOf(input)
  const current = currentWorkflowStage(workflow)
  const raw = firstText(
    card?.stage?.key,
    current?.key,
    (workflow?.stages ?? []).find(stage => stage.is_current)?.key,
    input.job?.timing?.current_stage,
    input.job?.timing?.stage_key,
    input.job?.next_step?.canonical_stage,
    input.assignment?.printer_workflow?.current_stage,
    input.assignment?.production_stage,
    input.assignment?.managed_job_status,
    input.job?.status,
    input.assignment?.status,
  )
  return canonicalStageKey(raw) ?? stageFromStatus(input.job?.status ?? input.assignment?.status ?? input.assignment?.managed_job_status)
}

function isCompleted(input: JobViewInput): boolean {
  const status = lower(input.job?.status ?? input.assignment?.status ?? input.assignment?.managed_job_status)
  return Boolean(workflowOf(input)?.completed) || status === 'completed'
}

function isDelivered(input: JobViewInput): boolean {
  const status = lower(input.job?.status ?? input.assignment?.status ?? input.assignment?.managed_job_status)
  return status === 'delivered' || status === 'dispatched'
}

function isCancelled(input: JobViewInput): boolean {
  const status = lower(input.job?.status ?? input.assignment?.status ?? input.assignment?.managed_job_status)
  return Boolean(workflowOf(input)?.cancelled) || status === 'cancelled'
}

function isDisputed(input: JobViewInput): boolean {
  const status = lower(input.job?.status ?? input.assignment?.status ?? input.assignment?.managed_job_status)
  return Boolean(workflowOf(input)?.disputed) || status === 'disputed'
}

function isLate(input: JobViewInput): boolean {
  return Boolean(
    workflowOf(input)?.is_late
    || input.job?.timing?.is_late
    || input.job?.is_late
    || input.assignment?.timing?.is_late,
  )
}

function actionOf(input: JobViewInput) {
  const workflow = workflowOf(input)
  const code = firstText(
    workflow?.next_action?.code,
    input.card?.next_action?.code,
    input.job?.next_step?.next_action?.key,
    input.job?.next_step?.next_action_key,
  )
  const label = firstText(
    workflow?.next_action?.label,
    input.card?.next_action?.label,
    input.job?.next_step?.headline,
    input.assignment?.printer_action?.label,
  )
  const needed = Boolean(workflow?.is_action_needed || input.job?.next_step?.is_mine)
  return { code, label, needed }
}

function stageState(value: unknown): JobStageState | null {
  const raw = lower(value)
  if (['done', 'complete', 'completed', 'finished'].includes(raw)) return 'done'
  if (['current', 'active', 'in_progress', 'in progress', 'overdue'].includes(raw)) return 'current'
  if (['upcoming', 'pending', 'todo', 'waiting'].includes(raw)) return 'upcoming'
  return null
}

function buildStages(
  input: JobViewInput,
  currentKey: CanonicalStageKey,
  completed: boolean,
): JobViewStage[] {
  const workflow = workflowOf(input)
  const rawStages: Partial<JobWorkflowStage>[] = [
    ...(workflow?.stages ?? []),
  ]
  if (!rawStages.length && Array.isArray(input.job?.timing?.stages)) {
    rawStages.push(...(input.job?.timing?.stages as Partial<JobWorkflowStage>[]))
  }
  if (!rawStages.length && Array.isArray(input.assignment?.timeline?.stages)) {
    rawStages.push(...(input.assignment?.timeline?.stages as Partial<JobWorkflowStage>[]))
  }

  if (rawStages.length) {
    const buckets = new Map<CanonicalStageKey, JobViewStage>()
    for (const raw of rawStages) {
      const key = canonicalStageKey(raw.key)
      if (!key) continue
      const state = completed
        ? 'done'
        : stageState(raw.state) ?? (raw.is_current ? 'current' : raw.is_done ? 'done' : 'upcoming')
      const existing = buckets.get(key)
      if (!existing) {
        buckets.set(key, {
          key,
          label: STAGE_LABELS[key],
          state,
          is_current: state === 'current',
          is_done: state === 'done',
          is_action_needed: Boolean((raw as JobWorkflowStage).is_action_needed),
          started_at: raw.started_at ?? null,
          completed_at: raw.completed_at ?? null,
        })
        continue
      }
      if (STAGE_STATE_RANK[state] > STAGE_STATE_RANK[existing.state]) {
        existing.state = state
        existing.is_current = state === 'current'
        existing.is_done = state === 'done'
      }
      existing.is_action_needed = existing.is_action_needed || Boolean((raw as JobWorkflowStage).is_action_needed)
      existing.started_at = existing.started_at ?? raw.started_at ?? null
      existing.completed_at = existing.completed_at ?? raw.completed_at ?? null
    }

    return STAGE_KEYS.map((key) => {
      const found = buckets.get(key)
      if (found) return found
      return {
        key,
        label: STAGE_LABELS[key],
        state: completed ? 'done' : 'upcoming',
        is_current: false,
        is_done: completed,
        is_action_needed: false,
        started_at: null,
        completed_at: null,
      }
    })
  }

  const currentIndex = STAGE_KEYS.indexOf(currentKey)
  return STAGE_KEYS.map((key, index) => {
    const state: JobStageState = completed || index < currentIndex
      ? 'done'
      : index === currentIndex
        ? 'current'
        : 'upcoming'
    return {
      key,
      label: STAGE_LABELS[key],
      state,
      is_current: state === 'current',
      is_done: state === 'done',
      is_action_needed: false,
      started_at: null,
      completed_at: null,
    }
  })
}

/**
 * The buyer's contract is with the manager, but the owner *role* still has to
 * be truthful. The backend role projection collapses "printer" to "manager"
 * for buyer payloads; when the authoritative stage/substate says the printer
 * is working, show the printer role (never a shop name or identity).
 */
function displayOwnerRole(
  role: string,
  viewer: ViewerRole,
  stageKey: CanonicalStageKey,
  substate: string,
): string {
  const normalized = normalizeRole(role)
  if (normalized !== 'manager' || viewer !== 'buyer') return normalized
  const state = substate.toLowerCase()
  if (stageKey === 'qc') return 'printer'
  if (stageKey === 'production' && !CLOSED_PRODUCTION_SUBSTATES.has(state)) return 'printer'
  return normalized
}

function ownerFor(input: JobViewInput, stageKey: CanonicalStageKey, completed: boolean) {
  const workflow = workflowOf(input)
  if (completed) {
    return { role: 'none', label: 'No action needed', waiting: 'No action needed' }
  }
  const rawRole = firstText(
    workflow?.owner?.role,
    workflow?.next_action?.actor,
    input.card?.owner?.role,
    input.card?.next_action?.actor,
    input.job?.next_step?.owner_role,
    input.job?.timing?.stage_owner,
    input.assignment?.timing?.stage_owner,
    input.assignment?.printer_action ? 'printer' : '',
  )
  const substate = firstText(workflow?.current?.substate, workflow?.current?.label)
  const role = displayOwnerRole(rawRole, input.viewer, stageKey, substate)
  if (!role || role === 'none') {
    return { role: 'none', label: 'No action needed', waiting: 'No action needed' }
  }
  return {
    role,
    label: waitingOnLabel(role, input.viewer),
    waiting: waitingOnLabel(role, input.viewer),
  }
}

export function jobReference(input: Pick<JobViewInput, 'card' | 'job' | 'assignment'>): string {
  return firstText(
    input.card?.code,
    input.job?.code,
    input.job?.job_reference,
    input.job?.reference,
    input.job?.tracking_reference,
    input.assignment?.code,
    input.assignment?.managed_reference,
    input.assignment?.job_reference,
    input.assignment?.tracking_reference,
    input.assignment?.assignment_reference,
  )
}

export function buildJobView(input: JobViewInput): JobView {
  const completed = isCompleted(input)
  const delivered = isDelivered(input)
  const cancelled = isCancelled(input)
  const disputed = isDisputed(input)
  const late = isLate(input)
  const stageKey = readStage(input)
  const action = actionOf(input)
  const owner = ownerFor(input, stageKey, completed || cancelled)
  const rawStatus = firstText(
    input.job?.status,
    input.assignment?.status,
    input.assignment?.managed_job_status,
    input.card?.internal_status,
  )
  const stages = buildStages(input, stageKey, completed)
  const currentStageKey = completed || cancelled ? null : stageKey

  let statusLabel = STAGE_LABELS[stageKey]
  if (completed) statusLabel = 'Completed'
  else if (cancelled) statusLabel = 'Cancelled'
  else if (delivered) statusLabel = 'Delivered'
  else if (disputed) statusLabel = 'Under review'

  const nextActionLabel = completed
    ? 'No action needed'
    : firstText(action.label, 'No action needed')

  return {
    code: jobReference(input),
    title: firstText(input.card?.title, input.job?.title, input.assignment?.title, 'Print job'),
    stageKey,
    stageLabel: STAGE_LABELS[stageKey],
    statusLabel,
    ownerRole: owner.role,
    ownerLabel: owner.label,
    ownerDisplay: owner.role === 'none' ? 'No one' : viewerOwnerLabel(owner.role, input.viewer),
    waitingLabel: owner.waiting,
    nextActionCode: completed ? 'none' : action.code,
    nextActionLabel,
    completed,
    delivered,
    cancelled,
    disputed,
    late,
    isActionNeeded: !completed && !cancelled && action.needed,
    stages,
    currentStageKey,
    dueAt: firstText(
      input.card?.workflow?.due_at,
      input.job?.timing?.due_date,
      input.job?.due_date,
      input.job?.requested_deadline,
      input.assignment?.timing?.due_date,
      input.assignment?.due_at,
    ) || null,
    rawStatus,
  }
}

function pickMoney(sources: AnyRecord[], keys: string[]): string | null {
  for (const source of sources) {
    for (const key of keys) {
      const value = firstMoney(source?.[key])
      if (value) return value
    }
  }
  return null
}

/**
 * Settlement is the authority for manager earnings. Pricing/canonical are only
 * fallbacks for older payloads that have not yet received the settlement block.
 * We never subtract one amount from another to invent a payout.
 */
export function managerEarnings(input: {
  settlement?: AnyRecord | null
  pricing?: AnyRecord | null
  canonical?: AnyRecord | null
}): ManagerEarnings {
  const sources = [input.settlement, input.pricing, input.canonical].filter(
    (source): source is AnyRecord => Boolean(source && typeof source === 'object'),
  )
  return {
    clientTotal: pickMoney(sources, ['client_total', 'final_client_price', 'price']),
    productionCost: pickMoney(sources, ['production_cost']),
    grossMargin: pickMoney(sources, ['gross_margin', 'manager_margin', 'markup_amount', 'broker_margin_amount']),
    managerPayout: pickMoney(sources, ['manager_payout', 'broker_payout']),
    printyFee: pickMoney(sources, ['printy_fee', 'platform_service_amount']),
    printerPayout: pickMoney(sources, ['printer_payout', 'shop_payout']),
  }
}

export interface TrackingLookup {
  path: string
  auth: boolean
  query?: Record<string, string>
  requiresContact: boolean
}

/**
 * Signed-in users never face a phone/email challenge: the authenticated track
 * endpoint checks entitlement. Signed-out users must supply the phone number on
 * the job, which the public endpoint verifies.
 */
export function trackingLookup(input: {
  code: string
  phone?: string | null
  signedIn: boolean
}): TrackingLookup {
  const code = input.code.trim().replace(/\s+/g, '')
  if (input.signedIn) {
    return { path: API.jobs.track(code), auth: true, requiresContact: false }
  }
  const phone = text(input.phone)
  return {
    path: API.jobs.publicManagedTrack(code),
    auth: false,
    ...(phone ? { query: { phone } } : {}),
    requiresContact: true,
  }
}

export interface TrackView {
  code: string
  statusLabel: string
  stageKey: CanonicalStageKey
  stageLabel: string
  ownerRole: string
  ownerLabel: string
  nextActionLabel: string
  completed: boolean
  delivered: boolean
  cancelled: boolean
  late: boolean
  dueAt: string | null
  completedAt: string | null
  stages: JobViewStage[]
  currentStageKey: CanonicalStageKey | null
  rawStatus: string
}

export function buildTrackView(input: {
  payload?: AnyRecord | null
  viewer: ViewerRole
}): TrackView {
  const payload = input.payload ?? {}
  const timeline = (payload.timeline && typeof payload.timeline === 'object' ? payload.timeline : payload) as AnyRecord
  const rawStatus = lower(payload.raw_status ?? payload.job_status ?? payload.status)
  const completed = ['completed', 'complete'].includes(rawStatus) || lower(payload.job_status) === 'completed'
  const delivered = ['delivered', 'dispatched'].includes(rawStatus)
  const cancelled = rawStatus === 'cancelled'
  const stageKey = canonicalStageKey(
    timeline.current_stage
      ?? payload.current_stage
      ?? payload.timing?.current_stage
      ?? payload.stage_key
      ?? payload.next_step?.canonical_stage,
  ) ?? stageFromStatus(rawStatus)
  const rawStages = Array.isArray(timeline.stages) ? timeline.stages : Array.isArray(payload.stages) ? payload.stages : []
  const currentStage = rawStages.find((stage: AnyRecord) => stage?.key === timeline.current_stage || stage?.key === payload.current_stage)
  const ownerSource = firstText(
    payload.who_has_the_ball,
    timeline.stage_owner,
    payload.stage_owner,
    payload.timing?.stage_owner,
    currentStage?.owner,
    payload.next_step?.owner_role,
  )
  const substate = firstText(
    currentStage?.next_action,
    payload.next_action,
    timeline.current_stage_label,
    payload.current_stage_label,
    payload.stage_label,
  )
  const ownerRole = displayOwnerRole(
    ownerSource || (stageKey === 'production' ? 'printer' : 'none'),
    input.viewer,
    stageKey,
    substate,
  )
  const ownerLabel = completed || cancelled
    ? 'No action needed'
    : ownerRole === 'none'
      ? 'No action needed'
      : waitingOnLabel(ownerRole, input.viewer)

  const stages = buildStages(
    { viewer: input.viewer, job: { timing: { stages: rawStages }, status: rawStatus } },
    stageKey,
    completed,
  )

  let statusLabel = STAGE_LABELS[stageKey]
  if (completed) statusLabel = 'Completed'
  else if (cancelled) statusLabel = 'Cancelled'
  else if (delivered) statusLabel = 'Delivered'

  return {
    code: firstText(payload.code, payload.tracking_reference, payload.job_reference, payload.reference),
    statusLabel,
    stageKey,
    stageLabel: completed ? 'Completed' : STAGE_LABELS[stageKey],
    ownerRole,
    ownerLabel,
    nextActionLabel: firstText(payload.next_action, payload.next_step?.headline, completed ? 'No action needed' : ''),
    completed,
    delivered,
    cancelled,
    late: Boolean(payload.is_late || timeline.is_late),
    dueAt: firstText(payload.due_date, timeline.due_date, payload.timing?.due_date) || null,
    completedAt: firstText(
      payload.dates?.completed_at,
      timeline.completed_at,
      payload.completed_at,
      payload.updated_at,
      ...(rawStages as AnyRecord[])
        .map(stage => stage?.completed_at)
        .filter(Boolean)
        .sort()
        .reverse(),
    ) || null,
    stages,
    currentStageKey: completed || cancelled ? null : stageKey,
    rawStatus,
  }
}

export function ownerRoleLabel(role: string): string {
  if (role === 'none') return 'No one'
  return roleLabel(role)
}
