import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useMpesaStore, MPESA_POLL_INTERVAL_MS, MPESA_MAX_CONSECUTIVE_POLL_ERRORS } from '~/stores/mpesa'

const { apiMock } = vi.hoisted(() => ({ apiMock: vi.fn() }))

vi.mock('~/composables/useApi', () => ({
  useApi: () => ({
    api: apiMock,
    publicApi: vi.fn(),
    publicApiNoAuth: vi.fn(),
    getMediaUrl: vi.fn(),
  }),
}))

function payment(status: string, overrides: Record<string, unknown> = {}) {
  return {
    id: 9,
    status,
    is_terminal: status !== 'initiated' && status !== 'pending',
    is_paid: status === 'paid',
    mpesa_receipt_number: '',
    result_desc: '',
    ...overrides,
  }
}

function pendingStore() {
  const store = useMpesaStore()
  store.paymentId = 9
  store.phase = 'pending'
  return store
}

describe('mpesa checkout store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    apiMock.mockReset()
    vi.useRealTimers()
  })

  it('starts at rest (phone entry)', () => {
    const store = useMpesaStore()
    expect(store.phase).toBeNull()
    expect(store.paymentId).toBeNull()
    expect(store.receipt).toBe('')
    expect(store.seconds).toBe(0)
    expect(store.errorMessage).toBe('')
    expect(store.polling).toBe(false)
  })

  it('initiate posts to the real stk-push endpoint and waits for the callback', async () => {
    apiMock.mockResolvedValueOnce(payment('pending'))
    const store = useMpesaStore()

    await store.initiate('254712345678', 1250)

    expect(apiMock).toHaveBeenCalledWith('/payments/mpesa/stk-push/', {
      method: 'POST',
      body: { phone_number: '254712345678', amount: 1250, save_phone_to_profile: true },
    })
    expect(store.paymentId).toBe(9)
    expect(store.phase).toBe('pending')
    expect(store.errorMessage).toBe('')
  })

  it('initiate does not pass a managed_job_id for demo jobs', async () => {
    apiMock.mockResolvedValueOnce(payment('pending'))
    const store = useMpesaStore()

    await store.initiate('254712345678', 1250)

    const [, options] = apiMock.mock.calls[0] as [string, { body: Record<string, unknown> }]
    expect(options.body).not.toHaveProperty('managed_job_id')
  })

  it('a managed job pays through the job endpoint and never sends an amount', async () => {
    apiMock.mockResolvedValueOnce({
      payment_id: 12,
      status: 'pending',
      checkout_request_id: 'CR_JOB',
      merchant_request_id: 'MR_JOB',
    })
    const store = useMpesaStore()

    await store.initiate('254712345678', 999999, { managedJobId: 42 })

    expect(apiMock).toHaveBeenCalledWith('/managed-jobs/42/payments/mpesa/stk-push/', {
      method: 'POST',
      body: { phone_number: '254712345678', save_phone_to_profile: true },
    })
    const [, options] = apiMock.mock.calls[0] as [string, { body: Record<string, unknown> }]
    expect(options.body).not.toHaveProperty('amount')
    expect(store.paymentSource).toBe('canonical')
    expect(store.paymentId).toBe(12)
    expect(store.phase).toBe('pending')

    apiMock.mockResolvedValueOnce(payment('pending'))
    await store.poll()
    expect(apiMock).toHaveBeenLastCalledWith('/payments/12/', {})
  })

  it('a quote retry sends payment_id so the backend reuses the failed payment', async () => {
    apiMock.mockResolvedValueOnce({
      payment_id: 7,
      status: 'processing',
      checkout_request_id: 'CR_RETRY',
      merchant_request_id: 'MR_RETRY',
    })
    const store = useMpesaStore()

    await store.initiate('254712345678', 1750, { quoteId: 3, paymentId: 7 })

    expect(apiMock).toHaveBeenCalledWith('/payments/stk-push/', {
      method: 'POST',
      body: { quote_id: 3, phone_number: '254712345678', payment_id: 7, save_phone_to_profile: true },
    })
    expect(store.paymentId).toBe(7)
    expect(store.paymentSource).toBe('canonical')
    expect(store.phase).toBe('pending')
  })

  it('initiate that cannot reach the API says nothing was sent — and only then', async () => {
    apiMock.mockRejectedValue(new Error('network down'))
    const store = useMpesaStore()

    await store.initiate('254712345678', 1250)

    expect(store.phase).toBe('error')
    expect(store.errorMessage).toContain("couldn't reach M-Pesa")
    expect(store.errorMessage).toContain('Nothing was sent to your phone')
    expect(store.paymentId).toBeNull()
  })

  it('a backend rejection shows the backend message, not a network claim', async () => {
    apiMock.mockRejectedValue({ statusCode: 400, data: { detail: 'That phone number cannot receive M-Pesa requests.' } })
    const store = useMpesaStore()

    await store.initiate('254712345678', 1250)

    expect(store.phase).toBe('error')
    expect(store.errorMessage).toBe('That phone number cannot receive M-Pesa requests.')
    expect(store.errorMessage).not.toContain("couldn't reach")
  })

  it('a server failure never claims whether money moved', async () => {
    apiMock.mockRejectedValue({ statusCode: 502, data: { detail: 'Bad gateway' } })
    const store = useMpesaStore()

    await store.initiate('254712345678', 1250)

    expect(store.phase).toBe('error')
    expect(store.errorMessage).toContain('did not finish starting')
    expect(store.errorMessage).toContain('Check your M-Pesa messages')
    expect(store.errorMessage.toLowerCase()).not.toContain('no payment was taken')
  })

  it('an already-confirmed initiate response renders as paid with a receipt', async () => {
    apiMock.mockResolvedValueOnce(payment('paid', { mpesa_receipt_number: 'SJG7K3M9Y2', is_paid: true }))
    const store = useMpesaStore()

    await store.initiate('254712345678', 1250)

    expect(store.phase).toBe('paid')
    expect(store.receipt).toBe('SJG7K3M9Y2')
    expect(store.polling).toBe(false)
  })

  it.each([
    ['paid', 'SJG7K3M9Y2'],
    ['failed', ''],
    ['cancelled', ''],
    ['needs_review', ''],
  ])('poll maps backend status %s to the right checkout state', async (status, receipt) => {
    apiMock.mockResolvedValueOnce(
      payment(status as string, receipt ? { mpesa_receipt_number: receipt, is_paid: status === 'paid' } : {}),
    )
    const store = pendingStore()

    await store.poll()

    expect(store.phase).toBe(status)
    expect(apiMock).toHaveBeenCalledWith('/payments/mpesa/9/', {})
    if (receipt) {
      expect(store.receipt).toBe(receipt)
    }
  })

  it('poll keeps waiting while the backend still says pending/initiated', async () => {
    apiMock.mockResolvedValueOnce(payment('pending'))
    const store = pendingStore()

    await store.poll()

    expect(store.phase).toBe('pending')
    expect(store.consecutivePollErrors).toBe(0)
  })

  it('a single lost poll does not fail the payment', async () => {
    apiMock.mockRejectedValue(new Error('transient'))
    const store = pendingStore()

    await store.poll()

    expect(store.phase).toBe('pending')
    expect(store.consecutivePollErrors).toBe(1)
  })

  it('repeated lost polls give up and surface an error', async () => {
    apiMock.mockRejectedValue(new Error('offline'))
    const store = pendingStore()

    for (let i = 0; i < MPESA_MAX_CONSECUTIVE_POLL_ERRORS; i += 1) {
      await store.poll()
    }

    expect(store.phase).toBe('error')
    expect(store.polling).toBe(false)
    expect(store.consecutivePollErrors).toBe(MPESA_MAX_CONSECUTIVE_POLL_ERRORS)
  })

  it('reset returns the checkout to the phone-entry screen', async () => {
    apiMock.mockResolvedValueOnce(
      payment('paid', { mpesa_receipt_number: 'SJG7K3M9Y2', is_paid: true }),
    )
    const store = useMpesaStore()
    await store.initiate('254712345678', 1250)
    store.seconds = 42

    store.reset()

    expect(store.phase).toBeNull()
    expect(store.paymentId).toBeNull()
    expect(store.receipt).toBe('')
    expect(store.seconds).toBe(0)
    expect(store.errorMessage).toBe('')
  })

  it('the waiting ticker counts elapsed seconds', async () => {
    vi.useFakeTimers()
    const store = useMpesaStore()

    store.startTicker()
    await vi.advanceTimersByTimeAsync(3000)

    expect(store.seconds).toBe(3)
    store.stopTicker()
    vi.useRealTimers()
  })

  it('polling flips to paid live when the real callback lands', async () => {
    vi.useFakeTimers()
    apiMock.mockResolvedValueOnce(payment('pending'))
    const store = useMpesaStore()
    await store.initiate('254712345678', 1250)

    store.startPolling()
    apiMock.mockResolvedValueOnce(payment('paid', { mpesa_receipt_number: 'SJG7K3M9Y2', is_paid: true }))
    await vi.advanceTimersByTimeAsync(MPESA_POLL_INTERVAL_MS)

    expect(store.phase).toBe('paid')
    expect(store.receipt).toBe('SJG7K3M9Y2')
    expect(store.polling).toBe(false)
    vi.useRealTimers()
  })
})