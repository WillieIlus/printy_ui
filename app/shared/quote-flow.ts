/**
 * Pure rules for the buyer quote -> accept -> pay flow and the manager
 * prepare -> send -> revise flow.
 *
 * The backend decides prices, gates and statuses. This module only turns those
 * fields into one consistent, testable UI decision. It never calculates a
 * price or invents a payment status.
 */
import type {
  ClientQuoteResponse,
  QuoteRequestSummary,
  QuoteSpeedOption,
} from './types'

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function lower(value: unknown): string {
  return text(value).toLowerCase()
}

export function buildRequestDetails(input: {
  deliveryAddress?: string | null
  deliveryPreference?: string | null
}): Record<string, string> {
  const address = text(input.deliveryAddress)
  const preference = text(input.deliveryPreference) || (address ? 'delivery' : '')
  return {
    ...(address ? { delivery_address: address } : {}),
    ...(preference ? { delivery_preference: preference } : {}),
  }
}

export interface QuotePaymentGate {
  accepted: boolean
  canAccept: boolean
  canPay: boolean
  paid: boolean
  needsAccept: boolean
  needsPriceAcknowledgement: boolean
  needsDateAcknowledgement: boolean
  needsArtwork: boolean
  waitingForManager: boolean
  paymentStatus: string
  reason: string
}

/**
 * One payment gate for the buyer page. The order is deliberate: a price change
 * and a date change must be acknowledged, then the quote must be accepted, then
 * the manager must have approved the current artwork.
 */
export function quotePaymentGate(input: {
  request?: QuoteRequestSummary | null
  response?: ClientQuoteResponse | null
  paymentPhase?: string | null
  receipt?: string | null
}): QuotePaymentGate {
  const request = input.request ?? null
  const response = input.response ?? null
  const quote = request?.latest_response ?? null
  const statuses = [lower(quote?.status), lower(response?.status), lower(request?.status)].filter(Boolean)
  const paid = Boolean(
    input.receipt
    || input.paymentPhase === 'paid'
    || lower(response?.payment?.status) === 'paid'
    || statuses.includes('paid'),
  )
  const accepted = paid || statuses.some(status => ['accepted', 'completed'].includes(status))
  const sent = statuses.some(status => ['sent', 'revised', 'modified'].includes(status))
  const priceUpdated = Boolean(response?.price_updated)
  const dateUpdated = Boolean(response?.date_updated)
  const artwork = request?.artwork ?? null
  const block = text(artwork?.payment_block_reason)
  const waitingForManager = Boolean(
    block
    && /waiting for your manager|approve the artwork/i.test(block),
  )
  const needsArtwork = Boolean(
    block
    && /upload your artwork|changes to the artwork|asked for changes/i.test(block),
  )
  const paymentStatus = lower(response?.payment?.status) || (paid ? 'paid' : '')
  const pending = ['initiated', 'pending', 'processing'].includes(lower(input.paymentPhase))
  const canAccept = !accepted
    && sent
    && !priceUpdated
    && !dateUpdated
  const canPay = accepted
    && !paid
    && !priceUpdated
    && !dateUpdated
    && !block
    && !pending

  let reason = ''
  if (paid) reason = 'This quote is paid.'
  else if (priceUpdated) reason = 'The price changed. Acknowledge the new total before you accept or pay.'
  else if (dateUpdated) reason = 'The ready date changed. Acknowledge the new date before you accept or pay.'
  else if (!accepted) reason = 'Accept the quote to unlock payment.'
  else if (block) reason = block
  else if (pending) reason = 'Check your phone for the M-Pesa prompt.'
  else if (canPay) reason = ''

  return {
    accepted,
    canAccept,
    canPay,
    paid,
    needsAccept: !accepted,
    needsPriceAcknowledgement: priceUpdated,
    needsDateAcknowledgement: dateUpdated,
    needsArtwork,
    waitingForManager,
    paymentStatus,
    reason,
  }
}

export type PaymentCopyTone = 'info' | 'success' | 'warning' | 'error'

export interface PaymentStatusCopy {
  tone: PaymentCopyTone
  title: string
  detail: string
}

export function paymentStatusCopy(input: {
  phase?: string | null
  resultDesc?: string | null
  errorMessage?: string | null
  receipt?: string | null
  seconds?: number
}): PaymentStatusCopy | null {
  const phase = lower(input.phase)
  if (!phase) return null
  const desc = text(input.resultDesc)
  const receipt = text(input.receipt)
  if (phase === 'paid') {
    return {
      tone: 'success',
      title: 'Payment received',
      detail: receipt ? `M-Pesa receipt ${receipt}. Printy holds the money in escrow.` : 'Printy holds the money in escrow.',
    }
  }
  if (phase === 'cancelled' || /cancel/i.test(desc)) {
    return {
      tone: 'warning',
      title: 'Payment cancelled',
      detail: 'No money moved. You can try again when you are ready.',
    }
  }
  if (phase === 'failed') {
    if (/wrong|invalid|incorrect|pin/i.test(desc)) {
      return {
        tone: 'error',
        title: 'Wrong M-Pesa PIN',
        detail: 'The payment did not go through and no money moved. Try again and enter the PIN shown on your phone.',
      }
    }
    if (/insufficient|balance|funds/i.test(desc)) {
      return {
        tone: 'error',
        title: 'Not enough M-Pesa balance',
        detail: 'The payment did not go through. Top up M-Pesa or use another number.',
      }
    }
    return {
      tone: 'error',
      title: 'Payment failed',
      detail: desc || 'No money moved. Try again when you are ready.',
    }
  }
  if (phase === 'timeout') {
    return {
      tone: 'warning',
      title: 'Still waiting for M-Pesa',
      detail: 'Check your M-Pesa messages before trying again. If you received a receipt, your payment is safe.',
    }
  }
  if (phase === 'needs_review') {
    return {
      tone: 'warning',
      title: 'Payment is being checked',
      detail: 'Printy will confirm it before you pay again.',
    }
  }
  if (phase === 'error') {
    return {
      tone: 'error',
      title: 'Payment did not start',
      detail: text(input.errorMessage) || 'Check your M-Pesa messages before trying again.',
    }
  }
  return {
    tone: 'info',
    title: 'Check your phone',
    detail: `Enter your M-Pesa PIN to approve the payment.${input.seconds ? ` ${input.seconds}s` : ''}`,
  }
}

const SPEED_ORDER: Record<string, number> = {
  standard: 0,
  faster: 1,
  fastest: 2,
}

/** Only display the server's speed options; this never recalculates a price. */
export function orderSpeedOptions(options: QuoteSpeedOption[] | null | undefined): QuoteSpeedOption[] {
  return [...(options ?? [])].sort((a, b) => {
    const rankA = SPEED_ORDER[lower(a.key)] ?? 99
    const rankB = SPEED_ORDER[lower(b.key)] ?? 99
    if (rankA !== rankB) return rankA - rankB
    return lower(a.label).localeCompare(lower(b.label))
  })
}

export function speedSurchargeLabel(option: QuoteSpeedOption): string {
  const percent = option.surcharge_percent
    ?? (lower(option.key) === 'faster' ? 50 : lower(option.key) === 'fastest' ? 100 : 0)
  return percent > 0 ? `+${percent}%` : 'Standard'
}

export interface ManagerQuoteEditorState {
  sent: boolean
  locked: boolean
  canEdit: boolean
  canRevise: boolean
  canSend: boolean
  sendLabel: string
  sentMessage: string
}

/**
 * Lock a sent quote against a second accidental send, but keep a deliberate
 * revise-and-resend path while the client has not accepted it.
 */
export function managerQuoteEditorState(
  row: { status?: string | null; raw_status?: string | null; latest_response?: unknown } | null | undefined,
  options: { revising?: boolean; sending?: boolean } = {},
): ManagerQuoteEditorState {
  const status = lower(row?.status || row?.raw_status)
  const sent = ['sent', 'revised', 'modified', 'accepted', 'paid', 'completed', 'closed'].includes(status)
  const locked = ['accepted', 'paid', 'completed', 'closed', 'cancelled'].includes(status)
  const canEdit = !locked
  const canRevise = sent && !locked
  const editing = canEdit && (!sent || Boolean(options.revising))
  const canSend = editing && !options.sending
  return {
    sent,
    locked,
    canEdit,
    canRevise,
    canSend,
    sendLabel: sent ? 'Resend revised quote' : 'Send to client',
    sentMessage: locked
      ? 'This quote is locked because the client has accepted it.'
      : 'This quote is sent and locked. Revise it to send a new price.',
  }
}
