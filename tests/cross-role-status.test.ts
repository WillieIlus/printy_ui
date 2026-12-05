/**
 * Batch 4 item 1 (QA BUG-018): one status vocabulary, one owner and one job
 * reference for the same job on every desk. The fixtures are the real API
 * payloads each role received for the same two jobs at the same moment.
 */
import { describe, expect, it } from 'vitest'
import { CROSS_ROLE as F } from './fixtures/cross-role'
import { JOB_STAGES, jobCode, jobStatusView, looksLikeJobCode, ownerLabel, trackHref } from '~/shared/job-status'

const MID = 'QR-20261204-0004'
const DONE = 'QR-20261204-0005'

describe('the payloads really disagree (the QA symptom)', () => {
  it('the raw fields each desk used to print differ for the same job', () => {
    expect(F.printerRow3.production_stage_label).toBe('Accepted')
    expect(F.managerRow3.next_step.stage_label).toBe('Assigned')
    expect(F.buyerRow3.workflow.current.label).toBe('Production')
    expect(F.printerRow3.code ?? null).toBeNull()
    expect(F.printerRow3.managed_reference).toMatch(/^MJ-/)
    expect(F.buyerRow3.next_step.waiting_label).toBe('Waiting on your manager')
    expect(F.managerRow3.next_step.waiting_label).toBe('Waiting on the printer')
  })
})

describe('jobStatusView: same job, same words on every desk', () => {
  const lists = {
    buyer: jobStatusView('buyer', F.buyerRow3),
    manager: jobStatusView('manager', F.managerRow3),
    printer: jobStatusView('printer', F.printerRow3),
  }
  const cards = {
    buyer: jobStatusView('buyer', F.buyerCard3),
    manager: jobStatusView('manager', F.managerCard3),
    printer: jobStatusView('printer', F.printerCard3),
  }

  it('one status label from list rows and cards alike', () => {
    for (const view of [...Object.values(lists), ...Object.values(cards)]) {
      expect(view.label).toBe('Production · Artwork check')
      expect(view.stageKey).toBe('production')
      expect(view.stageIndex).toBe(4)
      expect(view.stageCount).toBe(7)
    }
  })

  it('one reference: the QR- job code (law 10.1), never MJ-/Q-/PA-', () => {
    for (const view of [...Object.values(lists), ...Object.values(cards)]) expect(view.code).toBe(MID)
    expect(jobCode(F.printerRow3)).toBe(MID)
    expect(jobCode(F.publicTrack3)).toBe(MID)
    expect(jobCode({ quote_reference: 'Q-1', assignment_reference: 'PA-3', managed_reference: 'MJ-20261204-0004' })).toBe('MJ-20261204-0004')
  })

  it('the ball is with the printer on every desk, phrased for the viewer', () => {
    for (const view of [...Object.values(lists), ...Object.values(cards)]) expect(view.owner).toBe('printer')
    expect(lists.printer.ownerLabel).toBe('Waiting on you')
    expect(lists.printer.isMine).toBe(true)
    expect(lists.manager.ownerLabel).toBe('Waiting on the printer')
    // The buyer was told "Waiting on your manager" while the printer had it.
    expect(lists.buyer.ownerLabel).toBe('Waiting on the printer')
    expect(cards.buyer.ownerLabel).toBe('Waiting on the printer')
  })

  it('the signed-in and public track payloads give the same status and owner', () => {
    for (const [viewer, payload] of [['buyer', F.buyerTrack3], ['manager', F.managerTrack3], ['printer', F.printerTrack3], ['public', F.publicTrack3]] as const) {
      const view = jobStatusView(viewer, payload)
      expect(view.stageKey).toBe('production')
      expect(view.owner).toBe('printer')
      expect(view.code).toBe(MID)
    }
  })

  it('a completed job reads "Completed" with nobody holding the ball, on every payload', () => {
    for (const [viewer, payload] of [
      ['buyer', F.buyerRow4], ['manager', F.managerRow4], ['printer', F.printerRow4],
      ['buyer', F.buyerCard4], ['manager', F.managerCard4], ['printer', F.printerCard4],
      ['public', F.publicTrack4], ['buyer', F.buyerTrack4],
    ] as const) {
      const view = jobStatusView(viewer, payload)
      expect(view.label).toBe('Completed')
      expect(view.completed).toBe(true)
      expect(view.owner).toBe('none')
      expect(view.ownerName).toBe('Nobody · done')
      expect(view.code).toBe(DONE)
    }
  })
})

/** A printer row and the buyer/manager workflow the server would send with it. */
function pair(status: string, printerStage: string, workflowKey: string, substate: string) {
  return {
    printer: { managed_job_status: status, status: 'in_production', printer_workflow: { current_stage: printerStage }, next_step: { owner_role: 'printer' }, quote_request_reference: MID },
    buyer: { status, code: MID, workflow: { current: { key: workflowKey, substate }, owner: { role: 'manager' } }, next_step: { owner_role: 'manager' } },
    manager: { status, code: MID, workflow: { current: { key: workflowKey, substate }, owner: { role: 'printer' } }, next_step: { owner_role: 'printer' } },
  }
}

describe('printer rows (no workflow) map onto the same seven stages as the server', () => {
  const cases: Array<[string, string, string, string, string]> = [
    ['assigned', 'accept', 'production', 'Printer accepted', 'Production · Printer accepted'],
    ['in_production', 'printing', 'production', 'Printing', 'Production · Printing'],
    ['finishing', 'finishing:gloss-lamination', 'finishing', 'Gloss Lamination', 'Finishing · Gloss Lamination'],
    ['finishing', 'quality_check', 'qc', 'Quality check', 'Quality check'],
    ['finishing', 'ready_for_dispatch', 'delivery', 'Ready for dispatch', 'Delivery · Ready for dispatch'],
  ]
  it('a pending assignment says it is waiting for the printer to accept', () => {
    const row = { managed_job_status: 'assigned', status: 'pending', printer_workflow: { current_stage: 'accept' }, next_step: { owner_role: 'printer' }, quote_request_reference: MID }
    const view = jobStatusView('printer', row)
    expect(view.label).toBe('Production · Waiting for printer to accept')
    expect(view.owner).toBe('printer')
  })

  for (const [status, stage, key, substate, label] of cases) {
    it(`${status} / ${stage} -> "${label}" on all desks, printer has the ball`, () => {
      const rows = pair(status, stage, key, substate)
      const views = [jobStatusView('printer', rows.printer), jobStatusView('buyer', rows.buyer), jobStatusView('manager', rows.manager)]
      for (const view of views) {
        expect(view.label).toBe(label)
        expect(view.owner).toBe('printer')
        expect(view.code).toBe(MID)
      }
    })
  }

  it('dispatched (delivered): the buyer holds the ball on every desk', () => {
    const rows = pair('delivered', '', 'delivery', 'Delivered')
    rows.buyer.workflow.owner.role = 'buyer'
    for (const [viewer, row] of [['printer', rows.printer], ['buyer', rows.buyer], ['manager', rows.manager]] as const) {
      const view = jobStatusView(viewer, row)
      expect(view.label).toBe("Delivery · Dispatched · waiting for the buyer's handover code")
      expect(view.owner).toBe('buyer')
    }
    expect(jobStatusView('buyer', rows.buyer).ownerLabel).toBe('Waiting on you')
  })

  it('paid, not yet dispatched: the manager holds the ball', () => {
    const view = jobStatusView('buyer', { status: 'payment_confirmed', workflow: { current: { key: 'production', substate: 'Ready to dispatch' }, owner: { role: 'manager' } } })
    expect(view.label).toBe('Production · Ready to dispatch')
    expect(view.owner).toBe('manager')
    expect(view.ownerLabel).toBe('Waiting on your manager')
    expect(jobStatusView('manager', { status: 'payment_confirmed', workflow: { current: { key: 'production', substate: 'Ready to dispatch' }, owner: { role: 'manager' } } }).ownerLabel).toBe('Waiting on you')
  })

  it('artwork confirmation requested: the buyer holds it even mid-production', () => {
    const view = jobStatusView('manager', { status: 'assigned', workflow: { current: { key: 'production', substate: 'Artwork approval' }, owner: { role: 'buyer' } } })
    expect(view.owner).toBe('buyer')
  })
})

describe('small helpers', () => {
  it('seven stages, owner phrasing, code recognition, track link', () => {
    expect(JOB_STAGES.map(stage => stage.key)).toEqual(['quote', 'artwork', 'payment', 'production', 'finishing', 'qc', 'delivery'])
    expect(ownerLabel('manager', 'buyer')).toBe('Waiting on your manager')
    expect(ownerLabel('manager', 'printer')).toBe('Waiting on the manager')
    expect(ownerLabel('none', 'buyer', true)).toBe('Nobody · job complete')
    expect(looksLikeJobCode(' qr-20261204-0004 ')).toBe(true)
    expect(looksLikeJobCode('MJ-20261204-0004')).toBe(true)
    expect(looksLikeJobCode('hello')).toBe(false)
    expect(trackHref(MID)).toBe('/track?code=QR-20261204-0004')
  })
})
