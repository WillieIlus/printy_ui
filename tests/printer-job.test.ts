/**
 * Batch 3 items 1, 2, 5, 7 on the printer job page:
 *  - BUG-006: dispatch needs a handover code; the dead "mark completed"
 *    button (endpoint returns 400) is gone.
 *  - BUG-026: no dispatch until every printer step is done.
 *  - BUG-028: QC needs the five ticks AND a proof; ticks survive a reload.
 *  - item 2: the printer confirms the artwork at "Artwork check".
 *  - item 5: time per step and in total, straight from printer_workflow.
 *  - item 7: read-only settlement once the job is completed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { ASSIGNMENT_ID, MANAGED_JOB_ID, PRINTER_SETTLEMENT, apiError, assignment, card, completedAssignment } from './fixtures/production-flow'
import { usePrinterJobsStore } from '~/stores/printer-jobs'
import { writeQcTicks } from '~/shared/printer-stage'

mockNuxtImport('useRoute', () => () => ({ params: { slug: String(ASSIGNMENT_ID) }, query: {}, path: `/app/printer/jobs/${ASSIGNMENT_ID}`, fullPath: `/app/printer/jobs/${ASSIGNMENT_ID}`, meta: {} }))

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

let rows: Record<string, unknown>[]
let nextCode: string
let deliverResult: (body: Record<string, unknown>) => unknown

function calls(url: string) {
  return apiMock.mock.calls.filter(([called]) => called === url)
}

beforeEach(() => {
  window.localStorage.clear()
  usePrinterJobsStore().$reset()
  rows = [assignment({}, 'done')]
  nextCode = 'mark_dispatched'
  deliverResult = () => ({ ok: true })
  apiMock.mockReset()
  apiMock.mockImplementation(async (url: string, options?: { method?: string, body?: Record<string, unknown> }) => {
    if (url === '/shop/assignments/') return rows
    if (url === `/managed-jobs/${MANAGED_JOB_ID}/card/`) return card(nextCode)
    if (url === `/managed-jobs/${MANAGED_JOB_ID}/delivery/mark-delivered/`) return deliverResult(options?.body ?? {})
    if (url === `/managed-jobs/${MANAGED_JOB_ID}/settlement/`) return PRINTER_SETTLEMENT
    if (url === `/job-assignments/${ASSIGNMENT_ID}/advance/`) return rows[0]
    if (url.includes('/files')) return []
    return {}
  })
})

const mounted: Array<{ unmount: () => void }> = []
afterEach(() => { while (mounted.length) mounted.pop()!.unmount() })

async function mountPage() {
  const Page = (await import('~/pages/app/printer/jobs/[slug].vue')).default
  const wrapper = await mountSuspended(Page)
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

describe('printer job page — titles and time (BUG-027, item 5)', () => {
  it('titles the job from its spec, never the quote boilerplate', async () => {
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="job-title"]').text()).toBe('100 business cards · 90x55mm, double-sided')
  })

  it('shows planned and taken time per step and the total from the server', async () => {
    rows = [assignment({}, 'quality_check')]
    nextCode = 'pass_qc'
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="printer-total"]').text()).toBe('15 min')
    const artwork = wrapper.find('[data-testid="time-artwork_check"]').text()
    expect(artwork).toContain('Done')
    expect(artwork).toContain('1 h')
    expect(artwork).toContain('11 min')
    expect(wrapper.find('[data-testid="time-printing"]').text()).toContain('4 min')
    expect(wrapper.find('[data-testid="time-ready_for_dispatch"]').text()).toContain('Upcoming')
  })
})

describe('printer job page — dispatch with a handover code (BUG-006, BUG-026)', () => {
  it('has no "mark completed" button any more', async () => {
    const wrapper = await mountPage()
    expect(wrapper.text()).not.toMatch(/mark (job )?completed/i)
  })

  it('offers no dispatch while a printer step is still open', async () => {
    rows = [assignment({}, 'printing')]
    nextCode = 'none'
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="printer-dispatch"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="advance"]').exists()).toBe(true)
  })

  it('offers no dispatch when the job is not in a dispatchable state', async () => {
    rows = [assignment({ managed_job_status: 'assigned' }, 'done')]
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="printer-dispatch"]').exists()).toBe(false)
  })

  it('rejects a too-short code without calling the server', async () => {
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="handover-input"]').setValue('ab1')
    await wrapper.find('[data-testid="handover-dispatch"]').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[data-testid="handover-error"]').text()).toBe('The handover code must have 4 to 12 letters or digits.')
    expect(calls(`/managed-jobs/${MANAGED_JOB_ID}/delivery/mark-delivered/`)).toHaveLength(0)
  })

  it('sends the normalised code once and shows the dispatched state', async () => {
    const wrapper = await mountPage()
    deliverResult = () => {
      rows = [assignment({ managed_job_status: 'delivered', printer_action: null }, 'done')]
      return { status: 'delivered' }
    }
    await wrapper.find('[data-testid="handover-input"]').setValue('k7q-2mx')
    await wrapper.find('[data-testid="handover-dispatch"]').trigger('submit')
    await flushPromises()
    const sent = calls(`/managed-jobs/${MANAGED_JOB_ID}/delivery/mark-delivered/`)
    expect(sent).toHaveLength(1)
    expect(sent[0]![1]).toMatchObject({ method: 'POST', body: { handover_code: 'K7Q2MX' } })
    expect(wrapper.find('[data-testid="printer-dispatch"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="printer-dispatched"]').text()).toContain('Waiting for the client')
    expect(wrapper.text()).toContain('Marked dispatched with code K7Q2MX')
  })

  it('shows the server error when the code is refused', async () => {
    deliverResult = () => { throw apiError(400, { code: 'handover_code_invalid', detail: 'Handover code must be 4-12 letters or digits.' }) }
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="handover-input"]').setValue('ABCD')
    await wrapper.find('[data-testid="handover-dispatch"]').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[data-testid="handover-error"]').text()).toBe('Handover code must be 4-12 letters or digits.')
  })
})

describe('printer job page — artwork and QC (item 2, BUG-028)', () => {
  it('needs the artwork tick before "Artwork checked"', async () => {
    rows = [assignment({}, 'artwork_check')]
    nextCode = 'none'
    const wrapper = await mountPage()
    const button = () => wrapper.find('[data-testid="advance"]')
    expect(wrapper.find('[data-testid="artwork-confirm"]').exists()).toBe(true)
    expect(button().attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('Tick the artwork check first.')
    await wrapper.find('[data-testid="artwork-confirm-tick"]').setValue(true)
    expect(button().attributes('disabled')).toBeUndefined()
  })

  it('offers "I have the artwork" when the manager holds the file outside Printy', async () => {
    rows = [assignment({ artwork_available: false }, 'artwork_check')]
    const wrapper = await mountPage()
    const button = wrapper.findAll('button').find(item => item.text() === 'I have the artwork')
    expect(button).toBeDefined()
    await button!.trigger('click')
    await flushPromises()
    expect(calls(`/managed-jobs/${MANAGED_JOB_ID}/artwork/workflow/`)[0]![1]).toMatchObject({ method: 'POST', body: { action: 'printer_acknowledge' } })
  })

  it('keeps "QC passed" disabled without a proof even with all five ticks', async () => {
    rows = [assignment({ proof_status: '' }, 'quality_check')]
    writeQcTicks(ASSIGNMENT_ID, [true, true, true, true, true])
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="qc-proof"]').text()).toContain('No proof uploaded yet')
    expect(wrapper.find('[data-testid="advance"]').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('Upload a production proof before passing the quality check.')
  })

  it('restores ticks after a reload and enables QC once a proof is on file', async () => {
    rows = [assignment({ proof_status: 'uploaded' }, 'quality_check')]
    writeQcTicks(ASSIGNMENT_ID, [true, true, true, true, false])
    const wrapper = await mountPage()
    const boxes = wrapper.findAll('[data-testid="qc-checklist"] input[type="checkbox"]')
    expect(boxes.map(box => (box.element as HTMLInputElement).checked)).toEqual([true, true, true, true, false])
    expect(wrapper.find('[data-testid="advance"]').attributes('disabled')).toBeDefined()
    await boxes[4]!.trigger('change')
    expect(wrapper.find('[data-testid="advance"]').attributes('disabled')).toBeUndefined()
    expect(JSON.parse(window.localStorage.getItem('printy.printer.qc.v1') || '{}')[String(ASSIGNMENT_ID)]).toEqual([true, true, true, true, true])
  })

  it('clears the saved ticks once QC is passed', async () => {
    rows = [assignment({ proof_status: 'uploaded' }, 'quality_check')]
    writeQcTicks(ASSIGNMENT_ID, [true, true, true, true, true])
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="advance"]').trigger('click')
    await flushPromises()
    expect(calls(`/job-assignments/${ASSIGNMENT_ID}/advance/`)).toHaveLength(1)
    expect(JSON.parse(window.localStorage.getItem('printy.printer.qc.v1') || '{}')).not.toHaveProperty(String(ASSIGNMENT_ID))
  })
})

describe('printer job page — payout after completion (item 7)', () => {
  it('shows the server settlement read-only once completed', async () => {
    rows = [completedAssignment()]
    nextCode = 'none'
    const wrapper = await mountPage()
    await flushPromises()
    expect(calls(`/managed-jobs/${MANAGED_JOB_ID}/settlement/`)).toHaveLength(1)
    const payout = wrapper.find('[data-testid="payout-card"]')
    expect(payout.text()).toContain('Manual payout pending')
    expect(wrapper.find('[data-testid="payout-expected_production_payout"]').text()).toContain('570')
    expect(payout.find('input').exists()).toBe(false)
  })

  it('does not ask for a settlement before completion', async () => {
    await mountPage()
    expect(calls(`/managed-jobs/${MANAGED_JOB_ID}/settlement/`)).toHaveLength(0)
  })
})

describe('printer job page — one card (batch 4 items 1, 4, 5)', () => {
  it('one card: the next step (artwork/QC/advance) sits in the black panel; the code is in the footer', async () => {
    rows = [assignment({}, 'artwork_check')]
    nextCode = 'none'
    const wrapper = await mountPage()
    expect(wrapper.findAll('[data-testid="job-card"]')).toHaveLength(1)
    const jobCard = wrapper.find('[data-testid="job-card"]')
    const panel = jobCard.find('[data-testid="next-step-panel"]')
    expect(panel.exists()).toBe(true)
    expect(panel.find('[data-testid="artwork-confirm"]').exists()).toBe(true)
    const footer = jobCard.find('[data-testid="job-code-footer"]')
    expect(footer.text()).toBe('QR-20261204-0007')
    expect(footer.attributes('href')).toBe('/track?code=QR-20261204-0007')
    expect(wrapper.text()).not.toContain('MJ-20261204-0007')
  })

  it('status and owner come from the shared helper', async () => {
    rows = [assignment({}, 'artwork_check')]
    nextCode = 'none'
    // Live job 3 card at this moment: production / "Artwork check", owner printer.
    const live = card('none', {
      stage: { key: 'production', label: 'Production' },
      owner: { role: 'printer', label: 'Waiting on you' },
    })
    const workflow = live.jobs[0]!.workflow as Record<string, unknown>
    workflow.current = { key: 'production', label: 'Production', substate: 'Artwork check' }
    workflow.owner = { role: 'printer', label: 'Waiting on you' }
    const base = apiMock.getMockImplementation()!
    apiMock.mockImplementation(async (url: string, options?: unknown) => (url === `/managed-jobs/${MANAGED_JOB_ID}/card/` ? live : base(url, options)))
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="job-status"]').text()).toContain('Artwork check')
    expect(wrapper.find('[data-testid="job-owner"]').text()).toContain('Waiting on you')
  })
})
