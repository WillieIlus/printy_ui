import { describe, expect, it } from 'vitest'

import {
  buildRequestDetails,
  managerQuoteEditorState,
  orderSpeedOptions,
  paymentStatusCopy,
  quotePaymentGate,
  speedSurchargeLabel,
} from '../app/shared/quote-flow'

function request(overrides: Record<string, unknown> = {}) {
  return {
    id: 51,
    request_reference: 'QR-20261204-0051',
    status: 'quoted',
    raw_status: 'quoted',
    status_label: 'Quote received',
    created_at: '2026-12-04T09:00:00+03:00',
    updated_at: '2026-12-04T09:10:00+03:00',
    latest_response: {
      id: 91,
      quote_reference: 'Q-20261204-0091',
      status: 'sent',
      status_label: 'Sent',
      total: 1228,
      created_at: '2026-12-04T09:10:00+03:00',
      sent_at: '2026-12-04T09:10:00+03:00',
    },
    artwork: {
      state: 'missing',
      reference: '',
      files: [],
      review: { state: 'pending' },
      approved: false,
      payment_block_reason: 'Upload your artwork to pay',
    },
    delivery: { preference: 'delivery', address: '12 QA Street, Westlands' },
    ...overrides,
  }
}

function response(overrides: Record<string, unknown> = {}) {
  return {
    id: 91,
    request_id: 51,
    price: '1228.00',
    currency: 'KES',
    status: 'sent',
    latest_message: '',
    unread_count: 0,
    created_at: '2026-12-04T09:10:00+03:00',
    updated_at: '2026-12-04T09:10:00+03:00',
    ...overrides,
  }
}

describe('buyer quote payment gate', () => {
  it('requires accepting the quote before payment', () => {
    const gate = quotePaymentGate({ request: request() as never, response: response() as never })
    expect(gate.accepted).toBe(false)
    expect(gate.canAccept).toBe(true)
    expect(gate.canPay).toBe(false)
    expect(gate.reason).toBe('Accept the quote to unlock payment.')
  })

  it('blocks acceptance and payment until an updated price is acknowledged', () => {
    const gate = quotePaymentGate({
      request: request() as never,
      response: response({ price_updated: true, price_updated_old_total: '1100.00', price_updated_new_total: '1228.00' }) as never,
    })
    expect(gate.canAccept).toBe(false)
    expect(gate.canPay).toBe(false)
    expect(gate.needsPriceAcknowledgement).toBe(true)
    expect(gate.reason).toMatch(/acknowledge the new total/i)
  })

  it('blocks acceptance and payment until an updated date is acknowledged', () => {
    const gate = quotePaymentGate({
      request: request() as never,
      response: response({ date_updated: true }) as never,
    })
    expect(gate.canAccept).toBe(false)
    expect(gate.canPay).toBe(false)
    expect(gate.needsDateAcknowledgement).toBe(true)
  })

  it('waits on the manager while the artwork is unapproved', () => {
    const gate = quotePaymentGate({
      request: request({
        artwork: {
          state: 'uploaded',
          reference: 'cards.pdf',
          files: [{ id: 1, name: 'cards.pdf' }],
          review: { state: 'pending' },
          approved: false,
          payment_block_reason: 'Waiting for your manager to approve the artwork',
        },
      }) as never,
      response: response({ status: 'accepted' }) as never,
    })
    expect(gate.accepted).toBe(true)
    expect(gate.canPay).toBe(false)
    expect(gate.waitingForManager).toBe(true)
    expect(gate.reason).toBe('Waiting for your manager to approve the artwork')
  })

  it('unlocks payment only after acceptance and artwork approval', () => {
    const gate = quotePaymentGate({
      request: request({
        status: 'closed',
        artwork: {
          state: 'uploaded',
          reference: 'cards.pdf',
          files: [{ id: 1, name: 'cards.pdf' }],
          review: { state: 'approved' },
          approved: true,
          payment_block_reason: null,
        },
      }) as never,
      response: response({ status: 'accepted' }) as never,
    })
    expect(gate.accepted).toBe(true)
    expect(gate.canPay).toBe(true)
    expect(gate.reason).toBe('')
  })

  it('reports an already-paid quote', () => {
    const gate = quotePaymentGate({
      request: request() as never,
      response: response({ status: 'accepted', payment: { id: 7, status: 'paid', payer_phone: '254722000111' } }) as never,
      receipt: 'QAB123',
    })
    expect(gate.paid).toBe(true)
    expect(gate.canPay).toBe(false)
  })
})

describe('payment status copy', () => {
  it('shows a receipt on success', () => {
    const copy = paymentStatusCopy({ phase: 'paid', receipt: 'QAB123' })
    expect(copy?.tone).toBe('success')
    expect(copy?.detail).toContain('QAB123')
  })

  it('explains cancelling and wrong PIN honestly', () => {
    expect(paymentStatusCopy({ phase: 'cancelled' })?.title).toBe('Payment cancelled')
    const wrongPin = paymentStatusCopy({ phase: 'failed', resultDesc: 'Wrong PIN entered' })
    expect(wrongPin?.title).toBe('Wrong M-Pesa PIN')
    expect(wrongPin?.detail).toMatch(/no money moved/i)
  })

  it('does not claim a timeout failed', () => {
    const copy = paymentStatusCopy({ phase: 'timeout' })
    expect(copy?.tone).toBe('warning')
    expect(copy?.detail).toMatch(/check your m-pesa messages/i)
  })
})

describe('speed picker', () => {
  it('always lists Standard, Faster and Fastest in that order', () => {
    const options = orderSpeedOptions([
      { key: 'fastest', label: 'Fastest', price: 300 },
      { key: 'standard', label: 'Standard', price: 100 },
      { key: 'faster', label: 'Faster', price: 200 },
    ])
    expect(options.map(option => option.key)).toEqual(['standard', 'faster', 'fastest'])
    expect(options.map(speedSurchargeLabel)).toEqual(['Standard', '+50%', '+100%'])
  })

  it('keeps the server prices unchanged when returning to Standard', () => {
    const options = orderSpeedOptions([
      { key: 'fastest', label: 'Fastest', price: '300.00' },
      { key: 'standard', label: 'Standard', price: '100.00' },
      { key: 'faster', label: 'Faster', price: '200.00' },
    ])
    expect(options.find(option => option.key === 'standard')?.price).toBe('100.00')
    expect(Number(options.find(option => option.key === 'standard')?.price)).toBeLessThan(
      Number(options.find(option => option.key === 'fastest')?.price),
    )
  })
})

describe('manager quote editor', () => {
  it('locks an accidentally repeated send but offers revise-and-resend', () => {
    const state = managerQuoteEditorState({ status: 'sent' })
    expect(state.sent).toBe(true)
    expect(state.canRevise).toBe(true)
    expect(state.canSend).toBe(false)
    expect(managerQuoteEditorState({ status: 'sent' }, { revising: true }).canSend).toBe(true)
    expect(managerQuoteEditorState({ status: 'sent' }, { revising: true }).sendLabel).toBe('Resend revised quote')
  })

  it('permanently locks an accepted quote', () => {
    const state = managerQuoteEditorState({ status: 'accepted' })
    expect(state.locked).toBe(true)
    expect(state.canEdit).toBe(false)
    expect(state.canRevise).toBe(false)
    expect(state.canSend).toBe(false)
  })

  it('allows the first send after preparation', () => {
    const state = managerQuoteEditorState({ status: 'pending', latest_response: { id: 1 } })
    expect(state.canSend).toBe(true)
    expect(state.sendLabel).toBe('Send to client')
  })
})

describe('delivery details', () => {
  it('persists the address and defaults the preference to delivery', () => {
    expect(buildRequestDetails({ deliveryAddress: '  Westlands  ' })).toEqual({
      delivery_address: 'Westlands',
      delivery_preference: 'delivery',
    })
  })
})
