/**
 * Batch 2 fixtures, shaped like the local printy_api responses captured for
 * QR-20261204-0003 (GET /client/requests/3/, GET /client/responses/,
 * POST /client/responses/2/accept/, GET /payments/2/).
 */

export const BLOCK_UPLOAD = 'Upload your artwork to pay'
export const BLOCK_AWAITING = 'Waiting for your manager to approve the artwork'
export const BLOCK_CHANGES = 'Your manager asked for changes to the artwork'

type Overrides = Record<string, unknown>

export function artwork(state: 'missing' | 'uploaded' | 'with_manager', reason: string | null, extra: Overrides = {}) {
  return {
    state,
    reference: state === 'uploaded' ? 'cards-front.pdf' : '',
    files: state === 'uploaded' ? [{ id: 41, name: 'cards-front.pdf', download_url: '/api/quote-requests/3/attachments/41/download/' }] : [],
    declared_at: null,
    message: '',
    review: null,
    approved: reason === null,
    payment_block_reason: reason,
    ...extra,
  }
}

export function latestResponse(extra: Overrides = {}) {
  return {
    id: 2,
    quote_reference: 'Q261204-0002',
    status: 'sent',
    raw_status: 'sent',
    status_label: 'Sent',
    total: 1432,
    per_piece: 7.16,
    human_ready_text: 'Ready Monday',
    speed: null,
    speed_options: [],
    revision_number: 1,
    is_expired: false,
    created_at: '2026-12-04T19:30:00Z',
    sent_at: '2026-12-04T19:30:00Z',
    created_by_name: 'Otieno Manager QA',
    ...extra,
  }
}

export function buyerRequest(extra: Overrides = {}) {
  return {
    id: 3,
    request_reference: 'QR-20261204-0003',
    code: 'QR-20261204-0003',
    status: 'responded',
    raw_status: 'quoted',
    status_label: 'Quoted',
    assigned_manager: { id: 8, display_name: 'Otieno Manager QA', short_title: 'Print Manager' },
    spec_summary: [{ title: 'Business cards', product_name: 'Business card', spec_text: '90x55mm · 250gsm matt', quantity: 200, sides: 'Double-sided', color_mode: 'Colour' }],
    delivery: { preference: 'delivery', address: 'Westlands, Sarit Centre gate B, 0712345678', location: '' },
    latest_response: latestResponse(),
    artwork: artwork('uploaded', BLOCK_AWAITING),
    managed_job: null,
    created_at: '2026-12-04T19:20:00Z',
    updated_at: '2026-12-04T19:30:00Z',
    ...extra,
  }
}

export function inboxResponse(extra: Overrides = {}) {
  return {
    id: 2,
    request_id: 3,
    price: '1432.00',
    currency: 'KES',
    status: 'sent',
    turnaround_days: null,
    turnaround_hours: null,
    latest_message: '',
    unread_count: 0,
    payment: null,
    price_updated: false,
    price_updated_old_total: null,
    price_updated_new_total: null,
    price_acknowledged_at: null,
    created_at: '2026-12-04T19:30:00Z',
    updated_at: '2026-12-04T19:30:00Z',
    ...extra,
  }
}

/** The exact payment row GET /payments/2/ returned after a success callback. */
export function paidPayment(extra: Overrides = {}) {
  return {
    id: 2,
    status: 'paid',
    state: 'paid',
    state_label: 'Paid',
    is_paid: true,
    is_terminal: true,
    amount: '1432.00',
    currency: 'KES',
    provider: 'mpesa',
    account_reference: 'Q261204-0002',
    mpesa_receipt_number: 'QJK7TEST01',
    confirmed_at: '2026-12-04T19:40:00Z',
    ...extra,
  }
}
