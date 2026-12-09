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

/** "Expires in 2 days" / "Expires in 5 hours" / "This quote has expired". */
export function countdownLabel(expiresAt: string | null | undefined, now: number): string | null {
  if (!expiresAt) return null
  const target = Date.parse(expiresAt)
  if (Number.isNaN(target)) return null
  const diffMs = target - now
  if (diffMs <= 0) return 'This quote has expired'
  const minutes = Math.floor(diffMs / 60_000)
  if (minutes < 1) return 'Expires very soon'
  if (minutes < 60) return `Expires in ${minutes} minute${minutes === 1 ? '' : 's'}`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `Expires in ${hours} hour${hours === 1 ? '' : 's'}`
  const days = Math.floor(hours / 24)
  return `Expires in ${days} day${days === 1 ? '' : 's'}`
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
