import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import ManagerQuoteSendPanel from '~/components/manager/ManagerQuoteSendPanel.vue'
import SendToClientSheet from '~/components/manager/SendToClientSheet.vue'
import { useAuthStore } from '~/stores/auth'
import { useCalculatorStore } from '~/stores/calculator'
import { useManagerStore } from '~/stores/manager'

const { routeState } = vi.hoisted(() => ({ routeState: { path: '/app/manager' } }))
mockNuxtImport('useRoute', () => () => ({ params: { slug: '2' }, query: {}, path: routeState.path, fullPath: routeState.path, meta: {} }))

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({
    api: apiMock,
    publicApi: apiMock,
    publicApiNoAuth: apiMock,
    getMediaUrl: (path: string | null) => path || '',
  }),
}))

const mounted: Array<{ unmount: () => void }> = []
afterEach(() => { while (mounted.length) mounted.pop()!.unmount() })

const PENDING_PROFILE = {
  default_markup_rate: '0.5000',
  manager_verified: false,
  verification_status: 'pending',
  markup_min_pct: 5,
  markup_max_pct: 100,
}

const SPEC = { product_type: 'business_card', quantity: 100, finished_size: '85x55mm' }

beforeEach(() => {
  routeState.path = '/app/manager'
  apiMock.mockReset()
  apiMock.mockImplementation(async (url: string, options?: { method?: string }) => {
    if (url === '/dashboard/partner/profile/') {
      return options?.method === 'PATCH' ? PENDING_PROFILE : PENDING_PROFILE
    }
    if (url === '/dashboard/partner/quotes/2/') {
      return {
        quote: {
          id: 2, reference: 'QR-2', product: 'business_card', status: 'sent', raw_status: 'submitted', status_label: 'Sent',
          latest_response: null, managed_job: null, artwork: null, client_name: 'Zawadi', on_behalf_of_user_id: null,
        },
      }
    }
    if (url === '/dashboard/manager/quote-requests/2/prefill/') {
      return {
        quote_request_id: 2, product_type: 'business_card', product_variant: '', quantity: 100,
        size: { label: '85x55mm' }, paper: { gsm: 300, type: 'matt', tier: '' }, print: { sides: 'SIMPLEX', color_mode: 'COLOR' },
        finishing: [], turnaround: '', client_notes: '', uploaded_artwork_url: '', builder_payload: {},
      }
    }
    if (url === '/dashboard/partner/quotes/2/shop-options/') return { results: [], pricing_snapshot: null }
    if (String(url).includes('manager-money/preview')) {
      return {
        ready_by: '2099-12-14T09:00:00Z', ready_label: 'Mon 14 Dec, 12:00', printer_price: '1000.00',
        markup: '500.00', client_price: '1500.00', printy_fee: '0.00', manager_earnings: '500.00',
        fee_waived: true, cost_lines: [],
      }
    }
    return { results: [] }
  })
  useManagerStore().$reset()
  useCalculatorStore().$reset()
  useAuthStore().$reset()
})

function patchCalculator() {
  const calculator = useCalculatorStore()
  ;(calculator as unknown as { $patch: (v: Record<string, unknown>) => void }).$patch({
    spec: SPEC,
    previewSpec: SPEC,
    configStatus: 'ready',
    preview: { can_calculate: true, display_price_text: 'KES 1,500', market_range: { median: '1500' }, speed_options: [] },
  })
}

describe('pending verification manager UI', () => {
  it('the manager store exposes the pending state from the server profile', () => {
    const manager = useManagerStore()
    manager.profile = { manager_verified: true, verification_status: 'verified' }
    expect(manager.isUnverified).toBe(false)
    manager.profile = PENDING_PROFILE
    expect(manager.isUnverified).toBe(true)
    manager.profile = {}
    expect(manager.isUnverified).toBe(false)
  })

  it('shows the Pending verification banner on the manager desk', async () => {
    const auth = useAuthStore()
    auth.user = { id: 7, email: 'manager@example.com', name: 'Pending Manager', roles: ['manager'], primary_role: 'manager', is_email_verified: true } as never
    auth.initialized = true
    const manager = useManagerStore()
    manager.profile = PENDING_PROFILE
    const Shell = (await import('~/components/layout/WorkspaceShell.vue')).default
    routeState.path = '/app/manager'
    const wrapper = await mountSuspended(Shell, { props: { role: 'manager' }, slots: { default: () => 'page body' } })
    mounted.push(wrapper)
    await flushPromises()
    const banner = wrapper.find('[data-testid="pending-verification-banner"]')
    expect(banner.exists()).toBe(true)
    expect(banner.text()).toContain('Pending verification')
    expect(banner.text()).toContain('pending verification')
  })

  it('disables the calculator send panel and shows the pending message', async () => {
    patchCalculator()
    const manager = useManagerStore()
    manager.profile = PENDING_PROFILE
    manager.defaultMarkupRate = 0.5
    const wrapper = await mountSuspended(ManagerQuoteSendPanel)
    mounted.push(wrapper)
    await flushPromises()
    const button = wrapper.find('[data-testid="send-open"]')
    expect(button.attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="send-pending-verification"]').text()).toBe('Your account is pending verification.')
    expect(wrapper.find('[data-testid="send-form"]').exists()).toBe(false)
  })

  it('disables the send sheet entry point and shows the pending message', async () => {
    patchCalculator()
    const manager = useManagerStore()
    manager.profile = PENDING_PROFILE
    manager.defaultMarkupRate = 0.5
    const wrapper = await mountSuspended(SendToClientSheet)
    mounted.push(wrapper)
    await flushPromises()
    const button = wrapper.find('[data-testid="send-to-client-open"]')
    expect(button.attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="send-sheet-pending-verification"]').text()).toBe('Your account is pending verification.')
  })

  it('disables prepare/send/resend on the quote page with the pending message', async () => {
    const manager = useManagerStore()
    manager.profile = PENDING_PROFILE
    const Page = (await import('~/pages/app/manager/quotes/[slug].vue')).default
    const wrapper = await mountSuspended(Page)
    mounted.push(wrapper)
    await flushPromises()
    expect(wrapper.find('[data-testid="quote-pending-verification"]').text()).toContain('Pending verification')
    expect(wrapper.find('[data-testid="prepare-quote"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="send-quote"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="send-reason"]').text()).toBe('Your account is pending verification.')
  })
})
