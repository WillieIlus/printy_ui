/**
 * Item 3 — session lost on hard refresh (QA BUG-008) and "/auth/me returns
 * 200 but the desk shows Sign In".
 *
 * A small in-memory API reproduces the real SimpleJWT settings
 * (printy_api/config/settings.py): 30-minute access tokens,
 * ROTATE_REFRESH_TOKENS = True, BLACKLIST_AFTER_ROTATION = True. A refresh
 * token works exactly once.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { FetchError } from 'ofetch'
import { useAuthStore } from '~/stores/auth'
import type { AuthUser, DashboardRole } from '~/shared/types'
import { authCookies, createRequestCookieBackend } from '~/shared/auth-cookies'

const { apiMock, ssr } = vi.hoisted(() => ({
  apiMock: vi.fn(),
  ssr: {
    enabled: false,
    header: '',
    emitted: [] as Array<{ name: string, value: string | null }>,
    backend: null as null | { read(name: string): string | null, write(name: string, value: string | null, maxAge?: number): void },
  },
}))

// SSR simulation: during a server render the auth cookies only exist in the
// request's Cookie header, never in document.cookie.
vi.mock('~/shared/auth-cookies', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/shared/auth-cookies')>()
  return {
    ...actual,
    authCookies: () => (ssr.enabled ? ssr.backend! : actual.documentCookieBackend),
  }
})

mockNuxtImport('useApi', () => () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }))

type Role = 'buyer' | 'manager' | 'printer'
const DASHBOARD: Record<Role, DashboardRole> = { buyer: 'client', manager: 'partner', printer: 'production' }

function userFor(role: Role): AuthUser {
  return {
    id: 7,
    email: `${role}@example.com`,
    name: `QA ${role}`,
    roles: [role],
    primary_role: role,
  } as unknown as AuthUser
}

function httpError(status: number, detail: string) {
  const error = new FetchError(detail)
  Object.assign(error, { status, statusCode: status, data: { detail } })
  return error
}

/** In-memory SimpleJWT. */
const jwt = {
  counter: 0,
  access: new Map<string, Role>(),
  refresh: new Map<string, Role>(),
  refreshCalls: 0,
  meCalls: 0,
  failRefreshWith: 0,
  onRefresh: null as null | (() => void),
  issue(role: Role) {
    const n = ++this.counter
    const pair = { access: `access-${role}-${n}`, refresh: `refresh-${role}-${n}` }
    this.access.set(pair.access, role)
    this.refresh.set(pair.refresh, role)
    return pair
  },
  reset() {
    this.counter = 0
    this.access.clear()
    this.refresh.clear()
    this.refreshCalls = 0
    this.meCalls = 0
    this.failRefreshWith = 0
    this.onRefresh = null
  },
}

const tick = () => new Promise(resolve => setTimeout(resolve, 2))

apiMock.mockImplementation(async (url: string, options?: { body?: { refresh?: string } }) => {
  await tick()
  if (url === '/auth/me/') {
    jwt.meCalls += 1
    // What the API client would put in the Authorization header.
    const token = authCookies().read('printy_access_token') ?? ''
    const role = jwt.access.get(token)
    if (!role) throw httpError(401, 'Given token not valid for any token type')
    return userFor(role)
  }
  if (url === '/auth/token/refresh/') {
    jwt.refreshCalls += 1
    if (jwt.failRefreshWith) throw httpError(jwt.failRefreshWith, 'Upstream unavailable')
    const hook = jwt.onRefresh
    jwt.onRefresh = null
    if (hook) hook()
    const presented = options?.body?.refresh ?? ''
    const role = jwt.refresh.get(presented)
    if (!role) throw httpError(401, 'Token is blacklisted')
    jwt.refresh.delete(presented) // BLACKLIST_AFTER_ROTATION
    return jwt.issue(role)
  }
  throw httpError(404, `unexpected ${url}`)
})

function setBrowserCookie(name: string, value: string) {
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/`
}

function browserCookie(name: string) {
  const row = document.cookie.split('; ').find(part => part.startsWith(`${name}=`))
  return row ? decodeURIComponent(row.slice(name.length + 1)) : null
}

function clearBrowserCookies() {
  for (const name of ['printy_access_token', 'printy_refresh_token', 'printy_remember_me', 'printy_active_role']) {
    document.cookie = `${name}=; Max-Age=0; Path=/`
  }
}

/** A signed-in browser whose 30-minute access token has expired. */
function expiredSession(role: Role) {
  const pair = jwt.issue(role)
  jwt.access.delete(pair.access) // expired
  setBrowserCookie('printy_access_token', pair.access)
  setBrowserCookie('printy_refresh_token', pair.refresh)
  setBrowserCookie('printy_remember_me', '1')
  return pair
}

beforeEach(() => {
  jwt.reset()
  clearBrowserCookies()
  ssr.enabled = false
  ssr.header = ''
  ssr.emitted = []
  ssr.backend = null
  const auth = useAuthStore()
  auth.$reset()
})

afterEach(() => {
  clearBrowserCookies()
})

describe.each(['buyer', 'manager', 'printer'] as const)('hard refresh as %s', (role) => {
  it('restores the session with one refresh when the access token has expired', async () => {
    const old = expiredSession(role)
    const auth = useAuthStore()

    await auth.initialize(true)

    expect(auth.isAuthenticated).toBe(true)
    expect(auth.dashboardRole).toBe(DASHBOARD[role])
    expect(jwt.refreshCalls).toBe(1)
    expect(browserCookie('printy_access_token')).not.toBe(old.access)
    expect(browserCookie('printy_refresh_token')).not.toBe(old.refresh) // rotated pair stored
  })

  it('survives the boot race: plugin + global middleware + proto-role initialising at once', async () => {
    expiredSession(role)
    const auth = useAuthStore()

    // auth-init.client.ts, refresh-auth.global.ts and proto-role.ts all call
    // initialize() during the same hard refresh.
    await Promise.all([auth.initialize(), auth.initialize(true), auth.initialize(true)])

    expect(jwt.refreshCalls).toBe(1) // a second call would present a blacklisted token
    expect(auth.isAuthenticated).toBe(true) // /auth/me said 200, so the desk must not show Sign in
    expect(auth.dashboardRole).toBe(DASHBOARD[role])
    expect(browserCookie('printy_refresh_token')).toBeTruthy()
  })

  it('restores the session during SSR, where cookies only exist on the request', async () => {
    const pair = jwt.issue(role)
    jwt.access.delete(pair.access)
    ssr.enabled = true
    ssr.header = `printy_access_token=${pair.access}; printy_refresh_token=${pair.refresh}; printy_remember_me=1`
    ssr.backend = createRequestCookieBackend(ssr.header, (name, value) => { ssr.emitted.push({ name, value }) })
    const auth = useAuthStore()

    await auth.initialize(true)

    expect(browserCookie('printy_access_token') || null).toBeNull() // genuinely the request path
    expect(jwt.refreshCalls).toBe(1)
    expect(auth.isAuthenticated).toBe(true)
    expect(auth.dashboardRole).toBe(DASHBOARD[role])
    // The rotated pair must reach the browser as Set-Cookie, or its old
    // (now blacklisted) refresh token would fail on the next page.
    const emittedAccess = ssr.emitted.find(entry => entry.name === 'printy_access_token')?.value
    const emittedRefresh = ssr.emitted.find(entry => entry.name === 'printy_refresh_token')?.value
    expect(emittedAccess).toBeTruthy()
    expect(emittedAccess).not.toBe(pair.access)
    expect(emittedRefresh).toBeTruthy()
    expect(emittedRefresh).not.toBe(pair.refresh)
  })
})

describe('session boot edge cases', () => {
  it('does not refresh when the access token is still valid', async () => {
    const pair = jwt.issue('buyer')
    setBrowserCookie('printy_access_token', pair.access)
    setBrowserCookie('printy_refresh_token', pair.refresh)
    const auth = useAuthStore()
    await auth.initialize(true)
    expect(auth.isAuthenticated).toBe(true)
    expect(jwt.refreshCalls).toBe(0)
  })

  it('restores from the refresh token alone (access cookie already gone)', async () => {
    const pair = jwt.issue('manager')
    setBrowserCookie('printy_refresh_token', pair.refresh)
    const auth = useAuthStore()
    await auth.initialize(true)
    expect(auth.isAuthenticated).toBe(true)
    expect(jwt.refreshCalls).toBe(1)
  })

  it('signs out after exactly one refresh when the refresh token is refused', async () => {
    const pair = expiredSession('printer')
    jwt.refresh.delete(pair.refresh) // revoked / blacklisted
    const auth = useAuthStore()
    await auth.initialize(true)
    expect(auth.isAuthenticated).toBe(false)
    expect(jwt.refreshCalls).toBe(1)
    expect(browserCookie('printy_refresh_token') || null).toBeNull() // happy-dom keeps 'name=' after Max-Age=0
  })

  it('adopts the rotated pair when another tab refreshed first', async () => {
    const old = expiredSession('buyer')
    jwt.refresh.delete(old.refresh) // this tab presents a token another tab already used
    const replacement = jwt.issue('buyer')
    jwt.onRefresh = () => {
      setBrowserCookie('printy_access_token', replacement.access)
      setBrowserCookie('printy_refresh_token', replacement.refresh)
    }
    const auth = useAuthStore()

    await auth.refreshSession()

    expect(browserCookie('printy_access_token')).toBe(replacement.access)
    expect(browserCookie('printy_refresh_token')).toBe(replacement.refresh)
  })

  it('keeps the tokens when the API is unreachable, so a later attempt can recover', async () => {
    const pair = expiredSession('buyer')
    jwt.failRefreshWith = 502
    const auth = useAuthStore()
    await auth.initialize(true)
    expect(auth.isAuthenticated).toBe(false)
    expect(browserCookie('printy_refresh_token')).toBe(pair.refresh)

    jwt.failRefreshWith = 0
    await auth.initialize(true)
    expect(auth.isAuthenticated).toBe(true)
  })
})

describe('createRequestCookieBackend', () => {
  it('reads the request header and makes writes visible to later reads', () => {
    const emitted: Array<[string, string | null]> = []
    const backend = createRequestCookieBackend('a=1; printy_access_token=old%2Etoken', (name, value) => emitted.push([name, value]))
    expect(backend.read('printy_access_token')).toBe('old.token')
    backend.write('printy_access_token', 'new-token', 60)
    expect(backend.read('printy_access_token')).toBe('new-token')
    backend.write('printy_refresh_token', null)
    expect(backend.read('printy_refresh_token')).toBeNull()
    expect(emitted).toEqual([['printy_access_token', 'new-token'], ['printy_refresh_token', null]])
  })
})
