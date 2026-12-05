/**
 * Batch 2 item 3 — QA BUG-013: the "Deliver to" address typed on the request
 * form was thrown away, so no desk could show it.
 *
 *  - the form sends it as request_details_snapshot, which printy_api
 *    send_calculator_draft_to_shops stores on the quote request (verified on
 *    the local API: GET /client/requests/3/ → delivery.address);
 *  - the buyer request page and buyer job card show it back;
 *  - manager and printer job pages read canonical.delivery.address
 *    (api/canonical_jobs.py _delivery_for_job), which the UI used to ignore.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import config from './fixtures/calculator-config.json'
import { buyerRequest, inboxResponse } from './fixtures/quote-flow'
import JobWorkspaceResources from '~/components/workbench/JobWorkspaceResources.vue'
import { useCalculatorStore } from '~/stores/calculator'
import { useClientResponsesStore } from '~/stores/responses'
import type { CalculatorConfig } from '~/shared/calculator-config'

const ADDRESS = 'Westlands, Sarit Centre gate B, 0712345678'
const route = vi.hoisted(() => ({ slug: '3', query: { type: 'request' } as Record<string, string> }))
mockNuxtImport('useRoute', () => () => ({ params: { slug: route.slug }, query: route.query, path: `/app/buyer/orders/${route.slug}`, fullPath: `/app/buyer/orders/${route.slug}`, meta: {} }))

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

function calls(url: string) {
  return apiMock.mock.calls.filter(([called]) => called === url)
}

beforeEach(() => {
  route.slug = '3'
  route.query = { type: 'request' }
  useClientResponsesStore().$reset()
  window.localStorage.clear()
  apiMock.mockReset()
  apiMock.mockImplementation(async (url: string) => {
    if (url === '/calculator/drafts/') return { id: 7, title: 'Business cards' }
    if (url === '/calculator/drafts/7/send/') return [{ id: 3, request_reference: 'QR-20261204-0003', code: 'QR-20261204-0003' }]
    if (url === '/client/requests/3/') return buyerRequest()
    if (url === '/client/responses/') return [inboxResponse()]
    if (url === '/managed-jobs/2/card/') return { jobs: [{ id: 2, title: 'Business cards' }] }
    if (url === '/dashboard/client/jobs/2/') return { id: 2, title: 'Business cards', status: 'payment_confirmed', payment_confirmed: true, quote_request_id: 3 }
    if (url === '/managed-jobs/2/files/') return []
    if (url === '/dashboard/partner/jobs/2/') return { job: { pricing: {} }, canonical: { delivery: { address: ADDRESS } } }
    if (url === '/shop/assignments/') return [{ id: 5, managed_job: 2, canonical: { delivery: { address: ADDRESS } } }]
    return {}
  })
})

async function requestQuote(address: string) {
  const store = useCalculatorStore()
  store.$reset()
  store.config = config as unknown as CalculatorConfig
  store.configStatus = 'ready'
  store.setProduct('business_card')
  // Namespace-style call: the fourth argument did not exist before the fix.
  const call = store.requestQuote as unknown as (...args: unknown[]) => Promise<unknown>
  await call.call(store, store.spec, null, null, { deliveryAddress: address })
  return (calls('/calculator/drafts/7/send/')[0]![1] as { body: Record<string, unknown> }).body
}

describe('Deliver to is sent with the request (BUG-013)', () => {
  it('posts the address in request_details_snapshot', async () => {
    const body = await requestQuote(`  ${ADDRESS}  `)
    expect(body.request_details_snapshot).toEqual({ delivery_address: ADDRESS, delivery_preference: 'delivery' })
    expect(body.manager_selection_mode).toBe('printy_auto')
  })

  it('sends no snapshot for a blank address (the form keeps the button disabled anyway)', async () => {
    const body = await requestQuote('   ')
    expect(body).not.toHaveProperty('request_details_snapshot')
  })
})

describe('Deliver to is shown back on every desk (BUG-013)', () => {
  it('buyer request page', async () => {
    const Page = (await import('~/pages/app/buyer/orders/[slug].vue')).default
    const wrapper = await mountSuspended(Page)
    await flushPromises()
    const block = wrapper.find('[data-testid="deliver-to"]')
    expect(block.text()).toContain('Deliver to')
    expect(block.text()).toContain(ADDRESS)
  })

  it('buyer job card (read from the source request)', async () => {
    route.slug = '2'
    route.query = {}
    const Page = (await import('~/pages/app/buyer/orders/[slug].vue')).default
    const wrapper = await mountSuspended(Page)
    await flushPromises()
    expect(calls('/client/requests/3/')).toHaveLength(1)
    expect(wrapper.find('[data-testid="job-deliver-to"]').text()).toBe(ADDRESS)
  })

  it.each(['manager', 'printer'] as const)('%s job page workspace (canonical.delivery.address)', async (viewerRole) => {
    const wrapper = await mountSuspended(JobWorkspaceResources, { props: { jobId: 2, viewerRole, actionCode: '' } })
    await flushPromises()
    const text = wrapper.text()
    expect(text).toContain('Deliver to')
    expect(text).toContain(ADDRESS)
  })
})
