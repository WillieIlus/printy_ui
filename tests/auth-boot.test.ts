import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { createPinia } from 'pinia'
import { useAuthStore } from '~/stores/auth'
import type { AuthUser, DashboardRole } from '~/shared/types'
import { API } from '~/shared/api-paths'
import { resolvePostAuthRedirect } from '~/shared/buyer-entry'
import { resolveGuestRedirect } from '~/shared/guest-redirect'
import roleGuard from '~/middleware/proto-role'

const { apiMock, session, navigate } = vi.hoisted(() => ({
  apiMock: vi.fn(), session: { hint: true }, navigate: vi.fn(),
}))
vi.mock('~/shared/auth-cookies', async (original) => ({
  ...await original<typeof import('~/shared/auth-cookies')>(),
  authCookies: () => ({
    read: (name: string) => name === '__Host-printy-session' && session.hint ? 'active' : null,
    write: (name: string) => expect(name).toBe('printy_active_role'),
  }),
}))
mockNuxtImport('navigateTo', () => navigate)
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

beforeEach(() => {
  useAuthStore().$reset()
  session.hint = true
  navigate.mockReset()
  apiMock.mockReset()
})
afterEach(() => vi.restoreAllMocks())

const denied = { statusCode: 401 }

describe.each(['buyer', 'manager', 'printer'] as const)('hard refresh as %s', role => {
  it('joins startup and route checks and reuses identity during navigation', async () => {
    const auth = useAuthStore()
    apiMock.mockResolvedValue(userFor(role))
    await Promise.all([auth.initialize(), auth.initialize()])
    await auth.initialize()
    expect(auth.dashboardRole).toBe(DASHBOARD[role])
    expect(apiMock).toHaveBeenCalledTimes(1)
    expect(apiMock.mock.calls[0]?.[0]).toBe(API.auth.me)
  })
  it('adopts an SSR identity without another request', async () => {
    const auth = useAuthStore()
    auth.$patch({ initialized: true, user: userFor(role) })
    await auth.initialize()
    expect(apiMock).not.toHaveBeenCalled()
    expect(auth.isAuthenticated).toBe(true)
  })
  it('refreshes only once and uses the returned server identity directly', async () => {
    apiMock.mockRejectedValueOnce(denied).mockResolvedValueOnce({ user: userFor(role) })
    const auth = useAuthStore()
    await Promise.all([auth.initialize(), auth.refreshSession()])
    expect(apiMock.mock.calls.map(([url]) => url)).toEqual([API.auth.me, API.auth.refresh])
    expect(apiMock.mock.calls[1]?.[1].body).toBeUndefined()
    expect(auth.dashboardRole).toBe(DASHBOARD[role])
  })
})

it('probes once for a session when the hint lives on the API host', async () => {
  session.hint = false
  apiMock.mockRejectedValueOnce(denied).mockRejectedValueOnce(denied)
  const auth = useAuthStore()
  await auth.initialize()
  expect(auth.isAuthenticated).toBe(false)
  expect(apiMock.mock.calls.map(([url]) => url)).toEqual([API.auth.me, API.auth.refresh, API.auth.me])
})
it('recovers from a competing rotation without clearing cookies', async () => {
  apiMock.mockRejectedValueOnce(denied).mockRejectedValueOnce({ statusCode: 409 }).mockResolvedValueOnce(userFor('buyer'))
  await useAuthStore().initialize()
  expect(useAuthStore().isAuthenticated).toBe(true)
})
it('serializes two independent tabs and skips a second rotation', async () => {
  let queue = Promise.resolve()
  const old = Object.getOwnPropertyDescriptor(navigator, 'locks')
  Object.defineProperty(navigator, 'locks', { configurable: true, value: {
    request: (_: string, run: () => Promise<void>) => (queue = queue.then(run)),
  } })
  try {
    const a = useAuthStore(createPinia())
    const b = useAuthStore(createPinia())
    apiMock.mockRejectedValueOnce(denied).mockResolvedValueOnce({ user: userFor('buyer') }).mockResolvedValueOnce(userFor('buyer'))
    await Promise.all([a.refreshSession(), b.refreshSession()])
    expect(apiMock.mock.calls.map(([url]) => url)).toEqual([API.auth.me, API.auth.refresh, API.auth.me])
    expect(a.isAuthenticated && b.isAuthenticated).toBe(true)
  } finally {
    if (old) Object.defineProperty(navigator, 'locks', old)
    else Reflect.deleteProperty(navigator, 'locks')
  }
})
it.each([403, 503])('keeps a %i retryable without rotating', async statusCode => {
  apiMock.mockRejectedValueOnce({ statusCode }).mockResolvedValueOnce(userFor('buyer'))
  const auth = useAuthStore()
  await expect(auth.initialize()).rejects.toMatchObject({ statusCode })
  expect(auth.initialized || auth.expired).toBe(false)
  await auth.initialize()
  expect(auth.isAuthenticated).toBe(true)
  expect(apiMock.mock.calls.map(([url]) => url)).toEqual([API.auth.me, API.auth.me])
})
it('returns confirmed expiry to sign-in with the requested route', async () => {
  apiMock.mockRejectedValue(denied)
  const fullPath = '/app/manager/jobs/7?tab=files'
  await roleGuard({ path: '/app/manager/jobs/7', fullPath } as never, {} as never)
  expect(navigate).toHaveBeenCalledWith({ path: '/sign-in', query: { redirect: fullPath, expired: '1' } })
})
it('explains the wrong desk without redirecting to sign-in', async () => {
  apiMock.mockResolvedValue(userFor('buyer'))
  await roleGuard({ path: '/app/manager' } as never, {} as never)
  expect(navigate.mock.calls[0]?.[0]).toEqual({ path: '/app/buyer', query: { wrongDesk: 'manager' } })
})
it('rejects external redirect targets', () => {
  expect(resolvePostAuthRedirect({ redirect: '//example.org', dashboardRole: 'client' })).toBe('/app/buyer')
})
it('sends an already signed-in user to the requested safe route, not their dashboard', () => {
  expect(resolveGuestRedirect({
    isAuthenticated: true,
    homeRoute: '/app/buyer',
    dashboardRole: 'client',
    redirect: '/app/buyer/new',
  })).toBe('/app/buyer/new')
})
it('falls back to the dashboard for unsafe or looping guest redirects', () => {
  const base = { isAuthenticated: true, homeRoute: '/app/buyer', dashboardRole: 'client' as const }
  expect(resolveGuestRedirect({ ...base, redirect: '//evil.example/app' })).toBe('/app/buyer')
  expect(resolveGuestRedirect({ ...base, redirect: '/sign-in' })).toBe('/app/buyer')
  expect(resolveGuestRedirect({ ...base, redirect: '/sign-up?role=printer' })).toBe('/app/buyer')
  expect(resolveGuestRedirect({ ...base, redirect: null })).toBe('/app/buyer')
})
it('leaves signed-out visitors on guest pages untouched', () => {
  expect(resolveGuestRedirect({
    isAuthenticated: false,
    homeRoute: '/app/buyer',
    dashboardRole: 'client',
    redirect: '/app/buyer/new',
  })).toBeNull()
})
