/**
 * /q/[token] public quote page: first-touch traffic capture, countdown,
 * auth hand-off links, and the five page states rendered without any
 * manager/client contact details.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import QTokenPage from '~/pages/q/[token].vue'
import {
  TRAFFIC_STORAGE_KEY,
  countdownLabel,
  mergeTrafficSource,
  parseTrafficQuery,
  qSignInHref,
  qSignUpHref,
  qUpdatedHref,
  trafficQueryParams,
} from '~/shared/q-quote'

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

const mounted: Array<{ unmount: () => void }> = []
afterEach(() => { while (mounted.length) mounted.pop()!.unmount() })
beforeEach(() => {
  apiMock.mockReset()
  localStorage.clear()
})

const OK_PAYLOAD = {
  state: 'ok',
  quote_id: 42,
  quote_request_id: 7,
  reference: 'Q-42',
  manager_name: 'Mary Manager',
  manager_verified: true,
  items: [{ product_name: 'Business cards', quantity: 250, size_label: '85x55mm' }],
  price: { amount: '1500.00', currency: 'KES' },
  ready_at: '2026-12-12T09:00:00Z',
  ready_label: 'Ready in 2 days',
  expires_at: '2026-12-15T09:00:00Z',
  job_code: '',
  payment_id: null,
  payment_status: '',
  artwork_block_reason: '',
}

describe('traffic capture (first touch wins)', () => {
  it('parses utm params and the referrer alias from the URL', () => {
    expect(parseTrafficQuery({ utm_source: 'google', utm_medium: ['cpc'], other: 'x' })).toEqual({
      utm_source: 'google',
      utm_medium: 'cpc',
    })
    expect(parseTrafficQuery({ referrer: 'https://google.com/' })).toEqual({
      first_visit_referrer: 'https://google.com/',
    })
  })

  it('stored values win over a later visit, blanks fill in', () => {
    const merged = mergeTrafficSource(
      { utm_source: 'google', first_visit_referrer: 'https://google.com/' },
      { utm_source: 'bing', utm_campaign: 'spring', first_visit_referrer: 'https://bing.com/' },
    )
    expect(merged).toEqual({
      utm_source: 'google',
      utm_campaign: 'spring',
      first_visit_referrer: 'https://google.com/',
    })
    expect(trafficQueryParams(merged)).toEqual({
      utm_source: 'google',
      utm_campaign: 'spring',
      first_visit_referrer: 'https://google.com/',
    })
  })
})

describe('countdown and auth links', () => {
  const now = Date.parse('2026-12-10T09:00:00Z')

  it('labels days, hours and minutes, and expiry', () => {
    expect(countdownLabel('2026-12-12T09:00:00Z', now)).toBe('Expires in 2 days')
    expect(countdownLabel('2026-12-10T14:00:00Z', now)).toBe('Expires in 5h 0m')
    expect(countdownLabel('2026-12-10T09:12:00Z', now)).toBe('Expires in 0h 12m')
    expect(countdownLabel('2026-12-10T08:00:00Z', now)).toBe('Expired')
    expect(countdownLabel(null, now)).toBeNull()
  })

  it('auth links carry only the safe /q redirect, encoded', () => {
    expect(qSignInHref('tok123')).toBe('/sign-in?redirect=%2Fq%2Ftok123')
    expect(qSignUpHref('tok123')).toBe('/sign-up?role=buyer&redirect=%2Fq%2Ftok123')
  })

  it('updated link keeps captured traffic params', () => {
    expect(qUpdatedHref('newtok', { utm_source: 'google' })).toBe('/q/newtok?utm_source=google')
    expect(qUpdatedHref('newtok', {})).toBe('/q/newtok')
  })
})

async function mountQ(route: string) {
  const wrapper = await mountSuspended(QTokenPage, { route })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

describe('/q/[token] page states', () => {
  it('ok: manager + verified badge, spec, price, ready-by, trust lines, no contact', async () => {
    apiMock.mockResolvedValue(OK_PAYLOAD)
    const wrapper = await mountQ('/q/tok123?utm_source=google')

    expect(wrapper.find('[data-testid="q-manager"]').text()).toContain('Mary Manager')
    expect(wrapper.find('[data-testid="q-manager"]').text()).toContain('Verified')
    expect(wrapper.find('[data-testid="q-price"]').text()).toContain('1,500')
    expect(wrapper.find('[data-testid="q-ready"]').text()).toContain('Ready in 2 days')
    expect(wrapper.find('[data-testid="q-item"]').text()).toContain('Business cards')
    expect(wrapper.text()).toContain('Your payment is held until delivery')
    expect(wrapper.text()).toContain('Track your job with a code')
    expect(wrapper.find('[data-testid="q-accept-off"]').exists()).toBe(true)

    const html = wrapper.html().toLowerCase()
    expect(html).not.toContain('mwangi')
    expect(html).not.toContain('@')

    // UTM captured first-touch into storage and forwarded to the API.
    const stored = JSON.parse(localStorage.getItem(TRAFFIC_STORAGE_KEY) || '{}')
    expect(stored.utm_source).toBe('google')
    const call = apiMock.mock.calls.find(([url]) => String(url).includes('/q/tok123'))
    expect(call?.[1]?.query).toMatchObject({ utm_source: 'google' })
  })

  it('expired: shows the expired state and no accept button', async () => {
    apiMock.mockResolvedValue({ ...OK_PAYLOAD, state: 'expired' })
    const wrapper = await mountQ('/q/tok123')
    expect(wrapper.find('[data-testid="q-expired"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="q-accept-off"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="q-accept"]').exists()).toBe(false)
  })

  it('updated: links to the new version with traffic params kept', async () => {
    apiMock.mockResolvedValue({ ...OK_PAYLOAD, state: 'updated', new_token: 'newtok9' })
    const wrapper = await mountQ('/q/tok123?utm_source=google')
    const link = wrapper.find('[data-testid="q-new-version"]')
    expect(link.exists()).toBe(true)
    expect(link.attributes('href')).toContain('/q/newtok9')
    expect(link.attributes('href')).toContain('utm_source=google')
  })

  it('invalid link: generic message only', async () => {
    apiMock.mockRejectedValue(Object.assign(new Error('Not found'), {
      statusCode: 404,
      data: { state: 'invalid', detail: 'This link is not valid.' },
    }))
    const wrapper = await mountQ('/q/nope')
    expect(wrapper.find('[data-testid="q-invalid"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('This link is not valid')
  })

  it('paid: shows paid state and a track-your-job link with the job code', async () => {
    apiMock.mockResolvedValue({ ...OK_PAYLOAD, state: 'paid', job_code: 'QR-20261204-0005' })
    const wrapper = await mountQ('/q/tok123')
    expect(wrapper.find('[data-testid="q-accepted"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="q-accepted"]').text()).toContain('paid')
    const track = wrapper.find('[data-testid="q-track"]')
    expect(track.exists()).toBe(true)
    expect(track.attributes('href')).toContain('/track/QR-20261204-0005')
  })

  it('calculator kind: authenticated accept loads the open payment for paying', async () => {
    const auth = useAuthStore()
    ;(auth as unknown as { $patch: (v: Record<string, unknown>) => void }).$patch({
      user: { id: 99, email: 'buyer@example.test', name: 'Buyer', role: 'client' },
    })
    let loads = 0
    apiMock.mockImplementation(async (url: string, opts?: { method?: string; auth?: boolean }) => {
      if (opts?.method === 'POST') return { state: 'accepted', payment_id: 55 }
      loads += 1
      return loads === 1
        ? { ...OK_PAYLOAD, kind: 'calculator' }
        : { ...OK_PAYLOAD, kind: 'calculator', state: 'accepted', payment_id: 55, payment_status: 'pending' }
    })
    const wrapper = await mountQ('/q/calc-token-1')
    await wrapper.find('[data-testid="q-accept"]').trigger('click')
    await flushPromises()
    const acceptCall = apiMock.mock.calls.find(([url]) => String(url).includes('/q/calc-token-1/accept/'))
    expect(acceptCall).toBeTruthy()
    expect(wrapper.find('[data-testid="q-accepted"]').exists()).toBe(true)
    // Signed in, the reload must carry the session (no auth:false) so the
    // server returns the client's payment and the pay panel can render.
    const loadsCalls = apiMock.mock.calls.filter(([url, opts]) => String(url).includes('/q/calc-token-1') && !opts?.method)
    expect(loadsCalls.every(([, opts]) => opts?.auth !== false)).toBe(true)
    expect(wrapper.find('[data-testid="pay-panel"]').exists()).toBe(true)
  })

  it('network error: retry affordance instead of a blank page', async () => {
    apiMock.mockRejectedValue(new Error('offline'))
    const wrapper = await mountQ('/q/tok123')
    expect(wrapper.find('[data-testid="q-invalid"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Try again')
  })
})

describe('P11 public manager identity', () => {
  it('shows a historical author name without a verification badge', async () => {
    apiMock.mockResolvedValue({ ...OK_PAYLOAD, manager_name: 'Test Studio', manager_verified: false })
    const page = await mountQ('/q/tok123')
    expect(page.get('[data-testid="q-manager"]').text()).toBe('Test Studio')
  })

  it('suppresses contact details supplied in place of a name', async () => {
    apiMock.mockResolvedValue({ ...OK_PAYLOAD, manager_name: 'private@example.test' })
    const page = await mountQ('/q/tok123')
    expect(page.text()).not.toContain('private@example.test')
    expect(page.find('[data-testid="q-manager"]').exists()).toBe(false)
  })

  it('does not show a badge for an unassigned request', async () => {
    apiMock.mockResolvedValue({ ...OK_PAYLOAD, manager_name: '', manager_verified: false })
    const page = await mountQ('/q/tok123')
    expect(page.find('[data-testid="q-manager"]').exists()).toBe(false)
    expect(page.get('[data-testid="q-quote-card"]').text()).not.toContain('Verified')
  })
})
