/**
 * Batch 3 — pure helpers behind the production pages: handover codes
 * (BUG-006/026), time taken (items 5/6), law 7.5 list sections (item 4),
 * job titles (BUG-027), artwork guards (BUG-025), QC + proofs (BUG-028),
 * read-only settlement display (item 7), and strict rate-card prices
 * (BUG-030, item 3).
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
  canMarkDispatched,
  handoverCodeProblem,
  handoverErrorMessage,
  normalizeHandoverCode,
  requiresHandoverCode,
  suggestHandoverCode,
} from '~/shared/handover'
import { isOneTapAction, needsHandoverForm } from '~/shared/job-actions'
import {
  buyerStageRows,
  buyerTotalMinutes,
  formatMinutes,
  groupBySection,
  jobDisplayTitle,
  minutesBetween,
  orderBySection,
} from '~/shared/job-progress'
import { artworkActions } from '~/shared/job-guards'
import { QC_CHECKS, proofBlocksQc, proofStatusLabel, readQcTicks, writeQcTicks } from '~/shared/printer-stage'
import { disbursedLabel, payoutLines, settlementAvailable, splitLines } from '~/shared/settlement'
import { RESOLVED_PAPER_FIELDS, hasPriceErrors, parsePrice, previewBody, priceErrors, saveBody } from '~/shared/rate-card'
import { BOILERPLATE_TITLE, MANAGER_SETTLEMENT, MANAGER_SPLIT, PRINTER_SETTLEMENT, apiError, trackedJob } from './fixtures/production-flow'

describe('handover code (BUG-006)', () => {
  it('normalises like the server: letters and digits, upper case', () => {
    expect(normalizeHandoverCode(' abc-12 3 ')).toBe('ABC123')
  })

  it.each([
    ['', 'Enter the handover code.'],
    ['ab1', 'The handover code must have 4 to 12 letters or digits.'],
    ['ABCDEFGHJKLMN', 'The handover code must have 4 to 12 letters or digits.'],
    ['K7Q-2MX', ''],
  ])('"%s" â†’ %s', (raw, problem) => {
    expect(handoverCodeProblem(raw)).toBe(problem)
  })

  it('suggests a 6-character code without look-alike characters', () => {
    const code = suggestHandoverCode(() => 0.5)
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{3}-[A-HJ-NP-Z2-9]{3}$/)
    expect(handoverCodeProblem(code)).toBe('')
  })

  it('handover actions need the form, not a one-tap button', () => {
    for (const code of ['mark_dispatched', 'coordinate_delivery', 'confirm_delivery']) {
      expect(requiresHandoverCode(code)).toBe(true)
      expect(needsHandoverForm(code)).toBe(true)
      expect(isOneTapAction(code)).toBe(false)
    }
    expect(isOneTapAction('pass_qc')).toBe(true)
    expect(needsHandoverForm('pass_qc', { requires_handover_code: false })).toBe(false)
  })

  it('shows the server sentence for a mismatch (attempts left) and fixed copy when locked', () => {
    expect(handoverErrorMessage(apiError(400, { code: 'handover_code_mismatch', detail: 'Handover code does not match. 3 attempt(s) left.' }), 'x'))
      .toBe('Handover code does not match. 3 attempt(s) left.')
    expect(handoverErrorMessage(apiError(400, { code: 'handover_locked', detail: 'locked' }), 'x'))
      .toBe('Too many wrong codes. This job is locked. Contact Printy support to complete it.')
  })
})

describe('dispatch only after production (BUG-026)', () => {
  it.each([
    ['assigned', false],
    ['payment_confirmed', false],
    ['in_production', true],
    ['finishing', true],
    ['ready', true],
    ['delivered', false],
    ['completed', false],
  ])('%s â†’ %s', (status, allowed) => {
    expect(canMarkDispatched(status)).toBe(allowed)
  })
})

describe('time taken (items 5 and 6)', () => {
  it.each([
    [null, ''],
    [0, '0 min'],
    [45, '45 min'],
    [185, '3 h 5 min'],
    [120, '2 h'],
    [3120, '2 d 4 h'],
    [-3, ''],
  ])('formatMinutes(%s) â†’ "%s"', (value, text) => {
    expect(formatMinutes(value)).toBe(text)
  })

  it('measures only between two recorded timestamps', () => {
    expect(minutesBetween('2026-12-04T07:40:55Z', '2026-12-04T07:55:17Z')).toBe(14)
    expect(minutesBetween(null, '2026-12-04T07:55:17Z')).toBeNull()
    expect(minutesBetween('2026-12-04T08:00:00Z', '2026-12-04T07:00:00Z')).toBeNull()
  })

  it('always gives the seven buyer stages with time per finished stage and elapsed for the current one', () => {
    const rows = buyerStageRows(trackedJob('printing').job.stages, { now: new Date('2026-12-04T08:15:17Z') })
    expect(rows.map(row => row.key)).toEqual(['payment_received', 'artwork_check', 'printing', 'finishing', 'quality_check', 'out_for_delivery', 'delivered'])
    expect(rows[1]).toMatchObject({ status: 'done', time_taken_minutes: 14 })
    expect(rows[2]).toMatchObject({ status: 'current', time_taken_minutes: 20 })
    expect(rows[3]).toMatchObject({ status: 'upcoming', time_taken_minutes: null })
    expect(buyerTotalMinutes(rows, new Date('2026-12-04T08:15:17Z'))).toBe(34)
  })

  it('a completed job shows every stage done and the total from first start to last finish', () => {
    const rows = buyerStageRows(trackedJob('none').job.stages, { completed: true })
    expect(rows.every(row => row.status === 'done')).toBe(true)
    expect(buyerTotalMinutes(rows)).toBe(21)
  })
})

describe('law 7.5 lists (item 4)', () => {
  const rows = [
    { id: 1, section: 'completed', muted: true },
    { id: 2, section: 'in_progress', muted: false },
    { id: 3, section: 'new', muted: false },
    { id: 4, section: 'paid', muted: false },
    { id: 5, section: 'in_progress', muted: false },
  ]

  it('orders by section and keeps the server order inside a section', () => {
    expect(orderBySection(rows).map(row => row.id)).toEqual([3, 4, 2, 5, 1])
  })

  it('groups in law order with the server label', () => {
    const groups = groupBySection([...rows, { id: 6, section: 'completed', section_label: 'Completed and paid', muted: true }])
    expect(groups.map(group => group.key)).toEqual(['new', 'paid', 'in_progress', 'finished', 'completed'])
    expect(groups.at(-1)).toMatchObject({ label: 'Completed and paid' })
    expect(groups.at(-1)!.items.map(row => row.id)).toEqual([1, 6])
  })

  it('a muted row never sits above an active one, whatever its section', () => {
    expect(orderBySection([{ id: 1, section: 'new', muted: true }, { id: 2, section: 'in_progress', muted: false }]).map(row => row.id)).toEqual([2, 1])
  })
})

describe('job titles (BUG-027)', () => {
  const spec = { product_type: 'business_card', quantity: 100, size_label: '90x55mm', print_sides: 'DUPLEX' }

  it('never uses the quote boilerplate as a title', () => {
    expect(jobDisplayTitle(BOILERPLATE_TITLE, spec)).toBe('100 business cards · 90x55mm, double-sided')
    expect(jobDisplayTitle(BOILERPLATE_TITLE, null)).toBe('Print job')
    expect(jobDisplayTitle(BOILERPLATE_TITLE, null, 'Print job for Wanjiku')).toBe('Print job for Wanjiku')
  })

  it('keeps a real title and builds one from the spec when the title is null', () => {
    expect(jobDisplayTitle('Wedding programmes', spec)).toBe('Wedding programmes')
    expect(jobDisplayTitle(null, spec)).toBe('100 business cards · 90x55mm, double-sided')
  })
})

describe('manager artwork buttons (BUG-025)', () => {
  const base = { status: 'payment_confirmed', artworkUploaded: false, workflow: { source: 'buyer_upload', claim_state: 'none' }, confirmationState: 'not_required' }

  it('accept/decline appear only for a claimed artwork', () => {
    expect(artworkActions(base)).toMatchObject({ acceptClaim: false, declineClaim: false })
    expect(artworkActions({ ...base, workflow: { source: 'manager_holds', claim_state: 'claimed' } })).toMatchObject({ acceptClaim: true, declineClaim: true, holds: false })
  })

  it('"I have it" only when no file exists and nobody claimed it yet', () => {
    expect(artworkActions(base).holds).toBe(true)
    expect(artworkActions({ ...base, artworkUploaded: true }).holds).toBe(false)
    expect(artworkActions({ ...base, workflow: { source: 'manager_holds', claim_state: 'accepted' } }).holds).toBe(false)
  })

  it('"ask the client" only with a file and no open or finished confirmation', () => {
    expect(artworkActions({ ...base, artworkUploaded: true }).askClient).toBe(true)
    expect(artworkActions({ ...base, artworkUploaded: true, confirmationState: 'requested' }).askClient).toBe(false)
    expect(artworkActions({ ...base, artworkUploaded: true, confirmationState: 'approved' }).askClient).toBe(false)
  })

  it('no artwork buttons once production has started', () => {
    for (const status of ['in_production', 'ready', 'delivered', 'completed']) {
      expect(artworkActions({ ...base, status, artworkUploaded: true }).any).toBe(false)
    }
  })
})

describe('QC needs a proof (BUG-028)', () => {
  afterEach(() => window.localStorage.clear())

  it('blocks QC without a proof or with a rejected one', () => {
    expect(proofBlocksQc('')).toBe('Upload a production proof before passing the quality check.')
    expect(proofBlocksQc(null)).toBe('Upload a production proof before passing the quality check.')
    expect(proofBlocksQc('manager_rejected')).toContain('rejected')
    expect(proofBlocksQc('uploaded')).toBe('')
    expect(proofBlocksQc('manager_approved')).toBe('')
  })

  it('labels proof states in plain words', () => {
    expect(proofStatusLabel('')).toBe('No proof uploaded yet')
    expect(proofStatusLabel('manager_approved')).toBe('Proof approved by the manager')
  })

  it('keeps QC ticks per assignment across reloads until cleared', () => {
    expect(QC_CHECKS).toHaveLength(5)
    writeQcTicks(11, [true, false, true])
    expect(readQcTicks(11)).toEqual([true, false, true, false, false])
    expect(readQcTicks(12)).toEqual([false, false, false, false, false])
    writeQcTicks(11, null)
    expect(readQcTicks(11)).toEqual([false, false, false, false, false])
  })
})

describe('payouts are read-only server values (item 7)', () => {
  it('printer sees the expected production payout and the server status', () => {
    expect(settlementAvailable(PRINTER_SETTLEMENT)).toBe(true)
    expect(payoutLines(PRINTER_SETTLEMENT)).toEqual([{ key: 'expected_production_payout', label: 'Your payout', value: '570.00', money: true }])
    expect(disbursedLabel(PRINTER_SETTLEMENT)).toBe('Not paid out yet')
  })

  it('manager sees their payout and the Printy fee', () => {
    expect(payoutLines(MANAGER_SETTLEMENT).map(line => [line.key, line.value])).toEqual([['expected_manager_payout', '137.00'], ['printy_fee', '91.00']])
  })

  it('the buyer has no settlement view', () => {
    expect(settlementAvailable({ status: 'not_available' })).toBe(false)
  })

  it('the split lists only the keys the server sent', () => {
    expect(splitLines(MANAGER_SPLIT).map(line => line.key)).toEqual(['client_total', 'production_cost', 'shop_payout', 'broker_payout', 'printy_fee'])
    expect(splitLines({ client_total: 798 }).map(line => line.key)).toEqual(['client_total'])
  })
})

describe('rate card prices (BUG-030, item 3)', () => {
  it.each([
    ['15', '15', ''],
    ['15.50', '15.5', ''],
    ['1,500', '1500', ''],
    ['1e3', '', 'must be a number like 15 or 15.50.'],
    ['abc', '', 'must be a number like 15 or 15.50.'],
    ['-5', '', 'cannot be negative.'],
    ['1.234', '', 'must be a number like 15 or 15.50.'],
  ])('"%s" â†’ "%s"', (raw, value, error) => {
    const parsed = parsePrice(raw, { label: 'Price' })
    expect(parsed.value).toBe(value)
    expect(parsed.error).toBe(error ? `Price ${error}` : '')
  })

  it('blocks a save with an empty or zero one-side price', () => {
    expect(priceErrors({ single_print: '' }, []).single_print).toBe('The one-side price is required.')
    expect(priceErrors({ single_print: '0' }, []).single_print).toBe('The one-side price must be more than 0.')
    expect(hasPriceErrors(priceErrors({ single_print: '20' }, [{ key: 'lam', active: true, price: 'abc' }]))).toBe(true)
    expect(hasPriceErrors(priceErrors({ single_print: '20' }, [{ key: 'lam', active: false, price: 'abc' }]))).toBe(false)
  })

  it('sends only inputs so the server recalculates every derived price', () => {
    const paper = { key: 'p350', gsm: 350, sheet_size: 'SRA3', paper_type: 'matte', price: '30', total_one_side: 55, single_side_price: 25, warnings: ['x'] }
    const body = previewBody([paper], [], { single_print: '20', double_print: '', surcharge: '5' })
    for (const field of RESOLVED_PAPER_FIELDS) expect(body.paper_rows[0]).not.toHaveProperty(field)
    expect(body.master_settings).toMatchObject({ single_print: '20', double_print: null, surcharge: '5' })
  })

  it('a save carries the version it was loaded with', () => {
    expect(saveBody([], [], { single_print: '20' }, {}, 24, '6')).toMatchObject({ expected_version: '6', shop_details: { standard_turnaround_hours: '24' } })
  })
})
