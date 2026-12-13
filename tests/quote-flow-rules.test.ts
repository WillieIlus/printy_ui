/**
 * Batch 2 — unit checks for app/shared/quote-flow.ts (the rules behind the
 * buyer Accept/Pay gates and the manager mini calculator). Imported lazily so
 * the file reports per-test failures on code that predates the module.
 */
import { describe, expect, it } from 'vitest'
import { BLOCK_AWAITING, BLOCK_CHANGES, BLOCK_UPLOAD, artwork, buyerRequest, inboxResponse, latestResponse } from './fixtures/quote-flow'

const load = () => import('~/shared/quote-flow')

describe('normalizeMpesaPhone', () => {
  it.each([
    ['0712 345 678', '254712345678'],
    ['+254 712-345-678', '254712345678'],
    ['254712345678', '254712345678'],
    ['712345678', '254712345678'],
    ['0110 123 456', '254110123456'],
  ])('%s → %s', async (raw, expected) => {
    expect((await load()).normalizeMpesaPhone(raw)).toBe(expected)
  })

  it.each(['abc', '0712 34', '0812345678', '25471234567', ''])('rejects %j', async (raw) => {
    expect((await load()).normalizeMpesaPhone(raw)).toBeNull()
  })
})

describe('accept / pay gates', () => {
  it('Accept: price change → ack first; then artwork; then allowed', async () => {
    const { acceptGate } = await load()
    const request = buyerRequest({ artwork: artwork('missing', BLOCK_UPLOAD) })
    expect(acceptGate(request, inboxResponse({ price_updated: true })).reason).toContain('Confirm you have seen the new price')
    expect(acceptGate(request, inboxResponse()).reason).toContain('Add your artwork first')
    expect(acceptGate(buyerRequest({ artwork: artwork('uploaded', BLOCK_CHANGES) }), inboxResponse()).reason).toContain('corrected artwork')
    expect(acceptGate(buyerRequest({ artwork: artwork('uploaded', BLOCK_AWAITING) }), inboxResponse()).allowed).toBe(true)
  })

  it('Pay: accepted → open payment → artwork approved → phone', async () => {
    const { payGate } = await load()
    const accepted = latestResponse({ status: 'accepted' })
    const paymentOpen = inboxResponse({ status: 'accepted', payment: { id: 2, status: 'pending' } })
    expect(payGate({ request: buyerRequest(), response: inboxResponse(), phone: '0712345678' }).reason).toBe('Accept the quote to unlock payment.')
    expect(payGate({ request: buyerRequest({ latest_response: accepted }), response: inboxResponse({ status: 'accepted' }), phone: '0712345678' }).reason).toContain('Payment is opening')
    expect(payGate({ request: buyerRequest({ latest_response: accepted, artwork: artwork('missing', BLOCK_UPLOAD) }), response: paymentOpen, phone: '0712345678' }).reason).toContain('Ask your manager to confirm they hold it')
    const approved = buyerRequest({ latest_response: accepted, artwork: artwork('uploaded', null) })
    expect(payGate({ request: approved, response: paymentOpen, phone: 'abc' }).reason).toContain('Enter the M-Pesa number')
    expect(payGate({ request: approved, response: paymentOpen, phone: '0712345678', inFlight: true }).reason).toContain('enter your M-Pesa PIN')
    expect(payGate({ request: approved, response: paymentOpen, phone: '0712345678' }).allowed).toBe(true)
  })
})

describe('managerQuoteMath', () => {
  it('reads the server breakdown (QR-20261204-0002 at 50%)', async () => {
    const math = (await load()).managerQuoteMath({ production_cost: '570.00', markup_amount: '285', platform_fee: '114', printy_fee: '114', client_total: '855', per_piece: '8.55', fee_waived: false })
    expect(math).toMatchObject({ production: 570, margin: 285, printyFee: 114, total: 855, perPiece: 8.55, managerKeeps: null, feeWaived: false })
  })

  it('a waived fee keeps the whole margin', async () => {
    const math = (await load()).managerQuoteMath({ production_cost: '570.00', markup_amount: '285', printy_fee: '114', client_total: '855', fee_waived: true })
    expect(math.printyFee).toBe(0)
    expect(math.managerKeeps).toBeNull()
  })

  it('uses the server broker_payout instead of subtracting from margin', async () => {
    const math = (await load()).managerQuoteMath({ production_cost: '3305.00', markup_amount: '1322.00', printy_fee: '562.00', printer_side_fee: '165.00', broker_payout: '595.00', client_total: '4627.00', fee_waived: false })
    expect(math.managerKeeps).toBe(595)
  })
})

describe('artworkFileError', () => {
  it.each(['a.pdf', 'b.AI', 'c.eps', 'd.png', 'e.JPG', 'f.jpeg'])('accepts %s', async (name) => {
    expect((await load()).artworkFileError({ name, size: 1000 })).toBe('')
  })
  it.each(['a.docx', 'b.exe', 'c.psd', 'noext'])('refuses %s', async (name) => {
    expect((await load()).artworkFileError({ name, size: 1000 })).toBe("That file type isn't supported. Use PDF, AI, EPS, PNG or JPG.")
  })
  it('refuses files over 50 MB', async () => {
    expect((await load()).artworkFileError({ name: 'a.pdf', size: 50 * 1024 * 1024 + 1 })).toBe('File is too large. Maximum is 50 MB.')
  })
})
