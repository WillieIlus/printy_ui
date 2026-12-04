import { defineStore } from 'pinia'
import { useApi } from '~/composables/useApi'
import { useAuthStore } from '~/stores/auth'
import { getApiErrorMessage } from '~/shared/api'
import { API } from '~/shared/api-paths'

/**
 * Buyer-facing M-Pesa checkout (Phase 7.5a): real STK push + callback polling.
 *
 * The checkout no longer simulates the Daraja round-trip with timeouts. It posts
 * to `/payments/mpesa/stk-push/`, then polls `/payments/mpesa/{id}/` until the
 * payment reaches a terminal state — the callback arrives on the backend from
 * Safaricom asynchronously, so the frontend can only ever *observe* paid.
 *
 * `error` is deliberately distinct from `failed`/`cancelled`: the push never
 * reached a pending state we can watch. The message states only what the client
 * can know (audit C): the backend's own error, an unknown result after a server
 * failure, or — only when nothing was ever sent — that no money moved.
 */

export type MpesaCheckoutPhase =
  | 'initiated'
  | 'pending'
  | 'paid'
  | 'failed'
  | 'cancelled'
  | 'needs_review'
  | 'timeout'
  | 'error'

interface MpesaPaymentRead {
  id: number
  status: string
  is_terminal: boolean
  is_paid: boolean
  mpesa_receipt_number: string | null
  result_desc: string
  amount?: string | number | null
  confirmed_at?: string | null
}

interface MpesaStkPushRead {
  payment_id: number
  status: string
  checkout_request_id: string
  merchant_request_id: string
}

type PaymentSource = 'mpesa_payments' | 'canonical'

export const MPESA_POLL_INTERVAL_MS = 3000
export const MPESA_MAX_CONSECUTIVE_POLL_ERRORS = 3
/** Batch 2: stop watching after this long and say so, instead of spinning
 *  forever. Safaricom's own STK prompt expires in about a minute. */
export const MPESA_POLL_TIMEOUT_MS = 120_000

let tickerTimer: number | null = null
let pollTimer: number | null = null

export const useMpesaStore = defineStore('mpesa', {
  state: () => ({
    phase: null as MpesaCheckoutPhase | null,
    paymentId: null as number | null,
    receipt: '' as string,
    seconds: 0 as number,
    errorMessage: '' as string,
    consecutivePollErrors: 0,
    polling: false,
    paymentSource: 'mpesa_payments' as PaymentSource,
    amount: '' as string,
    confirmedAt: '' as string,
    startedAt: 0 as number,
  }),
  getters: {
    terminal(state): boolean {
      return (
        state.phase === 'paid' ||
        state.phase === 'failed' ||
        state.phase === 'cancelled' ||
        state.phase === 'timeout' ||
        state.phase === 'needs_review'
      )
    },
    /** A push is being started or awaits the PIN: never start a second one. */
    inFlight(state): boolean {
      return state.phase === 'initiated' || state.phase === 'pending'
    },
  },
  actions: {
    reset() {
      this.stop()
      this.phase = null
      this.paymentId = null
      this.receipt = ''
      this.seconds = 0
      this.errorMessage = ''
      this.consecutivePollErrors = 0
      this.paymentSource = 'mpesa_payments'
      this.amount = ''
      this.confirmedAt = ''
      this.startedAt = 0
    },
    async initiate(
      phoneNumber: string,
      amount: number,
      options: { managedJobId?: number | null; quoteId?: number | null; paymentId?: number | null } = {},
    ) {
      const { api } = useApi()
      const auth = useAuthStore()
      const { managedJobId, quoteId, paymentId } = options
      // Double-click / double-tap guard: one STK prompt at a time.
      if (this.inFlight) return
      this.stop()
      this.paymentId = null
      this.receipt = ''
      this.seconds = 0
      this.errorMessage = ''
      this.consecutivePollErrors = 0
      this.amount = ''
      this.confirmedAt = ''
      this.startedAt = Date.now()
      this.phase = 'initiated'
      try {
        if (quoteId || paymentId) {
          this.paymentSource = 'canonical'
          const payment = await api<MpesaStkPushRead>(API.payments.stkPush, {
            method: 'POST',
            body: {
              ...(quoteId ? { quote_id: quoteId } : {}),
              phone_number: phoneNumber,
              save_phone_to_profile: true,
              ...(paymentId ? { payment_id: paymentId } : {}),
            },
          })
          this.paymentId = payment.payment_id
          auth.updateProfile({ phone: phoneNumber })
          this.applyStatus({
            id: payment.payment_id,
            status: payment.status,
            is_terminal: payment.status === 'paid' || payment.status === 'failed' || payment.status === 'cancelled',
            is_paid: payment.status === 'paid',
            mpesa_receipt_number: '',
            result_desc: '',
          })
        } else if (managedJobId) {
          // Law 7.1 / prompt item 4: the client never supplies the amount. The
          // managed-job endpoint loads the current server-side price and starts
          // the STK push from the pending payment it finds on the job.
          this.paymentSource = 'canonical'
          const payment = await api<MpesaStkPushRead>(API.managedJobs.mpesaStkPush(managedJobId), {
            method: 'POST',
            body: {
              phone_number: phoneNumber,
              save_phone_to_profile: true,
            },
          })
          this.paymentId = payment.payment_id
          auth.updateProfile({ phone: phoneNumber })
          this.applyStatus({
            id: payment.payment_id,
            status: payment.status,
            is_terminal: payment.status === 'paid' || payment.status === 'failed' || payment.status === 'cancelled',
            is_paid: payment.status === 'paid',
            mpesa_receipt_number: '',
            result_desc: '',
          })
        } else {
          this.paymentSource = 'mpesa_payments'
          const payment = await api<MpesaPaymentRead>(API.payments.mpesaStkPush, {
            method: 'POST',
            body: {
              phone_number: phoneNumber,
              amount,
              save_phone_to_profile: true,
            },
          })
          this.paymentId = payment.id
          auth.updateProfile({ phone: phoneNumber })
          this.applyStatus(payment)
        }
      } catch (error) {
        /* Audit C: three honest error classes. The backend's own message when
           it answered (validation, session, quote state); "unknown result" when
           the server failed after dispatch — never assert that no payment was
           taken there; and a safe "nothing was sent" only when the request
           never got a response at all. */
        this.phase = 'error'
        const status = (error as { statusCode?: number; response?: { status?: number } })?.statusCode
          ?? (error as { response?: { status?: number } })?.response?.status
        const detail = getApiErrorMessage(error, '')
        if (detail && status && status < 500) {
          this.errorMessage = detail
        } else if (status && status >= 500) {
          this.errorMessage =
            'The payment request did not finish starting. Check your M-Pesa messages for a receipt before you retry.'
        } else {
          this.errorMessage =
            "We couldn't reach M-Pesa. Nothing was sent to your phone and no money moved. Please try again."
        }
      }
    },
    /**
     * Batch 2: pick up a canonical payment after a page load. A paid one fills
     * the receipt (code + date); one still waiting for the PIN resumes polling
     * so the buyer cannot push a second prompt by refreshing.
     */
    async resume(paymentId: number) {
      this.reset()
      this.paymentId = paymentId
      this.paymentSource = 'canonical'
      this.startedAt = Date.now()
      await this.poll()
      if (this.phase === 'pending') {
        this.startTicker()
        this.startPolling()
      }
    },
    async poll() {
      if (this.paymentId == null) {
        return
      }
      const { api } = useApi()
      try {
        const payment = await api<MpesaPaymentRead>(
          this.paymentSource === 'canonical'
            ? API.payments.paymentDetail(this.paymentId)
            : API.payments.mpesaDetail(this.paymentId),
          {},
        )
        this.applyStatus(payment)
        if (this.phase === 'pending' && this.startedAt && Date.now() - this.startedAt >= MPESA_POLL_TIMEOUT_MS) {
          this.stop()
          this.phase = 'timeout'
        }
      } catch {
        this.consecutivePollErrors += 1
        if (this.consecutivePollErrors >= MPESA_MAX_CONSECUTIVE_POLL_ERRORS) {
          this.stop()
          this.phase = 'error'
          this.errorMessage =
            'We lost the live link while watching your payment. Check your M-Pesa message for a receipt; if you got one your order is safe. Tap Try again to continue.'
        }
      }
    },
    applyStatus(payment: MpesaPaymentRead) {
      this.paymentId = payment.id
      switch (payment.status) {
        case 'paid':
          this.phase = 'paid'
          this.receipt = payment.mpesa_receipt_number || this.receipt
          this.amount = payment.amount != null ? String(payment.amount) : this.amount
          this.confirmedAt = payment.confirmed_at || this.confirmedAt
          this.stop()
          break
        case 'failed':
          this.phase = 'failed'
          this.stop()
          break
        case 'cancelled':
          this.phase = 'cancelled'
          this.stop()
          break
        case 'expired':
          // The prompt timed out on the phone: nobody cancelled anything.
          this.phase = 'timeout'
          this.stop()
          break
        case 'needs_review':
          this.phase = 'needs_review'
          this.stop()
          break
        default:
          // 'initiated' / 'pending' / 'processing' — the callback has not landed yet.
          this.phase = 'pending'
          this.consecutivePollErrors = 0
      }
    },
    startTicker() {
      this.stopTicker()
      if (!import.meta.client) {
        return
      }
      tickerTimer = window.setInterval(() => {
        this.seconds += 1
      }, 1000)
    },
    startPolling() {
      this.stopPolling()
      if (!import.meta.client) {
        return
      }
      this.polling = true
      pollTimer = window.setInterval(() => {
        this.poll()
      }, MPESA_POLL_INTERVAL_MS)
    },
    stopPolling() {
      if (pollTimer != null) {
        window.clearInterval(pollTimer)
        pollTimer = null
      }
      this.polling = false
    },
    stopTicker() {
      if (tickerTimer != null) {
        window.clearInterval(tickerTimer)
        tickerTimer = null
      }
    },
    stop() {
      this.stopPolling()
      this.stopTicker()
    },
  },
})