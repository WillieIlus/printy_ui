import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { useAuthStore } from '~/stores/auth'
import { useAdminStore } from '~/stores/admin'
import AdminVerificationActions from '~/components/admin/VerificationActions.vue'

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

const USER = {
  id: 7,
  name: 'Amina Buyer',
  email: 'amina@example.com',
  phone: '0700000001',
  role: 'client',
  role_label: 'Client',
  is_active: true,
  verification_status: null,
  city: 'Nairobi',
  date_joined: '2026-11-02T09:00:00Z',
  last_login: null,
}

function notFound() {
  return Object.assign(new Error('Not found'), { statusCode: 404, data: { detail: 'Not found.' } })
}

beforeEach(() => {
  apiMock.mockReset()
  apiMock.mockImplementation(async (url: string) => {
    if (url === '/admin/users/') {
      return {
        count: 21,
        page: 1,
        page_size: 20,
        total_pages: 2,
        results: [USER],
        next: '/api/admin/users/?page=2',
        previous: null,
      }
    }
    if (url === '/admin/users/7/') {
      return {
        ...USER,
        username: 'amina',
        primary_role: 'client',
        roles: ['client'],
        is_email_verified: true,
        is_phone_verified: false,
        is_staff: false,
        is_superuser: false,
        is_system_account: false,
        partner_profile_enabled: false,
        preferred_language: 'en',
        profile: { manager_verified: false, broker_profile_active: true, bio: '', address: '', city: 'Nairobi', manager_speciality: '' },
        capabilities: { can_access_client_dashboard: true },
        shops: [],
        quote_requests: [],
        quotes: [],
        managed_jobs: [],
        payments: [],
        payouts: [],
        can_toggle_broker_active: false,
        audit_history: [],
      }
    }
    if (url.startsWith('/admin/users/999')) throw notFound()
    return { results: [], count: 0, total_pages: 1 }
  })
  useAuthStore().$reset()
  useAdminStore().$reset()
  const auth = useAuthStore()
  auth.user = { id: 1, email: 'admin@printy.test', name: 'Platform Admin', role: 'super_admin', roles: ['super_admin'] } as never
  auth.activeRole = 'super_admin'
  auth.initialized = true
})

describe('admin desk routes', () => {
  it('registers list and detail routes for every dashboard resource', () => {
    const router = useNuxtApp().$router
    const paths = [
      '/app/admin',
      '/app/admin/users',
      '/app/admin/users/7',
      '/app/admin/shops',
      '/app/admin/shops/3',
      '/app/admin/quote-requests',
      '/app/admin/quote-requests/12',
      '/app/admin/quotes',
      '/app/admin/quotes/5',
      '/app/admin/jobs',
      '/app/admin/jobs/4',
      '/app/admin/payments',
      '/app/admin/payments/9',
      '/app/admin/payouts',
      '/app/admin/payouts/2',
      '/app/admin/disputes',
      '/app/admin/disputes/4',
      '/app/admin/custody',
      '/app/admin/managers',
      '/app/admin/managers/8',
      '/app/admin/printers',
      '/app/admin/printers/3',
    ]
    for (const path of paths) {
      expect(router.resolve(path).matched.length, `${path} should resolve`).toBeGreaterThan(0)
    }
  })

  it('makes every dashboard card a link to its filtered or unfiltered list', async () => {
    apiMock.mockImplementation(async (url: string) => {
      if (url === '/dashboard/admin/') {
        return {
          counts: { users: 11, shops: 1, calculator_drafts: 0, quote_requests: 70, quotes: 0, managed_jobs: 16, job_assignments: 0, job_files: 0, payments: 35, notifications: 0 },
          analytics: { status: 'postponed', detail: '' },
        }
      }
      if (url === '/admin/reporting/') {
        return {
          payments: { paid: 16, total: 35, paid_amount: '28278.00' },
          custody: { held_jobs: 16, held_amounts: { client_total: '28278.00' } },
          payouts: { released: 0, total: 0, released_amount: '0.00', failed: 0 },
          jobs: { total: 16, active: 6, completed: 10, disputed: 0 },
          managers: { pending: 1, total: 4 },
          printers: { pending: 0, total: 1 },
        }
      }
      return {}
    })
    const Page = (await import('~/pages/app/admin/index.vue')).default
    const wrapper = await mountSuspended(Page, { route: '/app/admin' })
    mounted.push(wrapper)
    await flushPromises()
    const hrefs = wrapper.findAll('a').map((link) => link.attributes('href') || '')
    const expected = [
      '/app/admin/users',
      '/app/admin/shops',
      '/app/admin/quote-requests',
      '/app/admin/quotes',
      '/app/admin/jobs',
      '/app/admin/payments',
      '/app/admin/payments?status=paid',
      '/app/admin/custody?status=held',
      '/app/admin/payouts?status=released',
      '/app/admin/payouts?status=failed',
      '/app/admin/jobs?status=active',
      '/app/admin/jobs?status=completed',
      '/app/admin/disputes',
      '/app/admin/managers?status=pending',
      '/app/admin/printers?status=pending',
    ]
    for (const href of expected) {
      expect(hrefs, `dashboard should link ${href}`).toContain(href)
    }
  })
})

describe('admin users list', () => {
  it('loads backend records, shows total count and links to details', async () => {
    const Page = (await import('~/pages/app/admin/users/index.vue')).default
    const wrapper = await mountSuspended(Page, { route: '/app/admin/users' })
    mounted.push(wrapper)
    await flushPromises()
    expect(wrapper.text()).toContain('Amina Buyer')
    expect(wrapper.text()).toContain('21 records')
    expect(wrapper.text()).toContain('Showing 1–20 of 21')
    const call = apiMock.mock.calls.find(([url]) => url === '/admin/users/')
    expect(call?.[1]?.query).toMatchObject({ page: '1', page_size: '20' })
    const detailLink = wrapper.findAll('a').find((link) => (link.attributes('href') || '').startsWith('/app/admin/users/7'))
    expect(detailLink?.exists()).toBe(true)
    expect(detailLink?.attributes('href')).toContain('back=')
  })

  it('sends filter changes to the backend and preserves them in the URL', async () => {
    const Page = (await import('~/pages/app/admin/users/index.vue')).default
    const wrapper = await mountSuspended(Page, { route: '/app/admin/users' })
    mounted.push(wrapper)
    await flushPromises()
    apiMock.mockClear()
    await wrapper.find('select[aria-label="Role"]').setValue('partner')
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 30))
    await flushPromises()
    const router = useNuxtApp().$router
    expect(router.currentRoute.value.query.role).toBe('partner')
    const call = apiMock.mock.calls.find(([url]) => url === '/admin/users/')
    expect(call?.[1]?.query).toMatchObject({ page: '1', role: 'partner' })
  })

  it('requests the next backend page and changes page size through the URL', async () => {
    const Page = (await import('~/pages/app/admin/users/index.vue')).default
    const wrapper = await mountSuspended(Page, { route: '/app/admin/users' })
    mounted.push(wrapper)
    await flushPromises()
    apiMock.mockClear()
    await wrapper.find('button[aria-label="Next page"]').trigger('click')
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 30))
    await flushPromises()
    const router = useNuxtApp().$router
    expect(router.currentRoute.value.query.page).toBe('2')
    expect(apiMock.mock.calls.some(([url, opts]) => url === '/admin/users/' && opts?.query?.page === '2')).toBe(true)

    apiMock.mockClear()
    await wrapper.find('select[aria-label="Rows per page"]').setValue('50')
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 30))
    await flushPromises()
    expect(router.currentRoute.value.query.page_size).toBe('50')
    expect(apiMock.mock.calls.some(([url, opts]) => url === '/admin/users/' && opts?.query?.page_size === '50')).toBe(true)
  })

  it('shows API error feedback and a retry action when a list request fails', async () => {
    apiMock.mockRejectedValueOnce(new Error('Network down'))
    const Page = (await import('~/pages/app/admin/users/index.vue')).default
    const wrapper = await mountSuspended(Page, { route: '/app/admin/users' })
    mounted.push(wrapper)
    await flushPromises()
    expect(wrapper.text()).toContain('Something went wrong')
    apiMock.mockResolvedValueOnce({ count: 21, page: 1, page_size: 20, total_pages: 2, results: [USER] })
    const retry = wrapper.findAll('button').find((button) => button.text().includes('Try again'))
    expect(retry).toBeTruthy()
    await retry!.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Amina Buyer')
  })
})

describe('admin user detail', () => {
  it('loads the record from a direct URL and renders sections', async () => {
    const Page = (await import('~/pages/app/admin/users/[id].vue')).default
    const wrapper = await mountSuspended(Page, { route: '/app/admin/users/7' })
    mounted.push(wrapper)
    await flushPromises()
    expect(apiMock).toHaveBeenCalledWith('/admin/users/7/')
    expect(wrapper.text()).toContain('Amina Buyer')
    expect(wrapper.text()).toContain('Account information')
    expect(wrapper.text()).toContain('Administrative actions')
  })

  it('shows a not-found state for an invalid record id', async () => {
    const Page = (await import('~/pages/app/admin/users/[id].vue')).default
    const wrapper = await mountSuspended(Page, { route: '/app/admin/users/999' })
    mounted.push(wrapper)
    await flushPromises()
    expect(wrapper.text()).toContain('User not found')
  })
})

describe('admin verification actions', () => {
  it('shows a backend denial error and does not emit an update', async () => {
    apiMock.mockRejectedValue(Object.assign(new Error('Forbidden'), { statusCode: 403, data: { detail: 'Not allowed.' } }))
    const wrapper = await mountSuspended(AdminVerificationActions, {
      props: { kind: 'manager', targetId: 8, status: 'pending' },
    })
    mounted.push(wrapper)
    await wrapper.findAll('button').find((button) => button.text().includes('Approve'))!.trigger('click')
    await flushPromises()
    const modal = wrapper.find('[role="dialog"]')
    await modal.findAll('button').find((button) => button.text().includes('Confirm approval'))!.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Not allowed.')
    expect(wrapper.emitted('updated')).toBeUndefined()
  })

  it('requires a reason for rejection, calls the backend and emits the updated row', async () => {
    apiMock.mockResolvedValue({ user_id: 8, name: 'Pending Manager', status: 'rejected' })
    const wrapper = await mountSuspended(AdminVerificationActions, {
      props: { kind: 'manager', targetId: 8, status: 'pending' },
    })
    mounted.push(wrapper)
    await wrapper.findAll('button').find((button) => button.text().includes('Reject'))!.trigger('click')
    await flushPromises()
    const modal = wrapper.find('[role="dialog"]')
    expect(modal.exists()).toBe(true)
    const confirm = modal.findAll('button').find((button) => button.text().includes('Confirm rejection'))!
    expect(confirm.attributes('disabled')).toBeDefined()
    await modal.find('textarea').setValue('Incomplete profile')
    expect(confirm.attributes('disabled')).toBeUndefined()
    await confirm.trigger('click')
    await flushPromises()
    expect(apiMock).toHaveBeenCalledWith('/admin/verifications/managers/8/decision/', {
      method: 'POST',
      body: { decision: 'reject', reason: 'Incomplete profile' },
    })
    expect(wrapper.emitted('updated')?.[0]?.[0]).toMatchObject({ status: 'rejected' })
  })
})

describe('admin detail enrichment and verification list contracts', () => {
  it('loads job items from the linked quote request detail on the job page', async () => {
    apiMock.mockImplementation(async (url: string) => {
      if (url === '/admin/jobs/4/') {
        return {
          id: 4,
          reference: 'MJ-4',
          title: 'Desk job',
          source_quote_request: { id: 12, reference: 'QR-12', status: 'quoted', status_label: 'Quoted' },
          source_quote_request_id: 12,
          card: { jobs: [{ id: 4, thread: [], ticket: null }] },
          files: [],
          events: [],
          payouts: [],
          payments: [],
        }
      }
      if (url === '/admin/quote-requests/12/') {
        return { id: 12, reference: 'QR-12', items: [{ id: 1, title: 'Business cards', quantity: 500, line_total: '2500.00', product_name: 'Business Cards' }] }
      }
      return {}
    })
    const Page = (await import('~/pages/app/admin/jobs/[id].vue')).default
    const wrapper = await mountSuspended(Page, { route: '/app/admin/jobs/4' })
    mounted.push(wrapper)
    await flushPromises()
    await flushPromises()
    expect(apiMock).toHaveBeenCalledWith('/admin/jobs/4/')
    expect(apiMock).toHaveBeenCalledWith('/admin/quote-requests/12/')
    expect(wrapper.text()).toContain('Job items')
    expect(wrapper.text()).toContain('Business cards')
  })

  it('printers verification list uses backend fields and offers a review action', async () => {
    apiMock.mockImplementation(async (url: string) => {
      if (url === '/admin/verifications/printers/') {
        return {
          count: 1,
          page: 1,
          page_size: 20,
          total_pages: 1,
          results: [{
            id: 3,
            name: 'Desk Press',
            slug: 'desk-press',
            owner_id: 9,
            owner_email: 'owner@example.com',
            city: 'Nairobi',
            is_active: true,
            is_public: false,
            is_confirmed: false,
            status: 'pending',
            next_step: 'complete_rate_card',
            missing_steps: [],
          }],
        }
      }
      return { results: [], count: 0, total_pages: 1 }
    })
    const Page = (await import('~/pages/app/admin/printers/index.vue')).default
    const wrapper = await mountSuspended(Page, { route: '/app/admin/printers?status=pending' })
    mounted.push(wrapper)
    await flushPromises()
    expect(wrapper.text()).toContain('Desk Press')
    expect(wrapper.text()).toContain('owner@example.com')
    expect(wrapper.text()).toContain('Review')
    const reviewLink = wrapper.findAll('a').find((link) => link.text().trim() === 'Review')
    expect(reviewLink?.attributes('href')).toContain('/app/admin/printers/3')
    const call = apiMock.mock.calls.find(([url]) => url === '/admin/verifications/printers/')
    expect(call?.[1]?.query).toMatchObject({ status: 'pending' })
  })
})

describe('all admin list and detail pages', () => {
  const lists: Array<[string, string, string]> = [
    ['users', '/app/admin/users', '/admin/users/'],
    ['shops', '/app/admin/shops', '/admin/shops/'],
    ['quote-requests', '/app/admin/quote-requests', '/admin/quote-requests/'],
    ['quotes', '/app/admin/quotes', '/admin/quotes/'],
    ['jobs', '/app/admin/jobs', '/admin/jobs/'],
    ['payments', '/app/admin/payments', '/admin/payments/'],
    ['payouts', '/app/admin/payouts', '/admin/payouts/'],
    ['disputes', '/app/admin/disputes', '/admin/disputes/'],
    ['custody', '/app/admin/custody', '/admin/custody/'],
    ['managers', '/app/admin/managers', '/admin/verifications/managers/'],
    ['printers', '/app/admin/printers', '/admin/verifications/printers/'],
  ]

  it.each(lists)('list page %s loads and renders its empty state', async (name, route, endpoint) => {
    apiMock.mockImplementation(async (url: string) => {
      if (url === endpoint) return { count: 0, results: [], page: 1, page_size: 20, total_pages: 1 }
      return { results: [], count: 0, total_pages: 1 }
    })
    const Page = (await import(`~/pages/app/admin/${name}/index.vue`)).default
    const wrapper = await mountSuspended(Page, { route })
    mounted.push(wrapper)
    await flushPromises()
    expect(apiMock.mock.calls.some(([url]) => url === endpoint), `${name} should fetch ${endpoint}`).toBe(true)
    expect(wrapper.text().length).toBeGreaterThan(40)
  })

  const details: Array<[string, string, string, string, string]> = [
    ['users', '/app/admin/users/999', '/admin/users/999/', 'User not found', 'Users'],
    ['shops', '/app/admin/shops/999', '/admin/shops/999/', 'Shop not found', 'Shops'],
    ['quote-requests', '/app/admin/quote-requests/999', '/admin/quote-requests/999/', 'Quote request not found', 'Quote requests'],
    ['quotes', '/app/admin/quotes/999', '/admin/quotes/999/', 'Quote not found', 'Quotes'],
    ['jobs', '/app/admin/jobs/999', '/admin/jobs/999/', 'Job not found', 'Managed jobs'],
    ['payments', '/app/admin/payments/999', '/admin/payments/999/', 'Payment not found', 'Payments'],
    ['payouts', '/app/admin/payouts/999', '/admin/payouts/999/', 'Payout not found', 'Payouts'],
    ['disputes', '/app/admin/disputes/999', '/admin/disputes/999/', 'Dispute not found', 'Disputes'],
    ['managers', '/app/admin/managers/999', '/admin/verifications/managers/999/', 'Manager not found', 'Managers'],
    ['printers', '/app/admin/printers/999', '/admin/verifications/printers/999/', 'Shop application not found', 'Shop verification'],
  ]

  it.each(details)('detail page %s shows a not-found state and a way back', async (name, route, endpoint, title, backLabel) => {
    apiMock.mockImplementation(async (url: string) => {
      if (url === endpoint) throw notFound()
      return {}
    })
    const Page = (await import(`~/pages/app/admin/${name}/[id].vue`)).default
    const wrapper = await mountSuspended(Page, { route })
    mounted.push(wrapper)
    await flushPromises()
    expect(apiMock.mock.calls.some(([url]) => url === endpoint), `${name} should fetch ${endpoint}`).toBe(true)
    expect(wrapper.text()).toContain(title)
    expect(wrapper.text()).toContain(backLabel)
  })
})