import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { useCalculatorStore } from '~/stores/calculator'
import { useClientJobsStore } from '~/stores/client-jobs'
import { clientJob } from './fixtures/production-flow'
import config from './fixtures/calculator-config.json'
import Dashboard from '~/pages/app/buyer/index.vue'
import NewQuote from '~/pages/app/buyer/new.vue'

const { api, navigate } = vi.hoisted(() => ({ api: vi.fn(), navigate: vi.fn() }))
vi.mock('~/composables/useApi', () => ({ useApi: () => ({ api }) }))
mockNuxtImport('navigateTo', () => navigate)
mockNuxtImport('useRoute', () => () => ({ query: { reorder: '47' }, params: {}, path: '/app/buyer/new' }))

const spec = { product_type: 'business_card', quantity: 380, finished_size: '90x55', requested_gsm: 250,
  requested_paper_category: 'art', corner_rounding: false, print_sides: 'DUPLEX', speed_tier: 'faster' }
const draft = { id: 47, source_job_id: 2, raw_status: 'draft', calculator_inputs_snapshot: spec, pricing_snapshot: { total: 12 } }
let jobs: ReturnType<typeof clientJob>[]
let response: Record<string, unknown>
let page: { unmount(): void } | undefined
beforeEach(() => {
  useCalculatorStore().$reset()
  useClientJobsStore().$reset()
  localStorage.clear()
  response = draft
  jobs = [clientJob({ id: 3, status: 'delivered', muted: true }), clientJob({ id: 4 })]
  navigate.mockReset()
  api.mockReset().mockImplementation(async (url: string) => {
    if (url === '/dashboard/client/jobs/') return { results: jobs }
    if (url === '/managed-jobs/2/reorder/') return { draft_id: 47, specs_copied_from: 2 }
    if (url === '/calculator/config/') return config
    if (url === '/calculator/drafts/47/') return response
    if (url === '/calculator/public-preview/') return { can_calculate: true, market_range: { median: '8321' } }
    if (url === '/calculator/drafts/47/send/') return [{ id: 92 }]
    return []
  })
})
afterEach(() => page?.unmount())

it('omits the reorder card and controls without a completed managed job', async () => {
  const wrapper = await mountSuspended(Dashboard)
  page = wrapper
  await flushPromises()
  expect(wrapper.text()).not.toContain('Last completed job')
  expect(wrapper.find('[data-reorder]').exists()).toBe(false)
})

it('shows the Swahili label and stays on the dashboard if the server cannot copy the job', async () => {
  jobs.push(clientJob({ id: 2, status: 'completed' }))
  const locale = useNuxtApp().$locale
  locale.value = 'sw'
  try {
    const wrapper = await mountSuspended(Dashboard)
    page = wrapper
    await flushPromises()
    const button = wrapper.get('section [data-reorder="2"]')
    expect(button.text()).toBe('Agiza kazi hii tena')
    api.mockRejectedValueOnce(new Error('Unavailable'))
    await button.trigger('click')
    await flushPromises()
    expect(navigate).not.toHaveBeenCalled()
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
  } finally {
    locale.value = 'en'
  }
})

it('uses completed_at, not updated_at, and both controls together create just one draft', async () => {
  jobs.push(clientJob({ id: 1, status: 'completed', completed_at: '2026-01-01', updated_at: '2026-12-11' }),
    clientJob({ id: 2, status: 'completed', completed_at: '2026-12-10', updated_at: '2026-12-10' }))
  const wrapper = await mountSuspended(Dashboard)
  page = wrapper
  await flushPromises()
  const buttons = wrapper.findAll('[data-reorder]')
  expect(buttons.map(button => button.attributes('data-reorder'))).toEqual(['2', '1', '2'])
  expect(buttons[0]!.classes()).toContain('min-h-11')
  expect(buttons[0]!.text()).toBe('Reorder this job')
  api.mockClear()
  await Promise.all([buttons[0]!.trigger('click'), buttons[2]!.trigger('click')])
  await flushPromises()
  expect(api.mock.calls).toEqual([['/managed-jobs/2/reorder/', { method: 'POST' }]])
  expect(navigate).toHaveBeenCalledWith({ path: '/app/buyer/new', query: { reorder: 47 } })
})

it('prefills the server draft, previews a fresh price, and only sends that draft on explicit submission', async () => {
  const wrapper = await mountSuspended(NewQuote)
  page = wrapper
  await flushPromises()
  expect(useCalculatorStore().spec).toEqual(spec)
  expect(api).toHaveBeenCalledWith('/calculator/public-preview/', expect.objectContaining({ body: spec }))
  expect(wrapper.text()).toContain('8,321')
  expect(api.mock.calls.filter(([, opts]) => opts?.method && opts.method !== 'GET').map(([url]) => url))
    .toEqual(['/calculator/public-preview/'])
  await wrapper.get('[data-testid="deliver-to"]').setValue('Westlands')
  await wrapper.findAll('button').find(b => b.text() === 'Request quote')!.trigger('click')
  await flushPromises()
  expect(api).toHaveBeenCalledWith('/calculator/drafts/47/', expect.objectContaining({ method: 'PATCH',
    body: expect.objectContaining({ calculator_inputs_snapshot: spec, pricing_snapshot: expect.objectContaining({ total: 8321 }) }) }))
  expect(api).toHaveBeenCalledWith('/calculator/drafts/47/send/', expect.objectContaining({ method: 'POST' }))
  expect(api).not.toHaveBeenCalledWith('/calculator/drafts/', expect.anything())
})

it.each([{ raw_status: 'sent' }, { calculator_inputs_snapshot: { ...spec, product_type: 'large_format' } }, { calculator_inputs_snapshot: { ...spec, product_type: 'booklet' } },
  { calculator_inputs_snapshot: {} }])('never substitutes a different product for an unavailable draft: %j', async change => {
  response = { ...draft, ...change }
  const wrapper = await mountSuspended(NewQuote)
  page = wrapper
  await flushPromises()
  expect(wrapper.find('[role="alert"]').exists()).toBe(true)
  expect(wrapper.text()).not.toContain('Request quote')
  expect(api).not.toHaveBeenCalledWith('/calculator/public-preview/', expect.anything())
})
