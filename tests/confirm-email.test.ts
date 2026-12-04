/**
 * Item 2 — /auth/confirm-email?key=… said "missing its key" and never called
 * the confirm API (QA BUG-001).
 *
 * The page is prerendered (nuxt.config routeRules). While Nuxt hydrates a
 * prerendered page, useRoute() reflects the payload path (no query) and the
 * real URL is applied only after suspense resolves. The tests reproduce that
 * state: route.query starts empty while window.location carries the key.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { FetchError } from 'ofetch'
import { nextTick, reactive } from 'vue'
import { readLinkParam } from '~/shared/link-params'

const { routeState, apiMock } = vi.hoisted(() => ({
  routeState: { query: {} as Record<string, unknown>, params: { page: 'confirm-email' } as Record<string, unknown> },
  apiMock: vi.fn(),
}))

const route = reactive({
  path: '/auth/confirm-email',
  fullPath: '/auth/confirm-email',
  name: 'auth-page',
  hash: '',
  meta: {},
  matched: [],
  redirectedFrom: undefined,
  get params() { return routeState.params },
  query: {} as Record<string, unknown>,
})

mockNuxtImport('useRoute', () => () => route)
mockNuxtImport('useApi', () => () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }))

function apiError(status: number, data: Record<string, unknown>) {
  const error = new FetchError(String(data.detail ?? 'error'))
  Object.assign(error, { status, statusCode: status, data })
  return error
}

function confirmCalls() {
  return apiMock.mock.calls.filter(([url]) => url === '/auth/confirm-email/')
}

async function mountConfirm({ routeQuery = {}, browserUrl }: { routeQuery?: Record<string, unknown>, browserUrl: string }) {
  window.history.replaceState({}, '', browserUrl)
  route.query = routeQuery
  const Page = (await import('~/pages/auth/[page].vue')).default
  const wrapper = await mountSuspended(Page)
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  apiMock.mockReset()
  // Anything other than the confirm endpoint (session bootstrap) is "signed out".
  apiMock.mockImplementation(async () => { throw apiError(401, { detail: 'Not authenticated.' }) })
})

afterEach(() => {
  window.history.replaceState({}, '', '/')
})

describe('confirm-email page', () => {
  it('calls the confirm endpoint with the key while the prerendered route has no query yet', async () => {
    apiMock.mockImplementation(async (url: string) => {
      if (url === '/auth/confirm-email/') return { detail: 'Email confirmed successfully.', verified: true, already_verified: false }
      throw apiError(401, { detail: 'Not authenticated.' })
    })
    const wrapper = await mountConfirm({ browserUrl: '/auth/confirm-email?key=abc123&email=a%40b.co' })

    expect(confirmCalls()).toHaveLength(1)
    expect(confirmCalls()[0]![1]).toMatchObject({ method: 'POST', body: { key: 'abc123' } })
    expect(wrapper.text()).toContain('Email confirmed.')
    expect(wrapper.text()).not.toContain('missing its key')
  })

  it('confirms once when the key only arrives after hydration (deferred route)', async () => {
    apiMock.mockImplementation(async (url: string) => {
      if (url === '/auth/confirm-email/') return { detail: 'Email confirmed successfully.', verified: true }
      throw apiError(401, { detail: 'Not authenticated.' })
    })
    // Browser URL without key at mount (e.g. hash-stripped), route catches up later.
    const wrapper = await mountConfirm({ browserUrl: '/auth/confirm-email' })
    route.query = { key: 'abc123' }
    await nextTick()
    await flushPromises()

    expect(confirmCalls()).toHaveLength(1)
    expect(confirmCalls()[0]![1]).toMatchObject({ body: { key: 'abc123' } })
    expect(wrapper.text()).toContain('Email confirmed.')
  })

  it('does not double-submit when both the browser URL and the late route carry the key', async () => {
    apiMock.mockImplementation(async (url: string) => {
      if (url === '/auth/confirm-email/') return { detail: 'ok', verified: true }
      throw apiError(401, {})
    })
    await mountConfirm({ browserUrl: '/auth/confirm-email?key=abc123' })
    route.query = { key: 'abc123' }
    await nextTick()
    await flushPromises()
    expect(confirmCalls()).toHaveLength(1)
  })

  it('shows the invalid-link message from the API', async () => {
    apiMock.mockImplementation(async (url: string) => {
      if (url === '/auth/confirm-email/') throw apiError(400, { detail: 'This verification link is invalid.', code: 'TOKEN_INVALID' })
      throw apiError(401, {})
    })
    const wrapper = await mountConfirm({ browserUrl: '/auth/confirm-email?key=bad-key' })
    expect(confirmCalls()[0]![1]).toMatchObject({ body: { key: 'bad-key' } })
    expect(wrapper.text()).toContain('This verification link is invalid.')
    expect(wrapper.text()).toContain('Resend confirmation email')
  })

  it('shows the expired-link message from the API', async () => {
    apiMock.mockImplementation(async (url: string) => {
      if (url === '/auth/confirm-email/') throw apiError(400, { detail: 'This verification link has expired. Request a new one.', code: 'TOKEN_EXPIRED' })
      throw apiError(401, {})
    })
    const wrapper = await mountConfirm({ browserUrl: '/auth/confirm-email?key=old-key' })
    expect(wrapper.text()).toContain('This verification link has expired. Request a new one.')
  })

  it('tells an already-verified user so', async () => {
    apiMock.mockImplementation(async (url: string) => {
      if (url === '/auth/confirm-email/') return { detail: 'This email is already verified.', verified: true, already_verified: true }
      throw apiError(401, {})
    })
    const wrapper = await mountConfirm({ routeQuery: { key: 'abc123' }, browserUrl: '/auth/confirm-email?key=abc123' })
    expect(wrapper.text()).toContain('This email is already verified.')
  })

  it('still reports a genuinely missing key and sends nothing', async () => {
    const wrapper = await mountConfirm({ browserUrl: '/auth/confirm-email' })
    expect(confirmCalls()).toHaveLength(0)
    expect(wrapper.text()).toContain('missing its key')
  })
})

describe('readLinkParam', () => {
  it('prefers the route query, then the browser search string', () => {
    expect(readLinkParam({ key: ' abc ' }, ['key', 'token'], '?key=zzz')).toBe('abc')
    expect(readLinkParam({}, ['key', 'token'], '?token=t1')).toBe('t1')
    expect(readLinkParam({ key: ['first', 'second'] }, ['key'])).toBe('first')
    expect(readLinkParam(null, ['key'], '')).toBe('')
  })
})
