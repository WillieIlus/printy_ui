/**
 * Batch 2 item 5 — QA BUG-014, BUG-029, BUG-044 (BUG-021 and BUG-022 UI
 * sides are covered in manager-quote-prep.test.ts and quote-accept.test.ts).
 *
 *  BUG-014  a quote waiting on the buyer never appeared under "Needs you".
 *  BUG-029  Python ValidationError reprs ("ErrorDetail(string=…)") reached
 *           the screen verbatim.
 *  BUG-044  the buyer job card said "Held in escrow" after completion.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { buyerRequest, latestResponse } from './fixtures/quote-flow'
import { getApiErrorMessage } from '~/shared/api'

const route = vi.hoisted(() => ({ slug: '2', query: {} as Record<string, string> }))
mockNuxtImport('useRoute', () => () => ({ params: { slug: route.slug }, query: route.query, path: '/x', fullPath: '/x', meta: {} }))

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

let quoteItems: unknown[]
let jobs: unknown[]
let job: Record<string, unknown>

function quoteStep(overrides: Record<string, unknown> = {}) {
  return {
    owner_role: 'buyer',
    is_mine: true,
    next_action: {
      key: 'review_quote',
      label: 'Review the quote',
      target: '/app/buyer/orders/2?type=request',
    },
    due_at: null,
    waiting_since: '2026-12-04T09:00:00Z',
    overdue_level: 'none',
    ...overrides,
  }
}

beforeEach(() => {
  quoteItems = []
  jobs = []
  job = { id: 2, title: 'Business cards', status: 'completed', payment_confirmed: true, payment_status: 'confirmed', quote_request_id: null, pricing: { client_total: '1432.00' } }
  apiMock.mockReset()
  apiMock.mockImplementation(async (url: string) => {
    if (url === '/calculator/buyer-quotes/') return quoteItems
    if (url === '/dashboard/client/jobs/') return jobs
    if (url === '/managed-jobs/2/card/') return { jobs: [{ id: 2, title: 'Business cards', workflow: { completed: true, stages: [] } }] }
    if (url === '/dashboard/client/jobs/2/') return job
    return []
  })
})

describe('buyer desk — "Needs you" (BUG-014)', () => {
  async function mountDesk() {
    const Page = (await import('~/pages/app/buyer/index.vue')).default
    const wrapper = await mountSuspended(Page)
    await flushPromises()
    return wrapper
  }

  async function filterTo(wrapper: Awaited<ReturnType<typeof mountDesk>>, label: string) {
    await wrapper.findAll('button.chip').find(button => button.text() === label)!.trigger('click')
  }

  it('lists a received quote under "Needs you" with a review pill', async () => {
    quoteItems = [{ item_type: 'quote_request', quote_request: buyerRequest(), attention: { needs_you: true, primary_code: 'review_quote', reasons: [{ code: 'review_quote', label: 'Review the quote', target: '/app/buyer/orders/2?type=request' }] }, next_step: quoteStep() }]
    const wrapper = await mountDesk()
    await filterTo(wrapper, 'Needs you')
    expect(wrapper.text()).toContain('QR-20261204-0003')
    expect(wrapper.text()).toContain('Review the quote')
    expect(wrapper.text()).toContain('Needs you')
    expect(wrapper.text()).not.toContain('No jobs here yet')
  })

  it('keeps a request still waiting for a price out of "Needs you"', async () => {
    quoteItems = [{
      item_type: 'quote_request',
      quote_request: buyerRequest({ status: 'sent', raw_status: 'submitted', latest_response: null }),
      attention: { needs_you: false, primary_code: null, reasons: [] },
      next_step: quoteStep({
        owner_role: 'manager',
        is_mine: false,
        next_action: { key: 'prepare_quote', label: 'Prepare and send the quote', target: null },
      }),
    }]
    const wrapper = await mountDesk()
    await filterTo(wrapper, 'Needs you')
    expect(wrapper.text()).not.toContain('QR-20261204-0003')
    await filterTo(wrapper, 'Quotes')
    expect(wrapper.text()).toContain('QR-20261204-0003')
  })

  it('an accepted, unpaid quote asks the buyer to pay', async () => {
    quoteItems = [{
      item_type: 'quote_request',
      quote_request: buyerRequest({ status: 'accepted', latest_response: latestResponse({ status: 'accepted' }), artwork: { state: 'uploaded', files: [], approved: true, payment_block_reason: null } }),
      attention: { needs_you: true, primary_code: 'pay_quote', reasons: [{ code: 'pay_quote', label: 'Pay to start', target: '/app/buyer/orders/2?type=request' }] },
      next_step: quoteStep({
        next_action: { key: 'pay_quote', label: 'Pay to start', target: '/app/buyer/orders/2?type=request' },
      }),
    }]
    const wrapper = await mountDesk()
    await filterTo(wrapper, 'Needs you')
    expect(wrapper.text()).toContain('Pay to start')
  })

  it('does not offer a buyer-to-printer shop switch in the buyer dashboard', async () => {
    const wrapper = await mountDesk()
    expect(wrapper.text()).not.toContain('Run a print shop?')
    expect(wrapper.text()).not.toContain('Open my shop')
  })
})

describe('server error text is human (BUG-029)', () => {
  it('strips an ErrorDetail repr from the STK error (phone "abc")', () => {
    const error = { data: { code: 'VALIDATION_ERROR', message: "{'phone_number': [ErrorDetail(string='Phone number is required.', code='invalid')]}", field_errors: { phone_number: ["{'phone_number': [ErrorDetail(string='Phone number is required.', code='invalid')]}"] } } }
    const message = getApiErrorMessage(error)
    expect(message).toBe('Phone number is required.')
    expect(message).not.toContain('ErrorDetail')
  })

  it('keeps the label of a nested rate-card error', () => {
    const error = { data: { message: "Finishings: {0: {'price': [ErrorDetail(string='Enter a valid non-negative finishing price.', code='invalid')]}}" } }
    expect(getApiErrorMessage(error)).toBe('Finishings: Enter a valid non-negative finishing price.')
  })

  it('leaves ordinary messages alone', () => {
    expect(getApiErrorMessage({ data: { detail: 'Upload your artwork to pay' } })).toBe('Upload your artwork to pay')
  })
})

describe('escrow wording after completion (BUG-044)', () => {
  it('a completed job no longer says "held in escrow"', async () => {
    const Page = (await import('~/pages/app/buyer/orders/[slug].vue')).default
    const wrapper = await mountSuspended(Page)
    await flushPromises()
    const label = wrapper.find('[data-testid="job-payment-label"]')
    expect(label.text()).toBe('Paid · released after delivery')
    expect(wrapper.text().toLowerCase()).not.toContain('held in escrow')
  })

  it('a paid job in progress still says "held in escrow"', async () => {
    job = { ...job, status: 'in_production' }
    apiMock.mockImplementation(async (url: string) => {
      if (url === '/managed-jobs/2/card/') return { jobs: [{ id: 2, title: 'Business cards', workflow: { completed: false, stages: [] } }] }
      if (url === '/dashboard/client/jobs/2/') return job
      return []
    })
    const Page = (await import('~/pages/app/buyer/orders/[slug].vue')).default
    const wrapper = await mountSuspended(Page)
    await flushPromises()
    expect(wrapper.find('[data-testid="job-payment-label"]').text()).toBe('Paid · held in escrow')
  })
})
