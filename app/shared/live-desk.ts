/**
 * Live desk polling helpers (1.5). Pure functions so the scheduler and
 * tests share one definition of the interval, backoff, change split and
 * editable-form guard.
 */
import type { ChangedObject, ChangesPayload } from './types'

export type LiveDeskRole = 'buyer' | 'manager' | 'printer'

export const LIVE_DESK_INTERVAL_MS = 20_000
export const LIVE_DESK_BULK_THRESHOLD = 10
export const LIVE_DESK_HIGHLIGHT_MS = 3_000
export const LIVE_DESK_MAX_BACKOFF_MS = 5 * 60_000

function clampRandom(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(1, value))
}

/**
 * Error backoff: attempt 1 waits ~2x the poll interval, attempt 2 ~4x, etc.,
 * capped, with up to +25% jitter (never below the exponential floor).
 */
export function liveDeskBackoffMs(
  attempt: number,
  random: () => number = Math.random,
  baseMs = LIVE_DESK_INTERVAL_MS,
  maxMs = LIVE_DESK_MAX_BACKOFF_MS,
): number {
  const safeAttempt = Math.max(1, Math.floor(Number(attempt) || 1))
  const exponent = Math.min(safeAttempt, 8)
  const floor = Math.min(maxMs, baseMs * 2 ** exponent)
  const jitter = floor * 0.25 * clampRandom(random())
  return Math.max(1, Math.round(floor + jitter))
}

export interface ChangedTargets {
  jobIds: number[]
  quoteIds: number[]
}

function positiveId(value: unknown): number | null {
  const numeric = Number(value)
  return Number.isFinite(numeric) && numeric > 0 ? Math.floor(numeric) : null
}

/** Split /me/changes/ objects into managed job ids and quote-request ids. */
export function splitChangedTargets(changed: ChangedObject[] | null | undefined): ChangedTargets {
  const jobs = new Set<number>()
  const quotes = new Set<number>()
  for (const item of Array.isArray(changed) ? changed : []) {
    if (!item || typeof item !== 'object') continue
    const objectType = String(item.object_type || '').toLowerCase()
    const objectId = positiveId(item.object_id)
    const managedJobId = positiveId(item.managed_job_id) ?? (objectType === 'managed_job' ? objectId : null)
    const quoteRequestId = positiveId(item.quote_request_id)
      ?? (objectType === 'quote_request' || objectType === 'quote' ? objectId : null)
    if (managedJobId) jobs.add(managedJobId)
    if (quoteRequestId) quotes.add(quoteRequestId)
    // Unknown legacy object types still carry an id; treat it as a quote
    // request when a job id is not present so a changed row is never dropped.
    if (objectId && !managedJobId && !quoteRequestId) quotes.add(objectId)
  }
  return { jobIds: [...jobs], quoteIds: [...quotes] }
}

export interface RawApiResponseLike {
  status: number
  headers?: { get?(name: string): string | null } | Record<string, string>
  data?: unknown
  etag?: string | null
}

function count(value: unknown): number {
  const numeric = Number(value)
  return Number.isFinite(numeric) && numeric >= 0 ? Math.floor(numeric) : 0
}

/** Validate/normalize the /me/changes/ payload; null for non-payload shapes. */
export function normalizeChangesPayload(value: unknown): ChangesPayload | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const source = value as Record<string, unknown>
  if (source.cursor === undefined || source.cursor === null) return null
  const cursor = Number(source.cursor)
  if (!Number.isFinite(cursor)) return null
  const changed = Array.isArray(source.changed)
    ? source.changed.filter((item): item is ChangedObject => Boolean(item && typeof item === 'object'))
    : []
  return {
    cursor: Math.max(0, Math.floor(cursor)),
    unread_count: count(source.unread_count),
    attention_total: count(source.attention_total),
    changed,
  }
}

export function headerEtag(headers: RawApiResponseLike['headers']): string | null {
  if (!headers) return null
  if (typeof (headers as { get?: unknown }).get === 'function') {
    const value = (headers as { get(name: string): string | null }).get('etag')
    return value || null
  }
  const record = headers as Record<string, string>
  const key = Object.keys(record).find(name => name.toLowerCase() === 'etag')
  return key ? record[key] || null : null
}

/** True when the focused element is a form control the user may be typing in. */
export function isEditableElement(element: Element | null | undefined): boolean {
  if (!element) return false
  const tag = String(element.tagName || '').toLowerCase()
  if (tag === 'input' || tag === 'textarea' || tag === 'select') {
    const input = element as HTMLInputElement
    // Checkbox/radio/button controls are not text-entry fields.
    if (tag === 'input' && ['checkbox', 'radio', 'button', 'submit', 'reset', 'file'].includes(String(input.type || '').toLowerCase())) {
      return false
    }
    return true
  }
  return Boolean((element as HTMLElement).isContentEditable)
}
