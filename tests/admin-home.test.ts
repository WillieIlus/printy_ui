import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { useAuthStore } from '~/stores/auth'
import { useAdminStore } from '~/stores/admin'

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

const mounted: Array<{ unmount: () => void }> = []
afterEach(() => { while (mounted.length) mounted.pop()!.unmount() })

beforeEach(() => {
  apiMock.mockReset()
  apiMock.mockImplementation(async (url: string) => {
    if (url === '/dashboard/admin/') {
      return {
        counts: { users: 10, shops: 4, calculator_drafts: 2, quote_requests: 7, quotes: 5, managed_jobs: 3, job_assignments: 4, job_files: 6, payments: 2, notifications: 9 },
        analytics: { status: 'ok', detail: '' },
      }
    }
    if (url === '/admin/reporting/') {
      return {
        payments: { paid: 2, total: 2, paid_amount: '12000.00' },
        custody: { held_jobs: 1, held_amounts: { client_total: '1500.00' } },
        payouts: { released: 1, total: 1, released_amount: '900.00', failed: 0 },
        jobs: { total: 3, active: 1, completed: 2, disputed: 0 },
        managers: { pending: 1, total: 4 },
        printers: { pending: 0, total: 4 },
      }
    }
    return {}
  })
  useAuthStore().$reset()
  useAdminStore().$reset()
  const auth = useAuthStore()
  auth.user = { id: 1, email: 'admin@printy.test', name: 'Platform Admin', role: 'super_admin', roles: ['super_admin'] } as never
  auth.initialized = true
})

describe('admin home (/app/admin)', () => {
  it('is a real route so home/login redirects for admins do not land on 404', () => {
    const paths = useRouter().getRoutes().map(route => route.path)
    expect(paths).toContain('/app/admin')
  })

  it('renders the admin overview with live counts and a sign out action', async () => {
    const Page = (await import('~/pages/app/admin/index.vue')).default
    const wrapper = await mountSuspended(Page)
    mounted.push(wrapper)
    await flushPromises()
    expect(wrapper.text()).toContain('Platform overview')
    expect(wrapper.text()).toContain('Managed jobs')
    expect(wrapper.text()).toContain('Sign out')
    expect(apiMock.mock.calls.map(([url]) => url)).toEqual(expect.arrayContaining(['/dashboard/admin/', '/admin/reporting/']))
    const spy = vi.spyOn(useAuthStore(), 'logout').mockResolvedValue(undefined)
    await wrapper.find('[data-testid="admin-sign-out"]').trigger('click')
    expect(spy).toHaveBeenCalledTimes(1)
  })
})
