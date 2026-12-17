import type { LocationQuery } from 'vue-router'

export type AdminResourceKey =
  | 'users'
  | 'shops'
  | 'quote-requests'
  | 'quotes'
  | 'jobs'
  | 'payments'
  | 'payouts'
  | 'payout-run'
  | 'disputes'
  | 'managers'
  | 'printers'
  | 'custody'

export const ADMIN_ROOT = '/app/admin'
export const ADMIN_LIST_PAGE_SIZE = 20

export const ADMIN_LIST_PATHS: Record<AdminResourceKey, string> = {
  users: `${ADMIN_ROOT}/users`,
  shops: `${ADMIN_ROOT}/shops`,
  'quote-requests': `${ADMIN_ROOT}/quote-requests`,
  quotes: `${ADMIN_ROOT}/quotes`,
  jobs: `${ADMIN_ROOT}/jobs`,
  payments: `${ADMIN_ROOT}/payments`,
  payouts: `${ADMIN_ROOT}/payouts`,
  'payout-run': `${ADMIN_ROOT}/payout-run`,
  disputes: `${ADMIN_ROOT}/disputes`,
  managers: `${ADMIN_ROOT}/managers`,
  printers: `${ADMIN_ROOT}/printers`,
  custody: `${ADMIN_ROOT}/custody`,
}

export interface AdminNavLink {
  label: string
  to: string
  /** Path prefixes that should mark this link active (includes detail routes). */
  prefixes: string[]
}

export const ADMIN_NAV_LINKS: AdminNavLink[] = [
  { label: 'Overview', to: ADMIN_ROOT, prefixes: [ADMIN_ROOT] },
  { label: 'Users', to: ADMIN_LIST_PATHS.users, prefixes: [ADMIN_LIST_PATHS.users] },
  { label: 'Shops', to: ADMIN_LIST_PATHS.shops, prefixes: [ADMIN_LIST_PATHS.shops] },
  { label: 'Requests', to: ADMIN_LIST_PATHS['quote-requests'], prefixes: [ADMIN_LIST_PATHS['quote-requests']] },
  { label: 'Quotes', to: ADMIN_LIST_PATHS.quotes, prefixes: [ADMIN_LIST_PATHS.quotes] },
  { label: 'Jobs', to: ADMIN_LIST_PATHS.jobs, prefixes: [ADMIN_LIST_PATHS.jobs] },
  { label: 'Payments', to: ADMIN_LIST_PATHS.payments, prefixes: [ADMIN_LIST_PATHS.payments] },
  { label: 'Payouts', to: ADMIN_LIST_PATHS.payouts, prefixes: [ADMIN_LIST_PATHS.payouts] },
  { label: 'Payout run', to: ADMIN_LIST_PATHS['payout-run'], prefixes: [ADMIN_LIST_PATHS['payout-run']] },
  { label: 'Disputes', to: ADMIN_LIST_PATHS.disputes, prefixes: [ADMIN_LIST_PATHS.disputes] },
  { label: 'Custody', to: ADMIN_LIST_PATHS.custody, prefixes: [ADMIN_LIST_PATHS.custody] },
  { label: 'Managers', to: ADMIN_LIST_PATHS.managers, prefixes: [ADMIN_LIST_PATHS.managers] },
  { label: 'Shop verification', to: ADMIN_LIST_PATHS.printers, prefixes: [ADMIN_LIST_PATHS.printers] },
]

export interface AdminCrumb {
  label: string
  to?: string | null
}

export interface AdminColumn<T = Record<string, any>> {
  key: string
  label: string
  /** Main heading shown on the mobile record card. */
  primary?: boolean
  /** Omit this column from the mobile record card. */
  hideOnMobile?: boolean
  align?: 'left' | 'right' | 'center'
  className?: string
  format?: (row: T) => unknown
}

export interface AdminDetailItem {
  label: string
  value?: string | number | boolean | null | undefined
  href?: string | null
  mono?: boolean
  badge?: string | null
  badgeLabel?: string | null
  wide?: boolean
}

export interface AdminSelectOption {
  value: string
  label: string
}

export interface AdminTimelineItem {
  id?: string | number
  at?: string | null
  created_at?: string | null
  title?: string
  body?: string
  type?: string
  event_type?: string
  action?: string
  summary?: string
  reason?: string
  actor?: { role?: string; name?: string } | null
  actor_name?: string
  metadata?: Record<string, unknown> | null
  [key: string]: unknown
}

export function adminDetailPath(resource: AdminResourceKey, id: number | string): string {
  return `${ADMIN_LIST_PATHS[resource]}/${encodeURIComponent(String(id))}`
}

/** Build a detail URL that carries the current list URL so "Back" keeps filters/page. */
export function adminDetailLocation(resource: AdminResourceKey, id: number | string, fromFullPath?: string) {
  return {
    path: adminDetailPath(resource, id),
    query: fromFullPath ? { back: fromFullPath } : undefined,
  }
}

export function queryStringOf(value: unknown): string {
  if (Array.isArray(value)) return queryStringOf(value[0])
  if (value === null || value === undefined) return ''
  return String(value)
}

/** Resolve a safe "back to list" URL from the detail page's `back` query param. */
export function adminBackPath(routeQuery: LocationQuery | Record<string, unknown>, fallbackPath: string): string {
  const raw = queryStringOf((routeQuery as Record<string, unknown>).back)
  if (raw.startsWith(fallbackPath) && !raw.startsWith('//') && !raw.includes('\\')) {
    return raw
  }
  return fallbackPath
}

export function isAdminNavActive(currentPath: string, link: AdminNavLink): boolean {
  if (link.to === ADMIN_ROOT) {
    return currentPath === ADMIN_ROOT || currentPath === `${ADMIN_ROOT}/`
  }
  return link.prefixes.some((prefix) => currentPath === prefix || currentPath.startsWith(`${prefix}/`))
}

export function humanizeKey(value: unknown): string {
  const text = String(value ?? '').trim()
  if (!text) return ''
  return text
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^./, (char) => char.toUpperCase())
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function nairobiParts(value: string | number | Date): { date: Date; valid: boolean } {
  const date = value instanceof Date ? value : new Date(value)
  return { date, valid: !Number.isNaN(date.getTime()) }
}

/** Deterministic East Africa Time (UTC+3, no DST) parts — avoids SSR hydration drift. */
function eatParts(date: Date) {
  const shifted = new Date(date.getTime() + 3 * 60 * 60 * 1000)
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    hours: String(shifted.getUTCHours()).padStart(2, '0'),
    minutes: String(shifted.getUTCMinutes()).padStart(2, '0'),
  }
}

export function formatAdminDate(value: string | number | Date | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  const { date, valid } = nairobiParts(value)
  if (!valid) return '—'
  const parts = eatParts(date)
  return `${parts.day} ${MONTHS[parts.month]} ${parts.year}`
}

export function formatAdminDateTime(value: string | number | Date | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  const { date, valid } = nairobiParts(value)
  if (!valid) return '—'
  const parts = eatParts(date)
  return `${parts.day} ${MONTHS[parts.month]} ${parts.year}, ${parts.hours}:${parts.minutes}`
}

export function prettyJson(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') {
    try {
      return JSON.stringify(JSON.parse(value), null, 2)
    } catch {
      return value
    }
  }
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

export function listingRange(page: number, pageSize: number, total: number): { from: number; to: number } {
  if (total <= 0) return { from: 0, to: 0 }
  const from = (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)
  return { from, to }
}

export function firstQueryValue(value: unknown, fallback = ''): string {
  const text = queryStringOf(value)
  return text || fallback
}

export function positiveIntQuery(value: unknown, fallback: number): number {
  const parsed = Number.parseInt(String(queryStringOf(value) || ''), 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}
