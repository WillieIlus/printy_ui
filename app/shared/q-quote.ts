/**
 * Public quote page (/q/[token]) — pure helpers.
 *
 * The page itself is a thin shell over GET /api/q/<token>/: server decides
 * the state (ok | expired | updated | accepted | invalid), the manager
 * identity shown, and the price. This module owns the client-side pieces
 * that are worth unit-testing: first-touch traffic capture, the expiry
 * countdown label, and the auth hand-off links (the token never lands in
 * a page title or share text).
 */

export type QQuoteState = 'ok' | 'expired' | 'updated' | 'accepted' | 'paid' | 'invalid'

export interface QQuoteItem {
  product_name?: string | null
  title?: string | null
  quantity?: number | null
  size_label?: string | null
  sides?: string | null
  finishing_label?: string | null
  line_total?: string | number | null
}

export interface QQuotePayload {
  state: QQuoteState
  kind?: string | null
  quote_id?: number | null
  quote_request_id?: number | null
  reference?: string | null
  manager_name?: string | null
  manager_verified?: boolean | null
  items?: QQuoteItem[]
  price?: { amount?: string | number | null; currency?: string | null } | null
  ready_at?: string | null
  ready_label?: string | null
  expires_at?: string | null
  job_code?: string | null
  payment_id?: number | null
  payment_status?: string | null
  artwork_block_reason?: string | null
  new_token?: string | null
  /** Optional server-supplied role detail target (never guessed from token). */
  detail_url?: string | null
  target_url?: string | null
}

export interface TrafficSource {
  utm_source?: string
  utm_medium?: string
  utm_campaign?: string
  first_visit_referrer?: string
}

export const TRAFFIC_STORAGE_KEY = 'printy:traffic-source'

const TRAFFIC_FIELDS = ['utm_source', 'utm_medium', 'utm_campaign', 'first_visit_referrer'] as const

function clean(value: unknown): string {
  if (Array.isArray(value)) value = value[0]
  return typeof value === 'string' ? value.trim() : ''
}

/** UTM/referrer values present on the landing URL (strings only). */
export function parseTrafficQuery(query: Record<string, unknown>): TrafficSource {
  const parsed: TrafficSource = {}
  for (const field of TRAFFIC_FIELDS) {
    const value = clean(query[field])
    if (value) parsed[field] = value
  }
  // Short alias accepted on arrival, stored under the canonical name.
  if (!parsed.first_visit_referrer) {
    const alias = clean(query.referrer) || clean(query.first_referrer)
    if (alias) parsed.first_visit_referrer = alias
  }
  return parsed
}

/**
 * First-touch merge: values already stored win per field; the new visit
 * only fills blanks (mirrors the backend fill-blank rule on QuoteRequest).
 */
export function mergeTrafficSource(stored: TrafficSource | null | undefined, incoming: TrafficSource): TrafficSource {
  const merged: TrafficSource = {}
  for (const field of TRAFFIC_FIELDS) {
    const value = clean(stored?.[field]) || clean(incoming[field])
    if (value) merged[field] = value
  }
  return merged
}

/** Query params to send back to the API so the server can store them too. */
export function trafficQueryParams(source: TrafficSource): Record<string, string> {
  const params: Record<string, string> = {}
  for (const field of TRAFFIC_FIELDS) {
    const value = clean(source[field])
    if (value) params[field] = value
  }
  return params
}

/** Quote expiry is a real deadline supplied by the API. */
export function countdownLabel(expiresAt: string | null | undefined, now: number): string | null {
  if (!expiresAt) return null
  const target = Date.parse(expiresAt)
  if (!Number.isFinite(target)) return null
  const diffMs = target - now
  if (diffMs <= 0) return 'Expired'
  const minutes = Math.floor(diffMs / 60_000)
  const days = Math.floor(minutes / (24 * 60))
  const hours = Math.floor((minutes % (24 * 60)) / 60)
  const mins = minutes % 60
  if (days) return `Expires in ${days} day${days === 1 ? '' : 's'}`
  return `Expires in ${hours}h ${mins}m`
}

export function countdownUrgency(expiresAt: string | null | undefined, now: number): 'normal' | 'amber' | 'red' | 'expired' | null {
  if (!expiresAt) return null
  const target = Date.parse(expiresAt)
  if (!Number.isFinite(target)) return null
  const remaining = target - now
  if (remaining <= 0) return 'expired'
  if (remaining < 30 * 60_000) return 'red'
  if (remaining < 2 * 60 * 60_000) return 'amber'
  return 'normal'
}

/** Where "Accept and pay securely" sends a signed-out visitor. */
export function qSignInHref(token: string): string {
  return `/sign-in?redirect=${encodeURIComponent(`/q/${token}`)}`
}

export function qSignUpHref(token: string): string {
  return `/sign-up?role=buyer&redirect=${encodeURIComponent(`/q/${token}`)}`
}

/** New-version link that keeps the captured traffic params attached. */
export function qUpdatedHref(newToken: string, traffic: TrafficSource): string {
  const params = new URLSearchParams(trafficQueryParams(traffic))
  const query = params.toString()
  return query ? `/q/${newToken}?${query}` : `/q/${newToken}`
}
