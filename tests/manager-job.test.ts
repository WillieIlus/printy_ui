/**
 * Batch 3 on the manager job page:
 *  - BUG-006: handover actions (coordinate_delivery / mark_dispatched) open
 *    the handover-code form; a code is sent with the action.
 *  - BUG-026: no dispatch at "assigned"; only in_production|finishing|ready.
 *  - BUG-025: artwork buttons only when the backend would accept them.
 *  - BUG-027: title from the spec, not the quote boilerplate.
 *  - item 7: read-only settlement + split after completion; "delivered" is
 *    not completed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { MANAGED_JOB_ID, MANAGER_SETTLEMENT, MANAGER_SPLIT, apiError, card, managerJob } from './fixtures/production-flow'
import { useManagerStore } from '~/stores/manager'

mockNuxtImport('useRoute', () => () => ({ params: { slug: String(MANAGED_JOB_ID) }, query: {}, path: `/app/manager/jobs/${MANAGED_JOB_ID}`, fullPath: `/app/manager/jobs/${MANAGED_JOB_ID}`, meta: {} }))

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

const SPEC = { product_type: 'business_card', quantity: 100, size_label: '90x55mm', print_sides: 'DUPLEX' }

let job: Record<string, unknown>
let nextCode: string
let performResult: (body: Record<string, unknown>) => unknown

const mounted: Array<{ unmount: () => void }> = []
afterEach(() => { while (mounted.length) mounted.pop()!.unmount() })

function calls(url: string) {
  return apiMock.mock.calls.filter(([called]) => called === url)
}

beforeEach(() => {
  useManagerStore().$reset()
  job = managerJob()
  nextCode = 'coordinate_delivery'
  performResult = () => ({ applied: true, code: nextCode, card: card('none') })
  apiMock.mockReset()
  apiMock.mockImplementation(async (url: string, options?: { body?: Record<string, unknown> }) => {
    if (url === `/managed-jobs/${MANAGED_JOB_ID}/card/`) return card(nextCode)
    if (url === `/dashboard/partner/jobs/${MANAGED_JOB_ID}/`) return { role: 'manager', job, settlement: MANAGER_SPLIT, canonical: { spec_summary: SPEC } }
    if (url === `/managed-jobs/${MANAGED_JOB_ID}/actions/next/`) return performResult(options?.body ?? {})
    if (url === `/managed-jobs/${MANAGED_JOB_ID}/delivery/mark-delivered/`) return { status: 'delivered' }
    if (url === `/managed-jobs/${MANAGED_JOB_ID}/settlement/`) return MANAGER_SETTLEMENT
    if (url.includes('production-shops') || url.includes('/files')) return []
    return {}
  })
})

async function mountPage() {
  const Page = (await import('~/pages/app/manager/jobs/[slug].vue')).default
  const wrapper = await mountSuspended(Page)
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

describe('manager job page — title (BUG-027)', () => {
  it('uses the spec, not the quote boilerplate', async () => {
    const wrapper = await mountPage()
    expect(wrapper.find('h1').text()).toBe('100 business cards · 90x55mm, double-sided')
    expect(wrapper.text()).not.toContain('has done the pricing for you')
  })
})

describe('manager job page — handover (BUG-006)', () => {
  it('shows the handover form instead of a one-tap button for coordinate_delivery', async () => {
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="handover-dispatch"]').exists()).toBe(true)
    expect(wrapper.findAll('button').some(button => button.text() === 'Coordinate delivery' && button.attributes('type') !== 'submit')).toBe(false)
  })

  it('sends the code with the card action', async () => {
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="handover-dispatch"] [data-testid="handover-input"]').setValue('ab12cd')
    await wrapper.find('[data-testid="handover-dispatch"]').trigger('submit')
    await flushPromises()
    const sent = calls(`/managed-jobs/${MANAGED_JOB_ID}/actions/next/`)
    expect(sent).toHaveLength(1)
    expect(sent[0]![1]).toMatchObject({ method: 'POST', body: { code: 'coordinate_delivery', handover_code: 'AB12CD' } })
    expect(wrapper.text()).toContain('Marked dispatched. The client completes the job with the handover code.')
  })

  it('shows the server reason when the code is refused', async () => {
    performResult = () => { throw apiError(400, { code: 'handover_code_required', detail: '' }) }
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="handover-dispatch"] [data-testid="handover-input"]').setValue('ABCD')
    await wrapper.find('[data-testid="handover-dispatch"]').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[data-testid="handover-error"]').text()).toBe('Enter the handover code that goes with the parcel.')
  })
})

describe('manager job page — dispatch only when allowed (BUG-026)', () => {
  it('no dispatch card at "assigned"', async () => {
    job = managerJob({ status: 'assigned' })
    nextCode = 'none'
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="manager-dispatch"]').exists()).toBe(false)
    expect(wrapper.text()).not.toMatch(/mark delivered/i)
  })

  it('dispatch card with the code form when the job is in production', async () => {
    job = managerJob({ status: 'in_production' })
    nextCode = 'none'
    const wrapper = await mountPage()
    const panel = wrapper.find('[data-testid="manager-dispatch"]')
    expect(panel.exists()).toBe(true)
    await panel.find('[data-testid="handover-input"]').setValue('K7Q2MX')
    await panel.find('form').trigger('submit')
    await flushPromises()
    expect(calls(`/managed-jobs/${MANAGED_JOB_ID}/delivery/mark-delivered/`)[0]![1]).toMatchObject({ method: 'POST', body: { handover_code: 'K7Q2MX' } })
  })

  it('a delivered job reads "waiting for the client", not completed', async () => {
    job = managerJob({ status: 'delivered' })
    nextCode = 'none'
    const wrapper = await mountPage()
    // Batch 4: the shared vocabulary (shared/job-status) words this the same on every desk.
    expect(wrapper.find('[data-testid="job-status"]').text()).toContain("Dispatched · waiting for the buyer's handover code")
    expect(wrapper.find('[data-testid="job-status"]').text()).not.toContain('Completed')
    // Batch 4 item 2: one settlement read for the earnings line; the payout card waits for completion.
    expect(calls(`/managed-jobs/${MANAGED_JOB_ID}/settlement/`)).toHaveLength(1)
    expect(wrapper.find('[data-testid="payout-pending"]').exists()).toBe(true)
  })
})

describe('manager job page — artwork buttons (BUG-025)', () => {
  it('no artwork buttons once production started', async () => {
    job = managerJob({ status: 'in_production' })
    nextCode = 'none'
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="artwork-actions"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="artwork-no-actions"]').exists()).toBe(true)
  })

  it('only accept/decline for a claimed artwork', async () => {
    job = managerJob({ status: 'payment_confirmed', artwork_uploaded: false, artwork_workflow: { source: 'manager_holds', claim_state: 'claimed', stage_owner: 'manager' } })
    nextCode = 'none'
    const wrapper = await mountPage()
    const labels = wrapper.findAll('[data-testid="artwork-actions"] button').map(button => button.text())
    expect(labels).toEqual(['Accept artwork', 'Request a fix'])
  })

  it('only "I hold the artwork" when nothing is uploaded or claimed', async () => {
    job = managerJob({ status: 'payment_confirmed', artwork_uploaded: false, artwork_workflow: { source: 'none', claim_state: 'none' } })
    nextCode = 'none'
    const wrapper = await mountPage()
    expect(wrapper.findAll('[data-testid="artwork-actions"] button').map(button => button.text())).toEqual(['I hold the artwork'])
  })
})

describe('manager job page — payout after completion (item 7)', () => {
  it('shows the server status, payout, fee and split read-only', async () => {
    job = managerJob({ status: 'completed' })
    nextCode = 'none'
    const wrapper = await mountPage()
    await flushPromises()
    expect(wrapper.find('[data-testid="payout-status"]').text()).toBe('Manual payout pending')
    expect(wrapper.find('[data-testid="payout-expected_manager_payout"]').text()).toContain('137')
    expect(wrapper.find('[data-testid="payout-printy_fee"]').text()).toContain('91')
    const split = wrapper.find('[data-testid="settlement-split"]').text()
    expect(split).toContain('798')
    expect(split).toContain('570')
    expect(wrapper.find('[data-testid="payout-card"] input').exists()).toBe(false)
    // Batch 4 item 2 (BUG-019): no computed margin; earnings = the settlement figure.
    expect(wrapper.text()).not.toMatch(/margin/i)
    expect(wrapper.find('[data-testid="manager-earnings-value"]').text()).toContain('137')
  })
})

describe('manager job page — one card (batch 4 items 1, 4, 5)', () => {
  it('one card holds the status, the black next-step panel and the job code footer', async () => {
    job = managerJob({ status: 'in_production' })
    nextCode = 'coordinate_delivery'
    const wrapper = await mountPage()
    expect(wrapper.findAll('[data-testid="job-card"]')).toHaveLength(1)
    const jobCard = wrapper.find('[data-testid="job-card"]')
    expect(jobCard.find('[data-testid="job-status"]').exists()).toBe(true)
    expect(jobCard.find('[data-testid="job-owner"]').exists()).toBe(true)
    expect(jobCard.find('[data-testid="next-step-panel"]').exists()).toBe(true)
    const footer = jobCard.find('[data-testid="job-code-footer"]')
    expect(footer.text()).toBe('QR-20261204-0007')
    expect(footer.attributes('href')).toBe('/track?code=QR-20261204-0007')
    // The code is the QR- reference on every desk, never the MJ- one.
    expect(wrapper.text()).not.toContain('MJ-20261204-0007')
  })

  it('the earnings line equals the settlement the API returns (BUG-019)', async () => {
    job = managerJob({ status: 'in_production' })
    nextCode = 'none'
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="manager-earnings-value"]').text()).toContain('137')
    expect(wrapper.find('[data-testid="manager-earnings-value"]').text()).not.toContain('228')
  })
})
