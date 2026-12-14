/** Trusted server config only. Never resolve an authenticated request against the incoming Host. */
export function djangoApiBase(value: string, dev = import.meta.dev): string {
  const base = new URL(value)
  if ((base.protocol !== 'https:' && !(dev && base.protocol === 'http:'))
    || base.username || base.password || base.search || base.hash || !/^\/api\/?$/.test(base.pathname)) {
    throw new Error('Invalid Django API upstream')
  }
  return `${base.origin}/api`
}

export function djangoProxyTarget(base: string, path: string): string {
  // Use a fixed origin, including for encoded paths and duplicate slashes.
  if (!path.startsWith('/api/') || path.includes('\\')) throw new Error('Invalid API path')
  const target = new URL(base + path.slice(4))
  if (!target.pathname.startsWith('/api/')) throw new Error('Invalid API path')
  return target.href
}

/**
 * The browser base is either the same-origin dev proxy (`/api`) or an absolute
 * API origin. Runtime env values are not passed through `normalizeApiBase`, so
 * accept `https://api.printy.ke` and append `/api` exactly once.
 */
export function browserApiBase(value: string | undefined | null): string {
  const raw = String(value || '').trim().replace(/\/+$/, '')
  if (!raw) return '/api'
  return raw.endsWith('/api') ? raw : `${raw}/api`
}
