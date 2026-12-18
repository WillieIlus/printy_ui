import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import DesignStat from '~/components/design/Stat.vue'
import { useAttentionStore } from '~/stores/attention'
import { useCalculatorStore } from '~/stores/calculator'
import { useManagerStore } from '~/stores/manager'
import config from './fixtures/calculator-config.json'

const { routeState } = vi.hoisted(() => ({ routeState: { hash: '', query: {} as Record<string, string> } }))
mockNuxtImport('useRoute', () => () => ({
  params: {},
  query: routeState.query,
  path: '/app/manager',
  fullPath: '/app/manager',
  hash: routeState.hash,
  meta: {},
}))

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

const mounted: Array<{ unmount: () => void }> = []
afterEach(() => { while (mounted.length) mounted.pop()!.unmount() })

const WAITING_QUOTE = {
  id: 41,
  reference: 'QR-20261217-0041',
  quote_request_reference: 'QR-20261217-0041',
  quote_reference: null,
  product: 'business_card',
  status: 'submitted',
  raw_status: 'submitted',
  status_label: 'Waiting for quote',
  customer_name: 'Wanjiku',
  shop_name: '',
  assigned_manager_name: 'Manager',
  request_snapshot: {},
  latest_response: null,
  created_at: '2026-12-17T08:00:00Z',
  updated_at: '2026-12-17T08:00:00Z',
  managed_job: null,
  unread: true,
  next_step: {
    owner_role: 'manager',
    is_mine: true,
    next_action: { key: 'prepare_quote', label: 'Prepare and send the quote', target: null },
    due_at: null,
    waiting_since: '2026-12-17T08:00:00Z',
    overdue_level: 'none',
  },
}

const OPEN_JOB = {
  id: 52,
  reference: 'MJ-20261217-0052',
  job_reference: 'MJ-20261217-0052',
  quote_request_id: 41,
  quote_id: 9,
  quote_request_reference: 'QR-20261217-0041',
  quote_reference: 'Q-9',
  tracking_reference: 'QR-20261217-0041',
  code: 'QR-20261217-0041',
  title: 'Business cards',
  status: 'in_production',
  payment_status: 'confirmed',
  payment_confirmed: true,
  assignment_status: 'assigned',
  requested_deadline: null,
  updated_at: '2026-12-17T08:10:00Z',
  artwork_uploaded: true,
  artwork_required: false,
  artwork_missing: false,
  can_dispatch: false,
  artwork_status_label: 'Artwork approved',
  artwork_reminder_sent: false,
  artwork_confirmation: { state: 'not_required' },
  pricing: { client_total: '1500.00' },
  client_name: 'Wanjiku',
  section: 'in_progress',
  section_label: 'In progress',
  needs_attention: true,
  muted: false,
  unread: true,
  next_step: {
    owner_role: 'manager',
    is_mine: true,
    next_action: { key: 'coordinate_delivery', label: 'Coordinate delivery', target: null },
    due_at: null,
    waiting_since: '2026-12-17T08:10:00Z',
    overdue_level: 'none',
  },
}

let attentionCounts = { total: 0, jobs: 0, quotes: 0 }

beforeEach(() => {
  routeState.hash = ''
  routeState.query = {}
  attentionCounts = { total: 0, jobs: 0, quotes: 0 }
  useAttentionStore().$reset()
  useManagerStore().$reset()
  useCalculatorStore().$reset()
  apiMock.mockReset()
  apiMock.mockImplementation(async (url: string) => {
    if (url === '/me/attention/') return attentionCounts
    if (url === '/manager-money/summary/') {
      return {
        range: '30d',
        totals: { earnings_released: '1000.00', earnings_held_in_escrow: '500.00', fees_paid: '50.00', job_count: 2 },
        by_source: { own_client: { job_count: 1 }, printy_sourced: { job_count: 1 } },
      }
    }
    if (url === '/dashboard/partner/quotes/') return { results: [WAITING_QUOTE] }
    if (url === '/dashboard/partner/jobs/') return { results: [OPEN_JOB] }
    if (url === '/dashboard/partner/clients/') return { results: [{ name: 'Wanjiku', phone: '254712345678' }] }
    if (url === '/dashboard/partner/profile/') return { default_markup_rate: 0.7, default_markup_pct: 70 }
    if (url === '/calculator/config/') return config
    if (url === '/dashboard/partner/quotes/41/') return { quote: { ...WAITING_QUOTE, unread: false } }
    if (url === '/dashboard/partner/jobs/52/') return { job: { ...OPEN_JOB, unread: false } }
    return {}
  })
})

describe('manager desk summary cards', () => {
  it('makes every summary card a link to its details', async () => {
    const Page = (await import('~/pages/app/manager/index.vue')).default
    const wrapper = await mountSuspended(Page, {
      global: {
        stubs: {
          CalculatorFields: true,
          PricePanel: true,
          SpeedOptions: true,
          ManagerQuoteSendPanel: true,
          SendToClientSheet: true,
        },
      },
    })
    mounted.push(wrapper)
    await flushPromises()

    const href = (testId: string) => wrapper.find(`[data-testid="${testId}"]`).attributes('href')
    expect(href('manager-stat-waiting-quotes')).toBe('/app/manager/quotes?filter=Unresponded')
    expect(href('manager-stat-jobs-in-progress')).toBe('/app/manager/jobs')
    expect(href('manager-stat-clients')).toBe('/app/manager/clients')
    expect(href('manager-stat-default-earnings')).toBe('/app/manager/setup#default-earnings')
    expect(href('manager-money-released')).toBe('/app/manager/jobs?filter=Completed')
    expect(href('manager-money-held-in-escrow')).toBe('/app/manager/jobs')
    expect(href('manager-money-fees-paid')).toBe('/app/manager/jobs?filter=Completed')
    expect(wrapper.findAll('[data-testid="manager-summary-cards"] a')).toHaveLength(4)
    expect(wrapper.findAll('[data-testid="manager-money-cards"] a')).toHaveLength(3)
  })

  it('shows New badges on untouched cards and clears them on touch with the read persisted', async () => {
    const Page = (await import('~/pages/app/manager/index.vue')).default
    const wrapper = await mountSuspended(Page, {
      global: {
        stubs: {
          CalculatorFields: true,
          PricePanel: true,
          SpeedOptions: true,
          ManagerQuoteSendPanel: true,
          SendToClientSheet: true,
        },
      },
    })
    mounted.push(wrapper)
    await flushPromises()

    expect(wrapper.findAll('[data-testid="ticket-unread"]')).toHaveLength(2)
    const quoteCard = wrapper.findAll('[data-testid="job-ticket"]').find(card => card.text().includes('QR-20261217-0041'))
    expect(quoteCard).toBeTruthy()
    await quoteCard!.trigger('click')
    await flushPromises()
    expect(useManagerStore().quotes[0]!.unread).toBe(false)
    expect(wrapper.findAll('[data-testid="ticket-unread"]')).toHaveLength(1)
    expect(apiMock.mock.calls.some(([url]) => url === '/dashboard/partner/quotes/41/')).toBe(true)
  })

  it('badges Waiting quotes and Jobs in progress from the server attention split', async () => {
    attentionCounts = { total: 5, jobs: 2, quotes: 3 }
    const Page = (await import('~/pages/app/manager/index.vue')).default
    const wrapper = await mountSuspended(Page, {
      global: {
        stubs: {
          CalculatorFields: true,
          PricePanel: true,
          SpeedOptions: true,
          ManagerQuoteSendPanel: true,
          SendToClientSheet: true,
        },
      },
    })
    mounted.push(wrapper)
    await flushPromises()

    const waiting = wrapper.find('[data-testid="manager-stat-waiting-quotes"]')
    const jobs = wrapper.find('[data-testid="manager-stat-jobs-in-progress"]')
    expect(waiting.find('[data-testid="attention-dot"]').text()).toBe('3')
    expect(waiting.find('[data-testid="attention-dot"]').attributes('aria-label')).toBe('Needs your action: Waiting quotes')
    expect(jobs.find('[data-testid="attention-dot"]').text()).toBe('2')
    expect(jobs.find('[data-testid="attention-dot"]').attributes('aria-label')).toBe('Needs your action: Jobs in progress')
  })
})

describe('summary stat card component', () => {
  it('renders a link with an affordance when a destination is given', async () => {
    const wrapper = await mountSuspended(DesignStat, {
      props: { label: 'Needs you', value: '3', to: '/app/printer?view=needs' },
    })
    mounted.push(wrapper)
    const link = wrapper.find('a')
    expect(link.attributes('href')).toBe('/app/printer?view=needs')
    expect(link.attributes('aria-label')).toBe('Open Needs you')
    expect(wrapper.find('svg').exists()).toBe(true)
  })
})
