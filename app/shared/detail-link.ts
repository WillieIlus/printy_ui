import type { DashboardRole } from './types'

/** Only same-app role detail paths supplied by the server are navigable. */
export function safeAppDetailHref(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const target = value.trim()
  if (!target.startsWith('/app/') || target.startsWith('//') || target.includes('\\') || target.includes('//')) return null
  return target
}

function positiveId(value: unknown): number | null {
  const numeric = Number(value)
  return Number.isFinite(numeric) && numeric > 0 ? Math.floor(numeric) : null
}

export interface QDetailSource {
  detail_url?: string | null
  target_url?: string | null
  quote_request_id?: number | null
  managed_job_id?: number | null
  job_id?: number | null
}

/** Role detail link for /q/<token> when the payload supplies a target or id. */
export function qRoleDetailHref(payload: QDetailSource | null | undefined, role: DashboardRole | string | null | undefined): string | null {
  if (!payload) return null
  const explicit = safeAppDetailHref(payload.detail_url) ?? safeAppDetailHref(payload.target_url)
  if (explicit) return explicit
  const requestId = positiveId(payload.quote_request_id)
  if (!requestId) return null
  if (role === 'client' || role === 'buyer') return `/app/buyer/orders/${requestId}?type=request`
  if (role === 'partner' || role === 'manager') return `/app/manager/quotes/${requestId}`
  return null
}

/** Role detail link for /client/<token> only when the payload supplies it. */
export function clientLinkRoleDetailHref(payload: QDetailSource | null | undefined, role: DashboardRole | string | null | undefined): string | null {
  if (!payload) return null
  const explicit = safeAppDetailHref(payload.detail_url) ?? safeAppDetailHref(payload.target_url)
  if (explicit) return explicit
  const jobId = positiveId(payload.managed_job_id) ?? positiveId(payload.job_id)
  if (jobId) {
    if (role === 'client' || role === 'buyer') return `/app/buyer/orders/${jobId}`
    if (role === 'partner' || role === 'manager') return `/app/manager/jobs/${jobId}`
    return null
  }
  const requestId = positiveId(payload.quote_request_id)
  if (requestId) {
    if (role === 'client' || role === 'buyer') return `/app/buyer/orders/${requestId}?type=request`
    if (role === 'partner' || role === 'manager') return `/app/manager/quotes/${requestId}`
  }
  return null
}
