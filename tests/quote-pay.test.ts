/**
 * Batch 2 item 2 — QA BUG-004: there was no way to pay from an accepted quote
 * (the quote-payment path had no caller). Full pay flow: law gate with a
 * visible reason, double-click guard, STK push + polling, success / cancelled
 * / timeout / wrong-PIN states, and a receipt.
 *
 * Status mapping mirrors printy_api payments/services.py mark_payment_failed:
 * ResultCode 1032 → cancelled, all other failures (2001 wrong PIN or
 * insufficient funds) → failed; an STK prompt nobody answered → expired.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { BLOCK_AWAITING, artwork, buyerRequest, inboxResponse, latestResponse, paidPayment } from './fixtures/quote-flow'
import * as mpesaModule from '~/stores/mpesa'
import { useClientResponsesStore } from '~/stores/responses'

mockNuxtImport('useRoute', () => () => ({ params: { slug: '3' }, query: { type: 'request' }, path: '/app/buyer/orders/3', fullPath: '/app/buyer/orders/3?type=request', meta: {} }))

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

const acceptedLatest = latestResponse({ status: 'accepted', raw_status: 'accepted' })
let request: Record<string, unknown>
let inbox: Record<string, unknown>[]
let paymentRow: Record<string, unknown>

function calls(url: string) {
  return apiMock.mock.calls.filter(([called]) => called === url)
}

beforeEach(() => {
  useClientResponsesStore().$reset()
  mpesaModule.useMpesaStore().reset()
  request = buyerRequest({ status: 'accepted', raw_status: 'closed', latest_response: acceptedLatest, artwork: artwork('uploaded', null, { approved: true }) })
  inbox = [inboxResponse({ status: 'accepted', payment: { id: 2, status: 'pending', payer_phone: null } })]
  paymentRow = { id: 2, status: 'processing', state: 'awaiting_confirmation', is_paid: false, is_terminal: false, amount: '1432.00', mpesa_receipt_number: null, confirmed_at: null }
  apiMock.mockReset()
  apiMock.mockImplementation(async (url: string) => {
    if (url === '/client/requests/3/') return request
    if (url === '/client/responses/') return inbox
    if (url === '/payments/stk-push/') {
      await new Promise(resolve => setTimeout(resolve, 5))
      return { payment_id: 2, status: 'processing', checkout_request_id: 'TEST-CR-4', merchant_request_id: 'TEST-MR-4' }
    }
    if (url === '/payments/2/') return paymentRow
    return {}
  })
})

afterEach(() => {
  mpesaModule.useMpesaStore().reset()
  vi.useRealTimers()
})

async function mountPage() {
  const Page = (await import('~/pages/app/buyer/orders/[slug].vue')).default
  const wrapper = await mountSuspended(Page)
  await flushPromises()
  return wrapper
}

describe('pay from an accepted quote — page (BUG-004)', () => {
  it('shows a Pay button for an accepted quote', async () => {
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="pay-panel"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="pay-button"]').exists()).toBe(true)
  })

  it('keeps Pay disabled with a visible reason while the manager has not approved the artwork', async () => {
    request = { ...request, artwork: artwork('uploaded', BLOCK_AWAITING) }
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="pay-button"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="pay-reason"]').text()).toBe('Waiting for your manager to approve the artwork. You can pay as soon as they do.')
  })

  it('keeps Pay disabled until a valid M-Pesa number is entered', async () => {
    const wrapper = await mountPage()
    const input = wrapper.find('[data-testid="pay-phone"]')
    await input.setValue('0712 34')
    await input.trigger('blur')
    expect(wrapper.find('[data-testid="pay-button"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="pay-reason"]').text()).toContain('Enter the M-Pesa number')
    await input.setValue('0712 345 678')
    expect(wrapper.find('[data-testid="pay-button"]').attributes('disabled')).toBeUndefined()
  })

  it('starts one STK push for the server payment (no client amount), even on double-click', async () => {
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="pay-phone"]').setValue('0712 345 678')
    const button = wrapper.find('[data-testid="pay-button"]')
    await Promise.all([button.trigger('click'), button.trigger('click')])
    await new Promise(resolve => setTimeout(resolve, 20))
    await flushPromises()
    expect(calls('/payments/stk-push/')).toHaveLength(1)
    const body = (calls('/payments/stk-push/')[0]![1] as { body: Record<string, unknown> }).body
    expect(body).toMatchObject({ payment_id: 2, phone_number: '254712345678' })
    expect(body).not.toHaveProperty('amount')
    expect(wrapper.find('[data-testid="pay-status"]').attributes('data-phase')).toBe('pending')
    expect(wrapper.find('[data-testid="pay-status"]').text()).toContain('Check your phone')
    expect(wrapper.find('[data-testid="pay-button"]').attributes('disabled')).toBeDefined()
  })

  it('shows a receipt when the payment is confirmed', async () => {
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="pay-phone"]').setValue('0712345678')
    await wrapper.find('[data-testid="pay-button"]').trigger('click')
    await new Promise(resolve => setTimeout(resolve, 20))
    paymentRow = paidPayment()
    await mpesaModule.useMpesaStore().poll()
    await flushPromises()
    const receipt = wrapper.find('[data-testid="receipt"]')
    expect(receipt.exists()).toBe(true)
    expect(receipt.text()).toContain('QJK7TEST01')
    expect(receipt.text()).toContain('1,432')
    expect(receipt.text()).toContain('QR-20261204-0003')
  })

  it.each([
    ['failed', 'failed', 'wrong PIN or not enough balance'],
    ['cancelled', 'cancelled', 'You cancelled the M-Pesa prompt'],
    ['expired', 'timeout', 'No answer from M-Pesa yet'],
  ])('server status %s → %s state with a retry', async (serverStatus, phase, copy) => {
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="pay-phone"]').setValue('0712345678')
    await wrapper.find('[data-testid="pay-button"]').trigger('click')
    await new Promise(resolve => setTimeout(resolve, 20))
    paymentRow = { ...paymentRow, status: serverStatus, is_terminal: true }
    await mpesaModule.useMpesaStore().poll()
    await flushPromises()
    const status = wrapper.find('[data-testid="pay-status"]')
    expect(status.attributes('data-phase')).toBe(phase)
    expect(status.text()).toContain(copy)
    expect(wrapper.find('[data-testid="pay-button"]').text()).toContain('Try again')
    expect(wrapper.find('[data-testid="pay-button"]').attributes('disabled')).toBeUndefined()
  })

  it('shows the receipt state straight away for an already-paid quote', async () => {
    inbox = [inboxResponse({ status: 'accepted', payment: { id: 2, status: 'paid', payer_phone: '254712345678' } })]
    request = { ...request, managed_job: { id: 2, payment_status: 'confirmed' } }
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="receipt"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="pay-button"]').exists()).toBe(false)
  })

  it('after a reload the receipt still shows the M-Pesa code and date', async () => {
    inbox = [inboxResponse({ status: 'accepted', payment: { id: 2, status: 'paid', payer_phone: '254712345678' } })]
    paymentRow = paidPayment()
    const wrapper = await mountPage()
    await flushPromises()
    expect(calls('/payments/2/')).toHaveLength(1)
    const receipt = wrapper.find('[data-testid="receipt"]').text()
    expect(receipt).toContain('QJK7TEST01')
    expect(receipt).toContain('Paid on')
  })

  it('after a reload mid-prompt it keeps waiting for the PIN instead of offering a second push', async () => {
    inbox = [inboxResponse({ status: 'accepted', payment: { id: 2, status: 'processing', payer_phone: '254712345678' } })]
    const wrapper = await mountPage()
    await flushPromises()
    expect(wrapper.find('[data-testid="pay-status"]').attributes('data-phase')).toBe('pending')
    expect(wrapper.find('[data-testid="pay-button"]').attributes('disabled')).toBeDefined()
    expect(calls('/payments/stk-push/')).toHaveLength(0)
    wrapper.unmount()
  })
})

describe('mpesa store — polling bound and guards (BUG-004)', () => {
  it('turns a prompt nobody answers into a timeout instead of polling forever', async () => {
    const store = mpesaModule.useMpesaStore()
    const timeoutMs = (mpesaModule as Record<string, unknown>).MPESA_POLL_TIMEOUT_MS as number
    expect(timeoutMs).toBeGreaterThan(0)
    const start = Date.now()
    const now = vi.spyOn(Date, 'now').mockReturnValue(start)
    await store.initiate('254712345678', 0, { paymentId: 2 })
    expect(store.phase).toBe('pending')
    now.mockReturnValue(start + timeoutMs + 1)
    await store.poll()
    expect(store.phase).toBe('timeout')
    expect(store.polling).toBe(false)
    now.mockRestore()
  })

  it('a late success after a timeout still lands on "Check again"', async () => {
    const store = mpesaModule.useMpesaStore()
    await store.initiate('254712345678', 0, { paymentId: 2 })
    store.phase = 'timeout'
    paymentRow = paidPayment()
    await store.poll()
    expect(store.phase).toBe('paid')
    expect(store.receipt).toBe('QJK7TEST01')
    expect(store.confirmedAt).toBe('2026-12-04T19:40:00Z')
  })

  it('refuses a second push while one is waiting for the PIN', async () => {
    const store = mpesaModule.useMpesaStore()
    await Promise.all([
      store.initiate('254712345678', 0, { paymentId: 2 }),
      store.initiate('254712345678', 0, { paymentId: 2 }),
    ])
    expect(calls('/payments/stk-push/')).toHaveLength(1)
  })
})
