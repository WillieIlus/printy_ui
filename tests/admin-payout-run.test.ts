import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { useAuthStore } from '~/stores/auth'
import { useAdminStore } from '~/stores/admin'
import {
  applyRunToPreviewLines,
  blockerText,
  buildSelectionSummary,
  centsToMoneyString,
  custodyPayBadge,
  generateIdempotencyToken,
  isTerminalRunStatus,
  mergeRunIntoOutcome,
  nextPollRunIds,
  phoneStatusLabel,
  sanitizeSelection,
  type PayoutPreview,
} from '~/shared/payout-run'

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
afterEach(() => {
  while (mounted.length) mounted.pop()!.unmount()
  vi.useRealTimers()
})

beforeEach(() => {
  apiMock.mockReset()
  useAuthStore().$reset()
  useAdminStore().$reset()
  const auth = useAuthStore()
  auth.user = { id: 1, email: 'admin@printy.test', name: 'Platform Admin', role: 'super_admin', roles: ['super_admin'] } as never
  auth.activeRole = 'super_admin'
  auth.initialized = true
})

function q<T extends Element = HTMLElement>(testId: string): T | null {
  return document.querySelector<T>(`[data-testid="${testId}"]`)
}

function previewFixture(overrides: Partial<PayoutPreview> = {}): PayoutPreview {
  return {
    mode: 'sandbox',
    fee_estimate_configured: false,
    available_balance: null,
    min_amount: '0.00',
    per_txn_cap: '50000.00',
    groups: [
      {
        recipient_id: 1,
        recipient_name: 'Manager One',
        recipient_phone: '2547****001',
        phone_status: 'verified',
        roles: ['manager'],
        currency: 'KES',
        job_count: 2,
        payout_count: 2,
        payout_ids: [101, 102],
        total: '480.00',
        executable: true,
        blockers: [],
        lines: [
          { payout_id: 101, job_id: 11, job_code: 'MJ-11', amount: '240.00', role: 'manager', status: 'pending', blockers: [], retained_by_printy: '160.00' },
          { payout_id: 102, job_id: 12, job_code: 'MJ-12', amount: '240.00', role: 'manager', status: 'pending', blockers: [], retained_by_printy: '160.00' },
        ],
      },
      {
        recipient_id: 2,
        recipient_name: 'Printer Two',
        recipient_phone: '2547****002',
        phone_status: 'unverified',
        roles: ['shop'],
        currency: 'KES',
        job_count: 1,
        payout_count: 1,
        payout_ids: [201],
        total: '100.00',
        executable: false,
        blockers: [{ code: 'below_minimum', detail: 'below minimum, rolls over to next run (minimum KSh 1000)' }],
        lines: [
          { payout_id: 201, job_id: 13, job_code: 'MJ-13', amount: '100.00', role: 'shop', status: 'pending', blockers: [{ code: 'below_minimum', detail: 'below minimum, rolls over to next run (minimum KSh 1000)' }] },
        ],
      },
      {
        recipient_id: 3,
        recipient_name: 'Printer Three',
        recipient_phone: '2547****003',
        phone_status: 'unverified',
        roles: ['shop'],
        currency: 'KES',
        job_count: 1,
        payout_count: 1,
        payout_ids: [301],
        total: '500.00',
        executable: false,
        blockers: [{ code: 'recipient_phone_unverified', detail: 'The recipient has no verified valid M-Pesa phone number.' }],
        lines: [
          { payout_id: 301, job_id: 14, job_code: 'MJ-14', amount: '500.00', role: 'shop', status: 'pending', blockers: [{ code: 'recipient_phone_unverified', detail: 'The recipient has no verified valid M-Pesa phone number.' }] },
        ],
      },
    ],
    unprepared_jobs: [
      {
        job_id: 9,
        job_code: 'MJ-9',
        needs_preparing: true,
        executable: true,
        blockers: [],
        payees: [
          { role: 'manager', recipient_id: 4, recipient_name: 'Manager Four', amount: '300.00', blockers: [] },
          { role: 'shop', recipient_id: 5, recipient_name: 'Printer Five', amount: '700.00', blockers: [] },
        ],
      },
    ],
    ...overrides,
  }
}

describe('payout-run pure helpers', () => {
  it('reads custody badges from API verdict fields', () => {
    expect(custodyPayBadge({ custody_status: 'held', can_release: true })).toEqual({ status: 'ready_to_pay', label: 'Ready to pay' })
    expect(custodyPayBadge({ custody_status: 'held', can_release: false })).toEqual({ status: 'waiting_on_buyer', label: 'Waiting on buyer' })
    expect(custodyPayBadge({ custody_status: 'held', can_release: false, release_blockers: [{ code: 'x', detail: 'blocked' }] })).toEqual({ status: 'blocked', label: 'Blocked' })
    expect(custodyPayBadge({ custody_status: 'held', can_release: false, payout_hold: true })).toEqual({ status: 'blocked', label: 'Blocked' })
    expect(custodyPayBadge({ custody_status: 'released', can_release: false })).toEqual({ status: 'paid', label: 'Paid' })
  })

  it('sums selected API amounts, counts unique recipient sends, and skips blocked rows', () => {
    const preview = previewFixture()
    const summary = buildSelectionSummary(preview, [101, 102, 201, 301], [9])
    expect(summary.mode).toBe('sandbox')
    expect(summary.sendCount).toBe(3)
    expect(summary.total).toBe('1480.00')
    expect(summary.payoutIds).toEqual([101, 102])
    expect(summary.jobIds).toEqual([9])
    expect(summary.recipients.map(item => item.name)).toEqual(['Manager Four', 'Manager One', 'Printer Five'])
    const managerOne = summary.recipients.find(item => item.name === 'Manager One')!
    expect(managerOne.amount).toBe('480.00')
    expect(managerOne.payoutIds).toEqual([101, 102])
    expect(summary.recipients.find(item => item.name === 'Manager Four')?.amount).toBe('300.00')
    expect(summary.recipients.find(item => item.name === 'Printer Five')?.amount).toBe('700.00')
    expect(summary.recipients.some(item => item.name === 'Printer Two')).toBe(false)
    expect(summary.recipients.some(item => item.name === 'Printer Three')).toBe(false)
    expect(summary.feeEstimateConfigured).toBe(false)
    expect(summary.estimatedFee).toBeNull()
  })

  it('merges the same recipient across prepared and unprepared jobs and exposes fee only when configured', () => {
    const preview = previewFixture({
      fee_estimate_configured: true,
      groups: [
        {
          recipient_id: 1,
          recipient_name: 'Manager One',
          currency: 'KES',
          executable: true,
          blockers: [],
          estimated_fee: '13.00',
          lines: [{ payout_id: 101, job_id: 11, amount: '240.00', role: 'manager', status: 'pending', blockers: [] }],
        },
        {
          recipient_id: 2,
          recipient_name: 'Printer Two',
          currency: 'KES',
          executable: true,
          blockers: [],
          estimated_fee: '7.00',
          lines: [{ payout_id: 201, job_id: 13, amount: '100.00', role: 'shop', status: 'pending', blockers: [] }],
        },
      ],
      unprepared_jobs: [
        {
          job_id: 9,
          executable: true,
          blockers: [],
          estimated_fee: '5.00',
          payees: [
            { role: 'manager', recipient_id: 1, recipient_name: 'Manager One', amount: '300.00', blockers: [] },
            { role: 'shop', recipient_id: 2, recipient_name: 'Printer Two', amount: '700.00', blockers: [] },
          ],
        },
      ],
    })
    const summary = buildSelectionSummary(preview, [101, 201], [9])
    expect(summary.sendCount).toBe(2)
    expect(summary.total).toBe('1340.00')
    expect(summary.recipients.find(item => item.name === 'Manager One')?.amount).toBe('540.00')
    expect(summary.recipients.find(item => item.name === 'Printer Two')?.amount).toBe('800.00')
    expect(summary.feeEstimateConfigured).toBe(true)
    expect(summary.estimatedFee).toBe('25.00')
  })

  it('sanitizes selection to selectable API rows only', () => {
    const preview = previewFixture()
    const clean = sanitizeSelection(preview, [101, 102, 201, 301, 999], [9])
    expect(clean).toEqual({ payoutIds: [101, 102], jobIds: [9] })
  })

  it('polling stops on terminal server states', () => {
    expect(isTerminalRunStatus('released')).toBe(true)
    expect(isTerminalRunStatus('failed')).toBe(true)
    expect(isTerminalRunStatus('needs_review')).toBe(true)
    expect(isTerminalRunStatus('cancelled')).toBe(true)
    expect(isTerminalRunStatus('processing')).toBe(false)
    expect(isTerminalRunStatus('queued')).toBe(false)
    expect(nextPollRunIds([
      { status: 'processing', run_id: 77 },
      { status: 'processing', run_ids: [78, 77] },
      { status: 'released', run_id: 79 },
      { status: 'failed', run_id: 80 },
      { status: 'rejected', run_id: null },
      { status: 'processing', runs: [{ id: 81, status: 'processing' }, { id: 82, status: 'released' }] },
    ])).toEqual([77, 78, 81])
  })

  it('merges polled run detail into an outcome and preview lines', () => {
    const outcome = { status: 'processing', run_id: 77, runs: [{ run_id: 77, status: 'processing', amount: '480.00' }], payout_ids: [101] }
    const merged = mergeRunIntoOutcome(outcome, {
      id: 77,
      run_id: 77,
      status: 'released',
      receipt: 'RCPT77',
      total_amount: '480.00',
      payouts: [{ payout_id: 101, status: 'released', receipt: 'RCPT77', run_id: 77 }],
    })
    expect(merged.status).toBe('released')
    expect(merged.receipt).toBe('RCPT77')
    expect(merged.runs?.[0]?.status).toBe('released')

    const preview = previewFixture()
    applyRunToPreviewLines(preview, {
      id: 77,
      status: 'released',
      payouts: [{ payout_id: 101, status: 'released', receipt: 'RCPT77', run_id: 77 }],
    })
    expect(preview.groups?.[0]?.lines?.[0]?.status).toBe('released')
    expect(preview.groups?.[0]?.lines?.[0]?.receipt).toBe('RCPT77')
  })

  it('formats money and labels phone status tokens', () => {
    expect(centsToMoneyString(148000)).toBe('1480.00')
    expect(phoneStatusLabel('verified')).toBe('Phone verified')
    expect(phoneStatusLabel('unverified')).toBe('Phone unverified')
    expect(blockerText([{ code: 'below_minimum', detail: 'below minimum, rolls over to next run' }])).toContain('rolls over')
    expect(generateIdempotencyToken('test')).toMatch(/^test-/)
  })
})

describe('custody list cards', () => {
  it('shows server-driven payout badges and opens the job detail route', async () => {
    apiMock.mockImplementation(async (url: string) => {
      if (url === '/admin/custody/') {
        return {
          count: 4,
          page: 1,
          page_size: 20,
          total_pages: 1,
          results: [
            { job_id: 1, code: 'MJ-1', status: 'completed', payment_status: 'confirmed', custody_status: 'held', payout_hold: false, can_release: true, release_blockers: [], amounts: { client_total: '1500.00', manager_payout: '300.00', shop_payout: '1000.00', printy_fee: '200.00' }, updated_at: '2026-12-17T10:00:00Z' },
            { job_id: 2, code: 'MJ-2', status: 'ready', payment_status: 'confirmed', custody_status: 'held', payout_hold: false, can_release: false, release_blockers: [], amounts: { client_total: '1500.00', manager_payout: '300.00', shop_payout: '1000.00', printy_fee: '200.00' }, updated_at: '2026-12-17T10:00:00Z' },
            { job_id: 3, code: 'MJ-3', status: 'completed', payment_status: 'confirmed', custody_status: 'held', payout_hold: false, can_release: false, release_blockers: [{ code: 'recipient_phone_unverified', detail: 'No phone' }], amounts: { client_total: '1500.00', manager_payout: '300.00', shop_payout: '1000.00', printy_fee: '200.00' }, updated_at: '2026-12-17T10:00:00Z' },
            { job_id: 4, code: 'MJ-4', status: 'completed', payment_status: 'released', custody_status: 'released', payout_hold: false, can_release: false, release_blockers: [], amounts: { client_total: '1500.00', manager_payout: '300.00', shop_payout: '1000.00', printy_fee: '200.00' }, updated_at: '2026-12-17T10:00:00Z' },
          ],
        }
      }
      return { results: [], count: 0, total_pages: 1 }
    })
    const Page = (await import('~/pages/app/admin/custody/index.vue')).default
    const wrapper = await mountSuspended(Page, { route: '/app/admin/custody' })
    mounted.push(wrapper)
    await flushPromises()
    const text = wrapper.text()
    expect(text).toContain('Ready to pay')
    expect(text).toContain('Waiting on buyer')
    expect(text).toContain('Blocked')
    expect(text).toContain('Paid')
    const links = wrapper.findAll('a').map(link => link.attributes('href') || '')
    expect(links.some(href => href.startsWith('/app/admin/jobs/1'))).toBe(true)
    expect(links.some(href => href.startsWith('/app/admin/jobs/3'))).toBe(true)
  })
})

describe('admin job payout detail', () => {
  function jobDetailFixture() {
    return {
      id: 44,
      reference: 'MJ-44',
      title: 'Payout detail job',
      status: 'completed',
      status_label: 'Completed',
      payment_status: 'confirmed',
      payment_status_label: 'Confirmed',
      client_total: '1500.00',
      printy_fee: '160.00',
      shop_payout: '1000.00',
      manager_payout: '240.00',
      retained_by_printy: '160.00',
      source_quote_request: null,
      source_quote_request_id: null,
      card: { jobs: [{ id: 44, thread: [], ticket: null }] },
      money_summary: {
        totals: { client_total: '1500.00', client_paid: '1500.00', shop_payout: '1000.00', manager_payout: '240.00', printy_fee: '160.00', released: '240.00', unallocated: '0.00', payouts_within_client_total: true },
        holds: { payout_hold: false, dispute_open: false, rush_premium_status: 'none' },
      },
      custody: {
        custody_status: 'held',
        payment_status: 'confirmed',
        payout_hold: false,
        can_release: false,
        release_blockers: [{ code: 'recipient_phone_unverified', detail: 'The printer has no verified valid M-Pesa phone number.' }],
        amounts: { client_total: '1500.00', shop_payout: '1000.00', manager_payout: '240.00', printy_fee: '160.00' },
      },
      payouts: [
        { id: 101, payout_id: 101, role: 'manager', recipient_role: 'manager', name: 'Manager One', recipient_name: 'Manager One', amount: '240.00', status: 'released', receipt: 'RCPT-MANAGER', run_id: 501, transfer_reference: 'RCPT-MANAGER', released_at: '2026-12-17T09:00:00Z' },
        { id: 102, payout_id: 102, role: 'shop', recipient_role: 'shop', name: 'Printer One', recipient_name: 'Printer One', amount: '1000.00', status: 'pending', receipt: '', run_id: null, waiting_reason: 'recipient_phone_unverified', waiting_detail: 'The printer has no verified valid M-Pesa phone number.', failure_reason: '' },
      ],
      payments: [],
      files: [],
      events: [],
      audit_history: [],
    }
  }

  it('shows the API split, recipient lines, receipt/blocker and executes single-line release + external mark', async () => {
    apiMock.mockImplementation(async (url: string, options?: { method?: string; body?: Record<string, unknown> }) => {
      if (url === '/admin/jobs/44/') return jobDetailFixture()
      if (url === '/admin/payout-run/execute/' && options?.method === 'POST') {
        return { idempotency_token: options.body?.idempotency_token, replayed: false, outcomes: [{ recipient: 2, run_id: 601, amount: '1000.00', status: 'processing', reason: '', payout_ids: [102] }] }
      }
      if (url === '/admin/payout-run/mark-paid-externally/' && options?.method === 'POST') {
        return { marked: 1, results: [{ id: 102, status: 'released' }] }
      }
      return {}
    })
    const Page = (await import('~/pages/app/admin/jobs/[id].vue')).default
    const wrapper = await mountSuspended(Page, { route: '/app/admin/jobs/44' })
    mounted.push(wrapper)
    await flushPromises()
    await flushPromises()
    const text = wrapper.text()
    expect(text).toContain('Shop')
    expect(text).toContain('Manager')
    expect(text).toContain('Retained by Printy')
    expect(text).toContain('Client total')
    expect(text).toContain('KSh 1,000')
    expect(text).toContain('KSh 1,500')
    expect(text).toContain('Printer One')
    expect(text).toContain('Manager One')
    expect(text).toContain('Receipt: RCPT-MANAGER')
    expect(text).toContain('The printer has no verified valid M-Pesa phone number.')
    expect(text).toContain('Release to Printer One')
    expect(text).toContain('Sends one payment now (a fee applies per send)')
    expect(text).toContain('Mark paid externally')

    await wrapper.find('[data-testid="payout-release-102"]').trigger('click')
    await flushPromises()
    const executeCall = apiMock.mock.calls.find(([url, opts]) => url === '/admin/payout-run/execute/' && opts?.method === 'POST')
    expect(executeCall).toBeTruthy()
    const executeBody = (executeCall![1] as { body: Record<string, unknown> }).body
    expect(executeBody.payout_ids).toEqual([102])
    expect(executeBody.job_ids).toEqual([])
    expect(typeof executeBody.idempotency_token).toBe('string')
    // No optimistic paid status: the server fixture still says pending after reload.
    expect(wrapper.text()).toContain('Pending')
    expect(wrapper.text()).not.toContain('Receipt: undefined')

    const externalButton = wrapper.find('[data-testid="payout-external-102"]')
    await externalButton.trigger('click')
    await flushPromises()
    const refInput = q<HTMLInputElement>('payout-external-reference')
    expect(refInput).toBeTruthy()
    const submit = q<HTMLButtonElement>('payout-external-submit')
    expect(submit?.disabled).toBe(true)
    refInput!.value = 'BANK-REF-99'
    refInput!.dispatchEvent(new Event('input'))
    await flushPromises()
    q<HTMLButtonElement>('payout-external-submit')!.click()
    await flushPromises()
    const externalCall = apiMock.mock.calls.find(([url, opts]) => url === '/admin/payout-run/mark-paid-externally/' && opts?.method === 'POST')
    expect(externalCall).toBeTruthy()
    expect((externalCall![1] as { body: Record<string, unknown> }).body).toEqual({ payout_ids: [102], reference: 'BANK-REF-99' })
  })
})

describe('admin payout-run page', () => {
  it('shows mode banner, server groups, disabled blocked rows, selection footer and below-min external mark', async () => {
    const preview = previewFixture()
    const markCalls: Array<Record<string, unknown>> = []
    apiMock.mockImplementation(async (url: string, options?: { method?: string; body?: Record<string, unknown> }) => {
      if (url === '/admin/payout-run/') return preview
      if (url === '/admin/payout-run/mark-paid-externally/' && options?.method === 'POST') {
        markCalls.push(options.body || {})
        return { marked: 1, results: [] }
      }
      return {}
    })
    const Page = (await import('~/pages/app/admin/payout-run.vue')).default
    const wrapper = await mountSuspended(Page, { route: '/app/admin/payout-run' })
    mounted.push(wrapper)
    await flushPromises()
    const text = wrapper.text()
    expect(wrapper.find('[data-testid="payout-mode-banner"]').text()).toContain('SANDBOX')
    expect(wrapper.find('[data-testid="payout-mode-banner"]').classes()).toContain('bg-amber-soft')
    expect(text).not.toContain('Available balance')
    expect(wrapper.find('[data-testid="payout-run-footer"]').text()).toContain('Fee estimate not configured')
    expect(text).toContain('Manager One')
    expect(text).toContain('Rolls over to next run')
    expect(text).toContain('The recipient has no verified valid M-Pesa phone number.')
    expect(text).toContain('MJ-9')
    expect(text).toContain('needs preparing')

    expect((wrapper.find('[data-testid="payout-group-checkbox-2"]').element as HTMLInputElement).disabled).toBe(true)
    expect((wrapper.find('[data-testid="payout-group-checkbox-3"]').element as HTMLInputElement).disabled).toBe(true)

    await wrapper.find('[data-testid="payout-group-toggle-1"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="payout-line-checkbox-101"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="payout-line-checkbox-102"]').exists()).toBe(true)

    // Group checkbox selects all eligible jobs in the group.
    await wrapper.find('[data-testid="payout-group-checkbox-1"]').setValue(true)
    await flushPromises()
    expect(wrapper.find('[data-testid="payout-run-footer"]').text()).toContain('KSh 480')
    expect(wrapper.find('[data-testid="payout-run-footer"]').text()).toContain('1 recipient (= 1 send)')

    // Unprepared job is selectable and adds both payees / sends.
    await wrapper.find('[data-testid="payout-unprepared-checkbox-9"]').setValue(true)
    await flushPromises()
    const footer = wrapper.find('[data-testid="payout-run-footer"]').text()
    expect(footer).toContain('KSh 1,480')
    expect(footer).toContain('3 recipients (= 3 sends)')

    // Confirm sheet lists each recipient and amount and the sandbox mode.
    await wrapper.find('[data-testid="payout-send-selected"]').trigger('click')
    await flushPromises()
    const sheetText = q('payout-run-confirm-sheet')?.textContent?.replace(/\s+/g, ' ') || document.body.textContent?.replace(/\s+/g, ' ') || ''
    expect(sheetText).toContain('Manager One')
    expect(sheetText).toContain('Manager Four')
    expect(sheetText).toContain('Printer Five')
    expect(sheetText).toContain('KSh 1,480')
    expect(sheetText).toContain('3 recipients')
    expect(sheetText).toContain('SANDBOX')
    // close sheet
    const sheetButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-testid="payout-run-confirm-sheet"] button'))
    sheetButtons.find(button => button.textContent?.trim() === 'Cancel')?.click()
    await flushPromises()

    // Below-minimum group can still be marked paid externally.
    await wrapper.find('[data-testid="payout-external-group-2"]').trigger('click')
    await flushPromises()
    const refInput = q<HTMLInputElement>('payout-external-reference')
    expect(refInput).toBeTruthy()
    refInput!.value = 'MANUAL-REF-2'
    refInput!.dispatchEvent(new Event('input'))
    await flushPromises()
    q<HTMLButtonElement>('payout-external-submit')!.click()
    await flushPromises()
    expect(markCalls).toEqual([{ payout_ids: [201], reference: 'MANUAL-REF-2' }])
  })

  it('LIVE banner is visibly distinct from SANDBOX and empty state says Nothing ready to pay', async () => {
    apiMock.mockImplementation(async (url: string) => {
      if (url === '/admin/payout-run/') {
        return { mode: 'live', fee_estimate_configured: false, available_balance: null, groups: [], unprepared_jobs: [], min_amount: '0.00', per_txn_cap: '50000.00' }
      }
      return {}
    })
    const Page = (await import('~/pages/app/admin/payout-run.vue')).default
    const wrapper = await mountSuspended(Page, { route: '/app/admin/payout-run' })
    mounted.push(wrapper)
    await flushPromises()
    const banner = wrapper.find('[data-testid="payout-mode-banner"]')
    expect(banner.text()).toContain('LIVE')
    expect(banner.classes()).toContain('bg-red')
    expect(wrapper.text()).toContain('Nothing ready to pay.')
  })

  it('confirm send generates one token, disables button and double taps never send twice', async () => {
    const preview = previewFixture({ unprepared_jobs: [] })
    let resolveExecute: ((value: unknown) => void) | null = null
    const executePromise = new Promise((resolve) => { resolveExecute = resolve })
    apiMock.mockImplementation(async (url: string, options?: { method?: string }) => {
      if (url === '/admin/payout-run/') return preview
      if (url === '/admin/payout-run/execute/' && options?.method === 'POST') return executePromise
      return {}
    })
    const Page = (await import('~/pages/app/admin/payout-run.vue')).default
    const wrapper = await mountSuspended(Page, { route: '/app/admin/payout-run' })
    mounted.push(wrapper)
    await flushPromises()
    await wrapper.find('[data-testid="payout-group-toggle-1"]').trigger('click')
    await flushPromises()
    await wrapper.find('[data-testid="payout-line-checkbox-101"]').setValue(true)
    await flushPromises()
    await wrapper.find('[data-testid="payout-send-selected"]').trigger('click')
    await flushPromises()
    const confirmButton = q<HTMLButtonElement>('payout-confirm-send')!
    expect(confirmButton).toBeTruthy()
    confirmButton.click()
    confirmButton.click()
    await flushPromises()
    const executeCalls = apiMock.mock.calls.filter(([url, opts]) => url === '/admin/payout-run/execute/' && opts?.method === 'POST')
    expect(executeCalls).toHaveLength(1)
    expect(confirmButton.disabled).toBe(true)
    const body = (executeCalls[0]![1] as { body: Record<string, unknown> }).body
    expect(body.payout_ids).toEqual([101])
    expect(body.job_ids).toEqual([])
    expect(typeof body.idempotency_token).toBe('string')
    expect(String(body.idempotency_token)).not.toBe('')
    resolveExecute!({ idempotency_token: body.idempotency_token, outcomes: [{ recipient: 1, recipient_id: 1, recipient_name: 'Manager One', amount: '240.00', status: 'processing', run_id: 77, run_ids: [77], runs: [{ run_id: 77, status: 'processing' }], payout_ids: [101] }] })
    await flushPromises()
    await flushPromises()
    const outcomes = wrapper.find('[data-testid="payout-outcomes"]').text()
    expect(outcomes).toContain('Manager One')
    expect(outcomes).toContain('Processing')
  })

  it('polls each run every 4s, stops on a terminal state and updates chips in place', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const preview = previewFixture({ unprepared_jobs: [] })
    let runDetailCalls = 0
    apiMock.mockImplementation(async (url: string, options?: { method?: string }) => {
      if (url === '/admin/payout-run/') return preview
      if (url === '/admin/payout-run/execute/' && options?.method === 'POST') {
        return { outcomes: [{ recipient: 1, recipient_id: 1, recipient_name: 'Manager One', amount: '240.00', status: 'processing', run_id: 77, run_ids: [77], runs: [{ run_id: 77, status: 'processing' }], payout_ids: [101] }] }
      }
      if (url === '/admin/payout-run/77/') {
        runDetailCalls += 1
        if (runDetailCalls === 1) {
          return { id: 77, run_id: 77, status: 'processing', payouts: [{ payout_id: 101, status: 'processing', run_id: 77 }] }
        }
        return { id: 77, run_id: 77, status: 'released', receipt: 'RCPT-77', payouts: [{ payout_id: 101, status: 'released', receipt: 'RCPT-77', run_id: 77 }] }
      }
      return {}
    })
    const Page = (await import('~/pages/app/admin/payout-run.vue')).default
    const wrapper = await mountSuspended(Page, { route: '/app/admin/payout-run' })
    mounted.push(wrapper)
    await flushPromises()
    await wrapper.find('[data-testid="payout-group-toggle-1"]').trigger('click')
    await flushPromises()
    await wrapper.find('[data-testid="payout-line-checkbox-101"]').setValue(true)
    await flushPromises()
    await wrapper.find('[data-testid="payout-send-selected"]').trigger('click')
    await flushPromises()
    q<HTMLButtonElement>('payout-confirm-send')!.click()
    await flushPromises()
    await flushPromises()
    expect(runDetailCalls).toBe(0)
    await vi.advanceTimersByTimeAsync(4000)
    await flushPromises()
    expect(runDetailCalls).toBe(1)
    expect(wrapper.find('[data-testid="payout-outcomes"]').text()).toContain('Processing')
    await vi.advanceTimersByTimeAsync(4000)
    await flushPromises()
    expect(runDetailCalls).toBe(2)
    expect(wrapper.find('[data-testid="payout-outcomes"]').text()).toContain('Released')
    await vi.advanceTimersByTimeAsync(20000)
    await flushPromises()
    expect(runDetailCalls).toBe(2)
  })

  it('extends admin navigation with /app/admin/payout-run', async () => {
    const { ADMIN_NAV_LINKS, ADMIN_LIST_PATHS } = await import('~/shared/admin')
    expect(ADMIN_LIST_PATHS['payout-run']).toBe('/app/admin/payout-run')
    expect(ADMIN_NAV_LINKS.some(link => link.to === '/app/admin/payout-run')).toBe(true)
    const router = useNuxtApp().$router
    expect(router.resolve('/app/admin/payout-run').matched.length).toBeGreaterThan(0)
  })
})
