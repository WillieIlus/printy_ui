import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import JobTicket from '~/components/job/JobTicket.vue'
import { clientLinkRoleDetailHref, qRoleDetailHref, safeAppDetailHref } from '~/shared/detail-link'
import { trackDetailTarget } from '~/shared/track-view'
import { useAuthStore } from '~/stores/auth'
import { useManagerStore } from '~/stores/manager'
import { useNotificationsStore } from '~/stores/notifications'
import type { AuthUser, JobTicketProjection } from '~/shared/types'

const { routeState, navigateMock } = vi.hoisted(() => ({
  routeState: { path: '/', query: {} as Record<string, string> },
  navigateMock: vi.fn(),
}))
mockNuxtImport('useRoute', () => () => ({
  params: {},
  query: routeState.query,
  path: routeState.path,
  fullPath: routeState.path,
  hash: '',
  meta: {},
}))
mockNuxtImport('navigateTo', () => navigateMock)

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

const mounted: Array<{ unmount: () => void }> = []
afterEach(() => { while (mounted.length) mounted.pop()!.unmount() })

beforeEach(() => {
  routeState.path = '/'
  routeState.query = {}
  navigateMock.mockReset()
  apiMock.mockReset()
  useAuthStore().$reset()
  useManagerStore().$reset()
  useNotificationsStore().$reset()
})

function buyer() {
  useAuthStore().user = {
    id: 5,
    email: 'buyer@example.test',
    name: 'Buyer',
    roles: ['buyer'],
    primary_role: 'buyer',
  } as unknown as AuthUser
  useAuthStore().initialized = true
}

function ticket(overrides: Partial<JobTicketProjection> = {}): JobTicketProjection {
  return {
    stage_count: 7,
    current_stage_key: 'production',
    stage_index: 4,
    stages: [],
    started_at: null,
    due_at: null,
    server_now: null,
    progress: { mode: 'stage', percent: 50, elapsed_seconds: null, remaining_seconds: null, overdue_seconds: 0, paused: false },
    owner: { role: 'buyer', label: 'You', is_mine: true },
    next_action: { label: 'Upload artwork', target: '/app/buyer/orders/12' },
    waiting_since: null,
    overdue_level: 'on_track',
    ...overrides,
  }
}

describe('track detail targets', () => {
  it('uses only server targets from the track payload and matches the viewer role', () => {
    const withAttention = {
      attention: {
        needs_you: true,
        primary_code: 'upload_artwork',
        reasons: [{ code: 'upload_artwork', label: 'Upload your artwork', target: '/app/buyer/orders/12' }],
      },
    }
    expect(trackDetailTarget(withAttention, 'buyer')).toBe('/app/buyer/orders/12')
    expect(trackDetailTarget({ next_step: { next_action: { target: '/app/manager/jobs/8' } } }, 'manager')).toBe('/app/manager/jobs/8')
    expect(trackDetailTarget({ ticket: { next_action: { target: '/app/printer/jobs/11' } } }, 'printer')).toBe('/app/printer/jobs/11')
    // Never guessed from the code/id and never cross-role.
    expect(trackDetailTarget({ code: 'QR-20261204-0004' }, 'buyer')).toBeNull()
    expect(trackDetailTarget({ next_step: { next_action: { target: '/app/manager/jobs/8' } } }, 'buyer')).toBeNull()
    expect(trackDetailTarget(withAttention, 'public')).toBeNull()
    expect(trackDetailTarget({ detail_url: 'https://evil.test/app' }, 'buyer')).toBeNull()
  })

  it('signed-in track page links using the server target, with no link when absent', async () => {
    buyer()
    const payload = {
      code: 'QR-20261204-0004',
      job_status: 'Assigned',
      raw_status: 'assigned',
      timeline: { current_stage: 'production', stages: [] },
      attention: {
        needs_you: true,
        primary_code: 'upload_artwork',
        reasons: [{ code: 'upload_artwork', label: 'Upload your artwork', target: '/app/buyer/orders/12' }],
      },
    }
    apiMock.mockResolvedValue(payload)
    const Track = (await import('~/components/track/TrackJob.vue')).default
    const wrapper = await mountSuspended(Track, { props: { initialCode: 'QR-20261204-0004' } })
    mounted.push(wrapper)
    await flushPromises()
    const link = wrapper.find('[data-testid="track-detail-link"]')
    expect(link.exists()).toBe(true)
    expect(link.attributes('href')).toBe('/app/buyer/orders/12')

    apiMock.mockResolvedValue({ code: 'QR-20261204-0004', job_status: 'Assigned', raw_status: 'assigned', timeline: { current_stage: 'production', stages: [] } })
    const bare = await mountSuspended(Track, { props: { initialCode: 'QR-20261204-0004' } })
    mounted.push(bare)
    await flushPromises()
    expect(bare.find('[data-testid="track-detail-link"]').exists()).toBe(false)
  })

  it('whole-card link navigates, while the expand button keeps its own action', async () => {
    const wrapper = await mountSuspended(JobTicket, {
      props: { ticket: ticket(), title: 'Job', code: 'QR-1', viewerRole: 'buyer', href: '/app/buyer/orders/12', wholeCardLink: true },
    })
    mounted.push(wrapper)
    await wrapper.find('[data-testid="job-ticket"]').trigger('click')
    await flushPromises()
    expect(navigateMock).toHaveBeenCalledWith('/app/buyer/orders/12')
    expect(wrapper.find('[data-testid="ticket-expand"]').attributes('aria-expanded')).toBe('false')

    navigateMock.mockReset()
    await wrapper.find('[data-testid="ticket-expand"]').trigger('click')
    await flushPromises()
    expect(navigateMock).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="ticket-expand"]').attributes('aria-expanded')).toBe('true')
  })
})

describe('manager calculator quote cards', () => {
  it('links whole cards with quote_request_id, opens the fold for drafts, and makes Needs you tappable', async () => {
    const rows = [
      {
        id: 9,
        status: 'draft',
        quote_request_id: null,
        client_name: 'Draft client',
        client_price: '1500.00',
        spec_snapshot: { product_type: 'business_card', quantity: 100 },
        next_step: { owner_role: 'manager', is_mine: true, next_action: { key: 'send_quote', label: 'Send the quote', target: null } },
        attention: { needs_you: true, primary_code: 'send_quote', reasons: [{ code: 'send_quote', label: 'Send the quote', target: null }] },
      },
      {
        id: 10,
        status: 'sent',
        quote_request_id: 55,
        client_name: 'Linked client',
        client_price: '2000.00',
        spec_snapshot: { product_type: 'flyer', quantity: 50 },
        next_step: { owner_role: 'buyer', is_mine: false, next_action: { key: 'review_quote', label: 'Waiting on the client', target: null } },
        attention: { needs_you: false, primary_code: null, reasons: [] },
      },
    ]
    apiMock.mockImplementation(async (url: string) => {
      if (url === '/dashboard/partner/quotes/') return { results: [] }
      if (url === '/manager-quotes/') return { results: rows }
      if (url === '/manager-quotes/10/resend/') return { id: 10, status: 'sent' }
      return { results: [] }
    })
    routeState.path = '/app/manager/quotes'
    routeState.query = {}
    const Page = (await import('~/pages/app/manager/quotes/index.vue')).default
    const wrapper = await mountSuspended(Page)
    mounted.push(wrapper)
    await flushPromises()

    const cards = wrapper.findAll('[data-testid="calc-quote-row"]')
    expect(cards).toHaveLength(2)
    // Draft row has no detail request; its whole card opens the calculator fold.
    expect(cards[0]!.attributes('href')).toBeUndefined()
    await cards[0]!.trigger('click')
    await flushPromises()
    expect(navigateMock).toHaveBeenCalledWith('/app/manager#manager-calculator')

    // Needs you badge is a real link to the calculator fold even without a request target.
    const badge = cards[0]!.find('[data-testid="status-badge"]')
    expect(badge.exists()).toBe(true)
    expect(badge.attributes('href')).toBe('/app/manager#manager-calculator')

    // Linked row's whole card is an anchor to the role detail.
    expect(cards[1]!.element.tagName.toLowerCase()).toBe('a')
    expect(cards[1]!.attributes('href')).toBe('/app/manager/quotes/55')

    // Inner button keeps its own action and does not trigger navigation.
    navigateMock.mockReset()
    await cards[1]!.find('[data-testid="calc-resend"]').trigger('click')
    await flushPromises()
    expect(navigateMock).not.toHaveBeenCalled()
    expect(apiMock.mock.calls.some(([url]) => url === '/manager-quotes/10/resend/')).toBe(true)
  })
})

describe('notifications open target and mark read', () => {
  it('clicking an item marks it read and navigates to its role detail target_url', async () => {
    buyer()
    routeState.path = '/notifications'
    const notification = {
      id: 31,
      notification_type: 'job_status_updated',
      template_key: 'ready',
      priority: 'action_required',
      title: 'Job ready',
      body: [],
      message: 'Your job is ready',
      is_read: false,
      read_at: null,
      created_at: '2026-12-18T09:00:00Z',
      target_url: '/app/buyer/orders/12',
      action_url: '/app/buyer/orders/12',
      action_label: 'Open job',
    }
    apiMock.mockImplementation(async (url: string, options?: { method?: string }) => {
      if (url === '/me/notifications/feed/') return { results: [notification], next: null }
      if (url === '/me/notifications/unread-count/') return { count: 1 }
      if (url === '/me/notifications/31/mark-read/' && options?.method === 'PATCH') return { status: 'ok' }
      if (url === '/me/attention/') return { total: 1, jobs: 1, quotes: 0 }
      return {}
    })
    const Page = (await import('~/pages/notifications.vue')).default
    const wrapper = await mountSuspended(Page)
    mounted.push(wrapper)
    await flushPromises()
    const item = wrapper.find('[data-testid="notification-item"]')
    expect(item.exists()).toBe(true)
    await item.trigger('click')
    await flushPromises()
    expect(apiMock.mock.calls.some(([url, opts]) => url === '/me/notifications/31/mark-read/' && opts?.method === 'PATCH')).toBe(true)
    expect(useNotificationsStore().items[0]!.is_read).toBe(true)
    expect(navigateMock).toHaveBeenCalledWith('/app/buyer/orders/12')
  })
})

describe('public q and client-link role detail links', () => {
  it('uses payload targets or ids for the signed-in role and rejects external links', () => {
    expect(safeAppDetailHref('/app/buyer/orders/7')).toBe('/app/buyer/orders/7')
    expect(safeAppDetailHref('https://evil.test/app')).toBeNull()
    expect(safeAppDetailHref('//evil.test/app')).toBeNull()
    expect(qRoleDetailHref({ quote_request_id: 7 }, 'client')).toBe('/app/buyer/orders/7?type=request')
    expect(qRoleDetailHref({ quote_request_id: 7 }, 'partner')).toBe('/app/manager/quotes/7')
    expect(qRoleDetailHref({ detail_url: '/app/buyer/orders/9' }, 'client')).toBe('/app/buyer/orders/9')
    expect(qRoleDetailHref({ quote_request_id: null }, 'client')).toBeNull()
    expect(clientLinkRoleDetailHref({ managed_job_id: 12 }, 'client')).toBe('/app/buyer/orders/12')
    expect(clientLinkRoleDetailHref({ detail_url: '/app/buyer/orders/12' }, 'client')).toBe('/app/buyer/orders/12')
    expect(clientLinkRoleDetailHref({ code: 'QR-1', quote_reference: 'QR-1' }, 'client')).toBeNull()
  })

  it('signed-in buyer on /q/token gets an in-page link to the buyer quote detail', async () => {
    buyer()
    const payload = {
      state: 'ok',
      quote_id: 42,
      quote_request_id: 7,
      reference: 'Q-42',
      manager_name: 'Mary Manager',
      manager_verified: true,
      items: [{ product_name: 'Business cards', quantity: 250 }],
      price: { amount: '1500.00', currency: 'KES' },
      ready_label: 'Ready in 2 days',
      expires_at: '2099-12-15T09:00:00Z',
      job_code: '',
      payment_id: null,
      payment_status: '',
      artwork_block_reason: '',
    }
    apiMock.mockResolvedValue(payload)
    const Page = (await import('~/pages/q/[token].vue')).default
    const wrapper = await mountSuspended(Page, { route: '/q/tok123' })
    mounted.push(wrapper)
    await flushPromises()
    const link = wrapper.find('[data-testid="q-open-detail"]')
    expect(link.exists()).toBe(true)
    expect(link.attributes('href')).toBe('/app/buyer/orders/7?type=request')
  })
})
