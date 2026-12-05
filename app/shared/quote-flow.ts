/**
 * Batch 2 — "quote request → accept → pay".
 *
 * Pure decision helpers for the buyer and manager quote screens. They only
 * read what printy_api already returns; nothing here prices anything. Every
 * reason string is shown to the user verbatim, so a disabled button always
 * says why it is disabled.
 *
 * Server facts these helpers mirror (printy_api, read-only):
 *  - quotes/artwork_review.py  payment_block_reason(): the exact text the STK
 *    view refuses with ("Upload your artwork to pay", "Waiting for your manager
 *    to approve the artwork", "Your manager asked for changes to the artwork").
 *  - api/quote_views.py _BUYER_ARTWORK_CLOSED_STATUSES: the buyer can add or
 *    replace artwork only until a quote is accepted.
 *  - api/workflow_views.py accept (L2392): only sent/revised quotes can be
 *    accepted; a price change must be acknowledged first.
 *  - payments/services.py mark_payment_failed(): ResultCode 1032 → cancelled,
 *    every other failure (wrong PIN, insufficient funds, …) → failed. The API
 *    does not say which, so the UI names both.
 */

import { safeTrim } from '~/shared/text'

/* ── artwork ─────────────────────────────────────────────────────────── */

export const ARTWORK_BLOCK_UPLOAD = 'Upload your artwork to pay'
export const ARTWORK_BLOCK_AWAITING_MANAGER = 'Waiting for your manager to approve the artwork'
export const ARTWORK_BLOCK_CHANGES = 'Your manager asked for changes to the artwork'

/** Same allowlist as printy_api quotes/pending_artwork.py. */
export const ARTWORK_EXTENSIONS = ['pdf', 'ai', 'eps', 'png', 'jpg', 'jpeg'] as const
export const ARTWORK_ACCEPT = ARTWORK_EXTENSIONS.map(ext => `.${ext}`).join(',')
export const ARTWORK_MAX_BYTES = 50 * 1024 * 1024
export const ARTWORK_HINT = 'PDF, AI, EPS, PNG or JPG, up to 50 MB'

/** QA BUG-024: refuse unsupported files before uploading them. */
export function artworkFileError(file: { name?: string | null; size?: number | null } | null | undefined): string {
  if (!file) return ''
  const name = safeTrim(file.name).toLowerCase()
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : ''
  if (!ext || !(ARTWORK_EXTENSIONS as readonly string[]).includes(ext)) {
    return `That file type is not supported. Choose a ${ARTWORK_HINT.replace(', up to 50 MB', '')} file.`
  }
  if (Number(file.size) > ARTWORK_MAX_BYTES) return 'File must be 50 MB or less.'
  return ''
}

export interface RequestArtworkLike {
  state?: string | null
  files?: Array<{ id: number; name?: string | null }> | null
  review?: { state?: string | null; file_id?: number | null; note?: string | null } | null
  approved?: boolean | null
  payment_block_reason?: string | null
}

/** Plain-language artwork status for the buyer, keyed off the server reason. */
export function buyerArtworkStatus(artwork: RequestArtworkLike | null | undefined): { label: string; detail: string; tone: 'ok' | 'wait' | 'action' } {
  const reason = safeTrim(artwork?.payment_block_reason)
  const state = safeTrim(artwork?.state)
  if (!reason && (artwork?.approved || state === 'uploaded' || state === 'with_manager')) {
    return { label: 'Artwork approved', detail: 'Your manager approved the artwork.', tone: 'ok' }
  }
  if (reason === ARTWORK_BLOCK_CHANGES) {
    const note = safeTrim(artwork?.review?.note)
    return { label: 'Changes requested', detail: note ? `Your manager asked for changes: “${note}”` : 'Your manager asked for changes to the artwork.', tone: 'action' }
  }
  if (reason === ARTWORK_BLOCK_AWAITING_MANAGER) {
    return {
      label: 'With your manager',
      detail: state === 'with_manager'
        ? 'You said your manager already has the artwork. They need to confirm it before you can pay.'
        : 'Your manager is checking the file. You can pay as soon as they approve it.',
      tone: 'wait',
    }
  }
  return { label: 'Artwork needed', detail: 'Upload your file, or tell us your manager already has it.', tone: 'action' }
}

/* ── phone ──────────────────────────────────────────────────────────── */

/** Kenyan M-Pesa numbers → 2547XXXXXXXX / 2541XXXXXXXX, or null. */
export function normalizeMpesaPhone(raw: unknown): string | null {
  const digits = safeTrim(raw).replace(/[\s()-]/g, '').replace(/^\+/, '')
  if (!/^\d+$/.test(digits)) return null
  let local = ''
  if (/^254[17]\d{8}$/.test(digits)) local = digits.slice(3)
  else if (/^0[17]\d{8}$/.test(digits)) local = digits.slice(1)
  else if (/^[17]\d{8}$/.test(digits)) local = digits
  return local ? `254${local}` : null
}

/* ── buyer quote stage ──────────────────────────────────────────────── */

const OPEN_RESPONSE = new Set(['sent', 'revised', 'modified'])

export interface BuyerResponseLike {
  id?: number | null
  status?: string | null
  raw_status?: string | null
  total?: number | string | null
  price?: number | string | null
  is_expired?: boolean | null
  price_updated?: boolean | null
  price_updated_old_total?: number | string | null
  price_updated_new_total?: number | string | null
  price_acknowledged_at?: string | null
  payment?: { id?: number | null; status?: string | null } | null
}

export interface BuyerRequestLike {
  status?: string | null
  raw_status?: string | null
  artwork?: RequestArtworkLike | null
  latest_response?: BuyerResponseLike | null
  managed_job?: { id?: number | null; payment_status?: string | null } | null
}

export type BuyerQuoteStage =
  | 'awaiting_quote'
  | 'price_updated'
  | 'review'
  | 'expired'
  | 'closed'
  | 'accepted'
  | 'paid'

function responseStatus(response: BuyerResponseLike | null | undefined): string {
  return safeTrim(response?.status ?? response?.raw_status).toLowerCase()
}

export function isPaid(request: BuyerRequestLike | null | undefined, response: BuyerResponseLike | null | undefined): boolean {
  if (safeTrim(response?.payment?.status).toLowerCase() === 'paid') return true
  const jobPayment = safeTrim(request?.managed_job?.payment_status).toLowerCase()
  return jobPayment === 'confirmed' || jobPayment === 'paid'
}

/** `response` is the inbox row (GET /client/responses/) when it is loaded. */
export function buyerQuoteStage(request: BuyerRequestLike | null | undefined, response?: BuyerResponseLike | null): BuyerQuoteStage {
  const latest = request?.latest_response ?? null
  const status = responseStatus(response) || responseStatus(latest)
  if (isPaid(request, response)) return 'paid'
  if (status === 'accepted') return 'accepted'
  if (!latest && !response) {
    const requestStatus = safeTrim(request?.status).toLowerCase()
    return ['rejected', 'cancelled', 'closed', 'declined'].includes(requestStatus) ? 'closed' : 'awaiting_quote'
  }
  if (latest?.is_expired || response?.is_expired || status === 'expired') return 'expired'
  if (['rejected', 'declined', 'cancelled', 'closed'].includes(status)) return 'closed'
  if (!OPEN_RESPONSE.has(status)) return 'awaiting_quote'
  // The server clears `price_updated` on acknowledgement and sets it again on
  // every later revision, so the flag alone is the truth.
  if (response?.price_updated) return 'price_updated'
  return 'review'
}

export interface Gate {
  allowed: boolean
  reason: string
}

const ok: Gate = { allowed: true, reason: '' }

/**
 * Accept stays disabled, with the reason shown, until the server would take
 * it AND the buyer would not be trapped afterwards: artwork is frozen at
 * acceptance, so a quote with no artwork (or with requested changes) would
 * accept into a state the buyer can never pay from.
 */
export function acceptGate(request: BuyerRequestLike | null | undefined, response?: BuyerResponseLike | null): Gate {
  const stage = buyerQuoteStage(request, response)
  if (stage === 'awaiting_quote') return { allowed: false, reason: 'Your manager has not sent a price yet.' }
  if (stage === 'expired') return { allowed: false, reason: 'This quote expired. Ask your manager to send it again.' }
  if (stage === 'closed') return { allowed: false, reason: 'This quote is closed.' }
  if (stage === 'accepted' || stage === 'paid') return { allowed: false, reason: 'You already accepted this quote.' }
  if (stage === 'price_updated') return { allowed: false, reason: 'Your manager changed the price. Confirm you have seen the new price first.' }
  const reason = safeTrim(request?.artwork?.payment_block_reason)
  if (reason === ARTWORK_BLOCK_UPLOAD) {
    return { allowed: false, reason: 'Add your artwork first. Files cannot be changed after you accept.' }
  }
  if (reason === ARTWORK_BLOCK_CHANGES) {
    return { allowed: false, reason: 'Upload the corrected artwork first. Files cannot be changed after you accept.' }
  }
  return ok
}

export interface PayGateInput {
  request: BuyerRequestLike | null | undefined
  response?: BuyerResponseLike | null
  phone: string
  inFlight?: boolean
}

/** The law gate for the Pay button: the first unmet condition is the reason. */
export function payGate({ request, response, phone, inFlight }: PayGateInput): Gate {
  const stage = buyerQuoteStage(request, response)
  if (stage === 'paid') return { allowed: false, reason: 'This order is paid.' }
  if (stage !== 'accepted') return { allowed: false, reason: 'Accept the quote to unlock payment.' }
  if (!response?.payment?.id) return { allowed: false, reason: 'Payment is opening. Refresh in a moment.' }
  const block = safeTrim(request?.artwork?.payment_block_reason)
  if (block === ARTWORK_BLOCK_AWAITING_MANAGER) {
    return { allowed: false, reason: `${block}. You can pay as soon as they do.` }
  }
  // Files are frozen once a quote is accepted, so only the manager can clear these.
  if (block === ARTWORK_BLOCK_CHANGES) {
    return { allowed: false, reason: `${block}. Files cannot be changed after accepting, so sort it out with your manager.` }
  }
  if (block) return { allowed: false, reason: 'No artwork on this order. Ask your manager to confirm they hold it, then you can pay.' }
  if (inFlight) return { allowed: false, reason: 'Check your phone and enter your M-Pesa PIN.' }
  if (!normalizeMpesaPhone(phone)) return { allowed: false, reason: 'Enter the M-Pesa number to pay from, for example 0712 345 678.' }
  return ok
}

/* ── payment outcome copy ───────────────────────────────────────────── */

export type PaymentPhase = 'initiated' | 'pending' | 'paid' | 'failed' | 'cancelled' | 'timeout' | 'needs_review' | 'error'

export interface PaymentCopy {
  tone: 'info' | 'success' | 'warning' | 'error'
  title: string
  body: string
  retry: boolean
}

export function paymentCopy(phase: PaymentPhase | null | undefined, errorMessage = ''): PaymentCopy | null {
  switch (phase) {
    case 'initiated':
    case 'pending':
      return { tone: 'info', title: 'Check your phone', body: 'Enter your M-Pesa PIN on the prompt we sent. This page updates by itself.', retry: false }
    case 'paid':
      return { tone: 'success', title: 'Payment received', body: 'Printy holds the money until you confirm delivery.', retry: false }
    case 'cancelled':
      return { tone: 'warning', title: 'Payment cancelled', body: 'You cancelled the M-Pesa prompt. No money moved. Try again when you are ready.', retry: true }
    case 'failed':
      return { tone: 'error', title: 'Payment did not go through', body: 'M-Pesa declined it. This is usually a wrong PIN or not enough balance. No money moved. Check and try again.', retry: true }
    case 'timeout':
      return { tone: 'warning', title: 'No answer from M-Pesa yet', body: 'If you entered your PIN, check your M-Pesa messages. Tap Check again and this page will catch up. Otherwise try again.', retry: true }
    case 'needs_review':
      return { tone: 'warning', title: 'Payment being checked', body: 'Printy is checking this payment. You do not need to pay again. We will update you.', retry: false }
    case 'error':
      return { tone: 'error', title: 'Payment not started', body: errorMessage || 'We could not start the payment. Try again.', retry: true }
    default:
      return null
  }
}

/* ── escrow wording (QA BUG-044) ────────────────────────────────────── */

export function paymentStateLabel(input: { paymentConfirmed?: boolean | null; completed?: boolean | null; paymentStatus?: string | null }): string {
  if (input.paymentConfirmed) return input.completed ? 'Paid · released after delivery' : 'Paid · held in escrow'
  const status = safeTrim(input.paymentStatus).replace(/[_-]+/g, ' ')
  return status ? status.charAt(0).toUpperCase() + status.slice(1) : 'Not paid'
}

/* ── delivery (QA BUG-013) ──────────────────────────────────────────── */

export interface DeliveryLike {
  preference?: string | null
  address?: string | null
  location?: string | null
  city?: string | null
  method?: string | null
  delivery_address?: string | null
}

/** One "Deliver to" line from a buyer request or a canonical job payload. */
export function deliveryText(delivery: DeliveryLike | null | undefined): string {
  if (!delivery) return ''
  const address = safeTrim(delivery.address) || safeTrim(delivery.delivery_address)
  const place = [address, safeTrim(delivery.location), safeTrim(delivery.city)].filter(Boolean)
  const unique = place.filter((part, index) => place.indexOf(part) === index)
  if (unique.length) return unique.join(', ')
  const preference = safeTrim(delivery.preference || delivery.method).toLowerCase()
  return preference === 'pickup' ? 'Pick up from the printer' : ''
}

/** The request_details_snapshot the draft-send endpoint stores (L751). */
export function deliverySnapshot(address: string): Record<string, string> {
  const clean = safeTrim(address)
  return clean ? { delivery_address: clean, delivery_preference: 'delivery' } : {}
}

/* ── buyer orders list (QA BUG-014) ─────────────────────────────────── */

export interface QuoteRowPlacement {
  group: 'needs' | 'progress' | 'quotes'
  needsAction: boolean
  pill: string
}

/** Where a quote request sits on the buyer desk. */
export function quoteRowPlacement(request: BuyerRequestLike | null | undefined): QuoteRowPlacement {
  const stage = buyerQuoteStage(request)
  const block = safeTrim(request?.artwork?.payment_block_reason)
  if (stage === 'review' || stage === 'price_updated') {
    return { group: 'needs', needsAction: true, pill: 'Quote ready · review' }
  }
  if (stage === 'accepted') {
    if (block === ARTWORK_BLOCK_AWAITING_MANAGER) return { group: 'progress', needsAction: false, pill: 'Manager checking artwork' }
    return { group: 'needs', needsAction: true, pill: block ? 'Artwork needed' : 'Accepted · pay to start' }
  }
  if (stage === 'paid') return { group: 'progress', needsAction: false, pill: 'Paid' }
  if (stage === 'expired') return { group: 'quotes', needsAction: false, pill: 'Expired' }
  return { group: 'quotes', needsAction: false, pill: '' }
}

/* ── manager quote prep (item 7) ────────────────────────────────────── */

type Money = string | number | null | undefined

function money(value: Money): number | null {
  if (value === null || value === undefined || value === '') return null
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : null
}

export interface ManagerBreakdownLike {
  production_cost?: Money
  printer_total?: Money
  markup_amount?: Money
  platform_fee?: Money
  printy_fee?: Money
  printer_side_fee?: Money
  broker_payout?: Money
  manager_payout?: Money
  client_total?: Money
  broker_client_price?: Money
  manager_total_to_client?: Money
  per_piece?: Money
  fee_waived?: boolean | null
}

export interface ManagerQuoteMath {
  production: number | null
  margin: number | null
  printyFee: number | null
  total: number | null
  perPiece: number | null
  /** What the manager keeps: margin minus the Printy fee (split rule:
   *  shop + broker payout = client total − Printy fee). */
  managerKeeps: number | null
  feeWaived: boolean
}

/** Read the server's numbers for the mini calculator; never price locally. */
export function managerQuoteMath(breakdown: ManagerBreakdownLike | null | undefined): ManagerQuoteMath {
  const feeWaived = Boolean(breakdown?.fee_waived)
  const production = money(breakdown?.production_cost) ?? money(breakdown?.printer_total)
  const margin = money(breakdown?.markup_amount)
  const printyFee = feeWaived ? 0 : (money(breakdown?.printy_fee) ?? money(breakdown?.platform_fee))
  const printerSideFee = money(breakdown?.printer_side_fee) ?? 0
  const total = money(breakdown?.client_total) ?? money(breakdown?.manager_total_to_client) ?? money(breakdown?.broker_client_price)
  // The backend split is authoritative. The subtraction is a fallback only for
  // an older payload that predates broker_payout.
  const managerKeeps = money(breakdown?.broker_payout)
    ?? money(breakdown?.manager_payout)
    ?? (margin !== null && printyFee !== null ? Math.round((margin - printyFee - printerSideFee) * 100) / 100 : null)
  return { production, margin, printyFee, total, perPiece: money(breakdown?.per_piece), managerKeeps, feeWaived }
}

export interface ManagerSendState {
  /** The quote has gone to the client and the prep form is locked. */
  locked: boolean
  /** The manager may unlock it to revise and resend. */
  canRevise: boolean
  reason: string
}

/**
 * Send-twice protection. A sent quote is locked; it can be revised only while
 * the client has not accepted it (an accepted quote is a contract, and a paid
 * one has a job).
 */
export function managerSendState(row: { latest_response?: Record<string, unknown> | null; managed_job?: unknown } | null | undefined): ManagerSendState {
  const response = row?.latest_response ?? null
  const status = safeTrim(response?.raw_status ?? response?.status).toLowerCase()
  if (row?.managed_job) return { locked: true, canRevise: false, reason: 'The client has paid. The price is locked.' }
  if (status === 'accepted') return { locked: true, canRevise: false, reason: 'The client accepted this quote. The price is locked.' }
  if (OPEN_RESPONSE.has(status)) return { locked: true, canRevise: true, reason: 'Sent to the client. Revise it if the price or timeline needs to change.' }
  if (['rejected', 'declined', 'expired'].includes(status)) return { locked: true, canRevise: true, reason: status === 'expired' ? 'This quote expired. Revise and resend it.' : 'The client declined this quote. You can revise and resend it.' }
  return { locked: false, canRevise: false, reason: '' }
}

/** Ready-to-send gate for the manager: a price must be calculated first. */
export function managerSendGate(input: { prepared: boolean; calculated: boolean; sending: boolean; locked: boolean }): Gate {
  if (input.locked) return { allowed: false, reason: 'Already sent. Use Revise to change it.' }
  if (input.sending) return { allowed: false, reason: 'Sending…' }
  if (!input.calculated) return { allowed: false, reason: 'Calculate the price first.' }
  if (!input.prepared) return { allowed: false, reason: 'Prepare the quote first.' }
  return ok
}
