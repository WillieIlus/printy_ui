/**
 * Batch 3 on the buyer job page:
 *  - BUG-006: "I received it" with the handover code at status delivered
 *    (POST /managed-jobs/<id>/delivery/confirm/), attempts-left and locked
 *    errors from the server; "delivered" is no longer shown as complete.
 *  - item 6 (law 7.12): the seven buyer stages with recorded times and a total.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { BOILERPLATE_TITLE, MANAGED_JOB_ID, apiError, card, clientJob, trackedJob } from './fixtures/production-flow'
import { useClientJobsStore } from '~/stores/client-jobs'

mockNuxtImport('useRoute', () => () => ({ params: { slug: String(MANAGED_JOB_ID) }, query: {}, path: `/app/buyer/orders/${MANAGED_JOB_ID}`, fullPath: `/app/buyer/orders/${MANAGED_JOB_ID}`, meta: {} }))

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

let job: Record<string, unknown>
let tracked: Record<string, unknown>
let nextCode: string
let confirmResult: (body: Record<string, unknown>) => unknown

const mounted: Array<{ unmount: () => void }> = []
afterEach(() => {
  while (mounted.length) mounted.pop()!.unmount()
  vi.useRealTimers()
})

function calls(url: string) {
  return apiMock.mock.calls.filter(([called]) => called === url)
}

beforeEach(() => {
  useClientJobsStore().$reset()
  job = clientJob()
  tracked = trackedJob('printing')
  nextCode = 'none'
  confirmResult = () => {
    job = clientJob({ status: 'completed' })
    tracked = trackedJob('none')
    return { status: 'completed' }
  }
  apiMock.mockReset()
  apiMock.mockImplementation(async (url: string, options?: { body?: Record<string, unknown> }) => {
    if (url === `/managed-jobs/${MANAGED_JOB_ID}/card/`) return card(nextCode, { owner: { role: 'buyer', label: 'You' } })
    if (url === `/dashboard/client/jobs/${MANAGED_JOB_ID}/`) return { job }
    if (url === `/dashboard/client/tracked-jobs/${MANAGED_JOB_ID}/`) return tracked
    if (url === `/managed-jobs/${MANAGED_JOB_ID}/delivery/confirm/`) return confirmResult(options?.body ?? {})
    if (url.includes('/files') || url.includes('payments') || url.includes('events')) return []
    return {}
  })
})

async function mountPage() {
  const Page = (await import('~/pages/app/buyer/orders/[slug].vue')).default
  const wrapper = await mountSuspended(Page)
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

describe('buyer job page — seven stages with time (item 6)', () => {
  it('renders the seven buyer stages with recorded times and a running total', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-04T08:15:17Z'))
    const wrapper = await mountPage()
    const timeline = wrapper.find('[data-testid="buyer-timeline"]')
    expect(timeline.exists()).toBe(true)
    for (const label of ['Payment received', 'Artwork check', 'Printing', 'Finishing', 'Quality check', 'Out for delivery', 'Delivered']) {
      expect(timeline.text()).toContain(label)
    }
    const recorded = wrapper.findAll('[data-testid="stage-recorded"]').map(line => line.text())
    expect(recorded.some(line => line.includes('Took 14 min'))).toBe(true)
    expect(recorded.some(line => line.includes('20 min so far'))).toBe(true)
    expect(wrapper.find('[data-testid="buyer-total"]').text()).toBe('Time so far 34 min')
  })

  it('titles the job from the tracker spec, never the quote boilerplate (BUG-027)', async () => {
    job = clientJob({ title: BOILERPLATE_TITLE })
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="job-title"]').text()).toBe('100 business cards, 90×55 mm, double-sided')
  })

  it('does not offer "I received it" before the parcel is dispatched', async () => {
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="buyer-receipt"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="handover-receive"]').exists()).toBe(false)
  })
})

describe('buyer job page — "I received it" (BUG-006)', () => {
  beforeEach(() => {
    job = clientJob({ status: 'delivered' })
    tracked = trackedJob('out_for_delivery', { can_confirm_completion: true })
    nextCode = 'confirm_delivery'
  })

  it('a delivered job is not shown as complete and asks for the code', async () => {
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="buyer-receipt"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="handover-receive"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('Paid. This job is complete.')
    // The handover action is never a bare one-tap button.
    expect(wrapper.findAll('button').filter(button => button.text() === 'I received it' && button.attributes('type') !== 'submit')).toHaveLength(0)
  })

  it('confirms with the typed code and shows "Your job is complete."', async () => {
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="handover-input"]').setValue('k7q 2mx')
    await wrapper.find('[data-testid="handover-receive"]').trigger('submit')
    await flushPromises()
    const sent = calls(`/managed-jobs/${MANAGED_JOB_ID}/delivery/confirm/`)
    expect(sent).toHaveLength(1)
    expect(sent[0]![1]).toMatchObject({ method: 'POST', body: { handover_code: 'K7Q2MX' } })
    expect(wrapper.find('[data-testid="receipt-done"]').text()).toBe('Your job is complete.')
    expect(wrapper.find('[data-testid="buyer-receipt"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="buyer-total"]').text()).toBe('Total time 21 min')
  })

  it('shows the attempts left on a wrong code', async () => {
    confirmResult = () => { throw apiError(400, { code: 'handover_code_mismatch', detail: 'Handover code does not match. 4 attempt(s) left.' }) }
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="handover-input"]').setValue('WRONG1')
    await wrapper.find('[data-testid="handover-receive"]').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[data-testid="handover-error"]').text()).toBe('Handover code does not match. 4 attempt(s) left.')
    expect(wrapper.find('[data-testid="buyer-receipt"]').exists()).toBe(true)
  })

  it('explains a locked job', async () => {
    confirmResult = () => { throw apiError(423, { code: 'handover_locked', detail: 'Locked.' }) }
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="handover-input"]').setValue('WRONG1')
    await wrapper.find('[data-testid="handover-receive"]').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[data-testid="handover-error"]').text()).toContain('Contact Printy support')
  })
})

describe('buyer job page — one card (batch 4 items 1, 4, 5)', () => {
  it('one card: shared status/owner, the black next-step panel inside it, code footer', async () => {
    const wrapper = await mountPage()
    await flushPromises()
    const jobCard = wrapper.find('[data-testid="job-card"]')
    expect(jobCard.exists()).toBe(true)
    expect(jobCard.find('[data-testid="job-status"]').exists()).toBe(true)
    expect(jobCard.find('[data-testid="next-step-panel"]').exists()).toBe(true)
    const footer = jobCard.find('[data-testid="job-code-footer"]')
    expect(footer.text()).toBe('QR-20261204-0007')
    expect(footer.attributes('href')).toBe('/track?code=QR-20261204-0007')
  })

  it('the receipt form ("I received it") is inside the black panel', async () => {
    tracked = trackedJob('out_for_delivery', { can_confirm_completion: true })
    nextCode = 'confirm_delivery'
    const wrapper = await mountPage()
    await flushPromises()
    expect(wrapper.find('[data-testid="next-step-panel"] [data-testid="buyer-receipt"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="buyer-receipt"]')).toHaveLength(1)
  })
})

describe('P17 buyer job detail', () => {
  it.each(['completed', 'delivered', 'in_production', 'cancelled'])('checks the exact server status: %s', async status => {
    job = clientJob({ status })
    const page = await mountPage()
    expect(page.find(`[data-reorder="${MANAGED_JOB_ID}"]`).exists()).toBe(status === 'completed')
  })
})
