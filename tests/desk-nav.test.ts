/**
 * Batch 4 item 4 (QA BUG-008/037/038 and the desk navigation brief):
 *  - one nav model per desk feeds the side nav, the mobile tabs and the
 *    breadcrumbs (shared/desk-nav);
 *  - every desk has a "track a job" box at the top that opens /track?code=;
 *  - a buyer or manager on /app/printer/shop no longer triggers the printer
 *    queue read that returned 403 (BUG-038);
 *  - /app sends each account to its own desk instead of a 404 (BUG-037);
 *  - a raw product key ("business_card") is never shown (BUG-008 follow-up).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { activeSection, deskCrumbs, deskNav, isNavActive } from '~/shared/desk-nav'
import { humanProductLabel, configProductLabel } from '~/shared/calculator-config'
import { useAttentionStore } from '~/stores/attention'
import { useAuthStore } from '~/stores/auth'
import { usePrinterJobsStore } from '~/stores/printer-jobs'
import type { AuthUser } from '~/shared/types'

const { routeState, navigateMock } = vi.hoisted(() => ({ routeState: { path: '/app/manager' }, navigateMock: vi.fn() }))
mockNuxtImport('useRoute', () => () => ({ params: {}, query: {}, path: routeState.path, fullPath: routeState.path, meta: {} }))
mockNuxtImport('navigateTo', () => navigateMock)

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

const mounted: Array<{ unmount: () => void }> = []
afterEach(() => { while (mounted.length) mounted.pop()!.unmount() })

function user(role: 'buyer' | 'manager' | 'printer'): AuthUser {
  return { id: 7, email: `${role}@example.com`, name: `QA ${role}`, roles: [role], primary_role: role } as unknown as AuthUser
}

describe('desk navigation model', () => {
  it('every desk has the same sections in the side nav and the tabs', () => {
    expect(deskNav('buyer').map(item => item.label)).toEqual(['Orders', 'New quote', 'Notifications', 'Settings'])
    expect(deskNav('manager').map(item => item.label)).toEqual(['Calculator', 'Quotes', 'Jobs', 'Clients', 'Setup', 'Notifications', 'Settings'])
    expect(deskNav('printer').map(item => item.label)).toEqual(['Jobs', 'Prices', 'Setup', 'Notifications', 'Settings'])
  })

  it('a job page belongs to its list section (longest prefix wins)', () => {
    expect(activeSection('manager', '/app/manager/jobs/3')?.label).toBe('Jobs')
    expect(activeSection('manager', '/app/manager')?.label).toBe('Calculator')
    expect(activeSection('printer', '/app/printer/jobs/3')?.label).toBe('Jobs')
    expect(activeSection('printer', '/app/printer/shop')?.label).toBe('Setup')
    expect(activeSection('buyer', '/app/buyer/orders/3')?.label).toBe('Orders')
    const jobs = deskNav('manager').find(item => item.label === 'Jobs')!
    const calculator = deskNav('manager').find(item => item.label === 'Calculator')!
    expect(isNavActive('manager', jobs, '/app/manager/jobs/3')).toBe(true)
    expect(isNavActive('manager', calculator, '/app/manager/jobs/3')).toBe(false)
  })

  it('crumbs read desk › section › page, and only the last one is not a link', () => {
    expect(deskCrumbs('manager', '/app/manager/jobs/3', 'Job QR-20261204-0004')).toEqual([
      { label: 'Manager desk', to: '/app/manager' },
      { label: 'Jobs', to: '/app/manager/jobs' },
      { label: 'Job QR-20261204-0004' },
    ])
    expect(deskCrumbs('manager', '/app/manager/clients', '')).toEqual([
      { label: 'Manager desk', to: '/app/manager' },
      { label: 'Clients' },
    ])
    expect(deskCrumbs('buyer', '/app/buyer', '')).toEqual([
      { label: 'Buyer desk', to: '/app/buyer' },
      { label: 'Orders' },
    ])
    // Without a published leaf the id is still shown, never a blank crumb.
    expect(deskCrumbs('printer', '/app/printer/jobs/3').at(-1)).toEqual({ label: '#3' })
  })
})

describe('desk shell', () => {
  beforeEach(() => {
    apiMock.mockReset()
    apiMock.mockResolvedValue([])
    navigateMock.mockReset()
    useAttentionStore().$reset()
    usePrinterJobsStore().$reset()
    useAuthStore().$reset()
  })

  async function mountShell(role: 'buyer' | 'manager' | 'printer', path: string, account: 'buyer' | 'manager' | 'printer' = role) {
    const auth = useAuthStore()
    auth.user = user(account)
    auth.initialized = true
    const Shell = (await import('~/components/layout/WorkspaceShell.vue')).default
    routeState.path = path
    const wrapper = await mountSuspended(Shell, { props: { role }, slots: { default: () => 'page body' } })
    mounted.push(wrapper)
    await flushPromises()
    return wrapper
  }

  it('shows side nav, tabs, breadcrumbs and the track box on every desk', async () => {
    for (const role of ['buyer', 'manager', 'printer'] as const) {
      const wrapper = await mountShell(role, role === 'buyer' ? '/app/buyer' : `/app/${role}`)
      expect(wrapper.find('[data-testid="desk-sidenav"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="desk-tabs"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="breadcrumbs"]').text()).toContain(`${role.charAt(0).toUpperCase()}${role.slice(1)} desk`)
      expect(wrapper.find('[data-testid="desk-track"] input').exists()).toBe(true)
      wrapper.unmount(); mounted.pop()
    }
  })

  it('the active section is marked in the side nav', async () => {
    const wrapper = await mountShell('manager', '/app/manager/jobs/3')
    const current = wrapper.findAll('[data-testid="desk-sidenav"] a[aria-current="page"]').map(link => link.text())
    expect(current).toEqual(['Jobs'])
  })

  it('the track box rejects a non-code and opens /track for a code', async () => {
    const wrapper = await mountShell('manager', '/app/manager')
    const form = wrapper.find('[data-testid="desk-track"]')
    await form.find('input').setValue('hello')
    await form.trigger('submit')
    expect(wrapper.text()).toContain('does not look like a job code')
    await form.find('input').setValue(' qr-20261204-0004 ')
    await form.trigger('submit')
    await flushPromises()
    expect(navigateMock).toHaveBeenCalledWith('/track?code=QR-20261204-0004')
  })

  it('BUG-038: a manager on the printer setup page does not read the shop queue', async () => {
    await mountShell('printer', '/app/printer/shop', 'manager')
    expect(apiMock.mock.calls.filter(([url]) => url === '/shop/assignments/')).toHaveLength(0)
  })

  it('BUG-038: a printer account still loads its queue', async () => {
    await mountShell('printer', '/app/printer', 'printer')
    expect(apiMock.mock.calls.filter(([url]) => url === '/shop/assignments/').length).toBeGreaterThan(0)
  })

  it('badges desk nav tabs from /me/attention/ without a local count', async () => {
    apiMock.mockImplementation(async (url: string) => {
      if (url === '/me/attention/') return { total: 5, jobs: 2, quotes: 3 }
      return []
    })
    const manager = await mountShell('manager', '/app/manager')
    const tab = (wrapper: typeof manager, label: string) => wrapper
      .findAll('[data-testid="desk-tabs"] a')
      .find(link => link.text().includes(label))!
    expect(tab(manager, 'Quotes').find('[data-testid="attention-dot"]').text()).toBe('3')
    expect(tab(manager, 'Jobs').find('[data-testid="attention-dot"]').text()).toBe('2')
    expect(tab(manager, 'Clients').find('[data-testid="attention-dot"]').text()).toBe('5')
    expect(tab(manager, 'Notifications').find('[data-testid="attention-dot"]').text()).toBe('5')
    expect(tab(manager, 'Setup').find('[data-testid="attention-dot"]').exists()).toBe(false)

    useAttentionStore().$reset()
    const buyer = await mountShell('buyer', '/app/buyer')
    expect(tab(buyer, 'Orders').find('[data-testid="attention-dot"]').text()).toBe('5')
    expect(tab(buyer, 'Notifications').find('[data-testid="attention-dot"]').text()).toBe('5')
  })
})

describe('/app (BUG-037)', () => {
  it('is a real page whose middleware sends each account to its own desk', async () => {
    const route = useRouter().getRoutes().find(entry => entry.path === '/app')
    expect(route).toBeTruthy()
    expect(route!.meta.middleware).toBe('desk-home')
    const auth = useAuthStore()
    vi.spyOn(auth, 'initialize').mockResolvedValue(undefined)
    const middleware = (await import('~/middleware/desk-home')).default as unknown as () => Promise<unknown>
    for (const [role, home] of [['buyer', '/app/buyer'], ['manager', '/app/manager'], ['printer', '/app/printer']] as const) {
      navigateMock.mockReset()
      auth.user = user(role)
      auth.activeRole = null
      await middleware()
      expect(navigateMock).toHaveBeenCalledWith(home, { redirectCode: 302 })
    }
    navigateMock.mockReset()
    auth.user = null
    await middleware()
    expect(navigateMock).toHaveBeenCalledWith('/sign-in?redirect=%2Fapp', { redirectCode: 302 })
  })
})

describe('product labels (BUG-008 follow-up)', () => {
  it('never shows a raw product key', () => {
    expect(humanProductLabel('business_card')).toBe('Business cards')
    expect(humanProductLabel('flyer')).toBe('Flyers')
    expect(humanProductLabel('')).toBe('Print job')
    expect(configProductLabel(null, 'business_card')).toBe('Business cards')
    expect(configProductLabel({ products: [{ key: 'business_card', label: 'Business Cards' }] } as never, 'business_card')).toBe('Business Cards')
  })
})
