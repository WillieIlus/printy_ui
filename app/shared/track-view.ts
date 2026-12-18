/**
 * Batch 4 item 3 (QA BUG-017/031/040): one normalised view of a track payload.
 *
 * The law 7.7 / 10.1 endpoint GET /track/<code>/ answers in two shapes:
 * - signed-in and entitled (buyer, manager, printer): `timeline.stages`,
 *   `timeline.current_stage`, `raw_status`, `next_step`;
 * - signed out with the phone on the job: top-level `stages`,
 *   `current_stage`, `raw_status`, `who_has_the_ball`, `dates`.
 *
 * In both, the server leaves the first stage ("Quote accepted") as `current`
 * with a null `completed_at` for the life of the job, even after completion
 * (backend follow-up 13), and the old page printed that as "Quote accepted —
 * Current" on a finished job with "Last updated —". Here the stage states are
 * derived from the job's real position instead: a completed job has every
 * stage done; otherwise everything before the server's `current_stage` is done,
 * that stage is current and the rest are pending.
 */
import { jobStatusView, type JobStatusView, type JobViewer } from './job-status'
import type { JobTicketProjection } from './types'

export interface TrackStage {
  key: string
  label: string
  state: 'completed' | 'current' | 'pending'
  started_at: string | null
  completed_at: string | null
  time_taken_minutes: number | null
  is_overdue: boolean
}

export interface TrackView {
  status: JobStatusView
  title: string
  stages: TrackStage[]
  dueDate: string | null
  isLate: boolean
  lastUpdated: string | null
  totalTakenMinutes: number | null
  headline: string
  badge: 'Completed' | 'Running late' | 'On track' | 'Cancelled' | 'Disputed'
  ticket: JobTicketProjection | null
}

type Dict = Record<string, unknown>

function obj(value: unknown): Dict | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Dict : null
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function rawStages(payload: Dict): Dict[] {
  const timeline = obj(payload.timeline)
  const list = Array.isArray(timeline?.stages) ? timeline!.stages : Array.isArray(payload.stages) ? payload.stages : []
  return (list as unknown[]).map(obj).filter((stage): stage is Dict => Boolean(stage))
}

function serverCurrentKey(payload: Dict, stages: Dict[]): string {
  const timeline = obj(payload.timeline)
  const timing = obj(payload.timing)
  const key = str(timeline?.current_stage) || str(payload.current_stage) || str(timing?.current_stage)
  if (stages.some(stage => stage.key === key)) return key
  // Fall back to the furthest stage the server marked as started/completed.
  let last = ''
  for (const stage of stages) if (['current', 'completed', 'overdue'].includes(str(stage.state))) last = str(stage.key)
  return last
}

export function trackStages(payload: unknown, completed: boolean): TrackStage[] {
  const source = obj(payload) ?? {}
  const stages = rawStages(source)
  const currentKey = serverCurrentKey(source, stages)
  const currentIndex = completed ? stages.length : Math.max(0, stages.findIndex(stage => stage.key === currentKey))
  return stages.map((stage, index) => {
    const state: TrackStage['state'] = index < currentIndex ? 'completed' : index === currentIndex ? 'current' : 'pending'
    return {
      key: str(stage.key),
      label: str(stage.label) || str(stage.key),
      state,
      started_at: str(stage.started_at) || null,
      completed_at: state === 'completed' ? (str(stage.completed_at) || null) : null,
      time_taken_minutes: state === 'pending' ? null : num(stage.time_taken_minutes),
      is_overdue: state !== 'completed' && Boolean(stage.is_overdue),
    }
  })
}

/** The latest real event time (planned future start times are ignored). */
export function lastUpdatedAt(payload: unknown, now: Date = new Date()): string | null {
  const source = obj(payload) ?? {}
  const times: string[] = []
  for (const stage of rawStages(source)) {
    for (const key of ['completed_at', 'started_at']) if (str(stage[key])) times.push(str(stage[key]))
  }
  const dates = obj(source.dates)
  if (dates) for (const value of Object.values(dates)) if (str(value)) times.push(str(value))
  for (const key of ['updated_at', 'completed_at', 'delivered_at']) if (str(source[key])) times.push(str(source[key]))
  let best: number | null = null
  for (const value of times) {
    const at = Date.parse(value)
    if (Number.isNaN(at) || at > now.getTime()) continue
    if (best === null || at > best) best = at
  }
  return best === null ? null : new Date(best).toISOString()
}

function safeRoleTarget(value: unknown, viewer: JobViewer): string | null {
  if (viewer !== 'buyer' && viewer !== 'manager' && viewer !== 'printer') return null
  const target = str(value)
  if (!target || target.includes('//')) return null
  const prefix = `/app/${viewer}`
  if (target === prefix || target.startsWith(`${prefix}/`) || target.startsWith(`${prefix}?`) || target.startsWith(`${prefix}#`)) {
    return target
  }
  return null
}

function attentionTarget(attention: unknown, viewer: JobViewer): string | null {
  const source = obj(attention)
  if (!source) return null
  const reasons = Array.isArray(source.reasons) ? source.reasons : []
  const primaryCode = str(source.primary_code)
  const ordered = [
    ...reasons.filter(reason => str(obj(reason)?.code) === primaryCode),
    ...reasons,
  ]
  for (const reason of ordered) {
    const target = safeRoleTarget(obj(reason)?.target, viewer)
    if (target) return target
  }
  return null
}

/**
 * The signed-in viewer's role detail link, taken only from server-supplied
 * targets on the track payload (attention reasons / next_step target / ticket
 * target). Never derived from the job code or id here; the track payload
 * currently has no generic detail_url field, so waiting/completed states may
 * return null and need a backend follow-up rather than a guessed route.
 */
export function trackDetailTarget(payload: unknown, viewer: JobViewer): string | null {
  if (viewer === 'public') return null
  const source = obj(payload)
  if (!source) return null
  const ticket = obj(source.ticket)
  const nextStep = obj(source.next_step)
  const nextAction = obj(nextStep?.next_action)
  const ticketNext = obj(ticket?.next_action)
  for (const candidate of [source.detail_url, source.detail_target, source.target_url, source.action_url]) {
    const target = safeRoleTarget(candidate, viewer)
    if (target) return target
  }
  return attentionTarget(source.attention, viewer)
    ?? attentionTarget(ticket?.attention, viewer)
    ?? safeRoleTarget(nextAction?.target, viewer)
    ?? safeRoleTarget(ticketNext?.target, viewer)
}

export function trackView(payload: unknown, viewer: JobViewer, now: Date = new Date()): TrackView {
  const source = obj(payload) ?? {}
  const status = jobStatusView(viewer, source)
  const timeline = obj(source.timeline)
  const timing = obj(source.timing)
  const isLate = !status.completed && Boolean(source.is_late || timeline?.is_late || timing?.is_late)
  const stages = trackStages(source, status.completed)
  const headline = status.completed
    ? 'Your job is complete.'
    : status.cancelled ? 'This job was cancelled.'
      : `${status.label}. ${status.ownerLabel}.`
  return {
    status,
    title: str(source.title) || str(obj(source.job)?.title) || 'Print job',
    stages,
    dueDate: str(timeline?.due_date) || str(source.due_date) || str(timing?.due_date) || null,
    isLate,
    lastUpdated: lastUpdatedAt(source, now),
    totalTakenMinutes: num(timeline?.total_taken_minutes),
    headline,
    badge: status.completed ? 'Completed' : status.cancelled ? 'Cancelled' : status.disputed ? 'Disputed' : isLate ? 'Running late' : 'On track',
    ticket: (source.ticket as JobTicketProjection | null | undefined) ?? null,
  }
}

/* ── lookup messages (BUG-031 / BUG-040) ───────────────────────────────── */

export const TRACK_MESSAGES = {
  missingCode: 'Enter the job code from your confirmation, e.g. QR-20261204-0001.',
  badCode: 'That does not look like a job code. Job codes start with QR- (or MJ-) and are on your confirmation, e.g. QR-20261204-0001.',
  missingPhone: 'Enter the phone number the job was placed with.',
  notOnAccount: 'This job is not on your account. Enter the phone number the job was placed with to track it.',
  throttled: 'Too many tries. Wait a minute, then try again.',
} as const

/**
 * The server answers an unknown code and a wrong phone with the same 404, on
 * purpose (law 7.7: the endpoint must not reveal which codes exist). So the
 * message names both things to check instead of a bare "Not found." (BUG-040)
 * or "Enter the email address or phone number…" (BUG-031), which read like a
 * missing field.
 */
export function notFoundMessage(_code: string): string {
  return "We couldn't find that job. Check that the job number and the phone number match your order exactly, or email support@printy.ke with your job code."
}
