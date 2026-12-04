import { describe, expect, it } from 'vitest'

import { buildJobView, buildTrackView, managerEarnings, trackingLookup } from '../app/shared/job-view'
import { buildBreadcrumbs } from '../app/shared/breadcrumbs'
import { ownerPhrase, waitingOnLabel } from '../app/shared/vocabulary'

function card(overrides: Record<string, unknown> = {}) {
  const value = {
    id: 51,
    code: 'QR-20261204-0051',
    title: '100 business cards',
    stage: { key: 'production', label: 'Production' },
    owner: { role: 'printer', label: 'Waiting on the printer' },
    next_action: { code: 'advance_production', label: 'Printing', actor: 'printer' },
    workflow: {
      stages: [
        { key: 'quote', label: 'Quote', index: 1, state: 'done', is_current: false, is_done: true, is_action_needed: false },
        { key: 'artwork', label: 'Artwork', index: 2, state: 'done', is_current: false, is_done: true, is_action_needed: false },
        { key: 'payment', label: 'Payment', index: 3, state: 'done', is_current: false, is_done: true, is_action_needed: false },
        { key: 'production', label: 'Production', index: 4, state: 'current', is_current: true, is_done: false, is_action_needed: false },
        { key: 'finishing', label: 'Finishing', index: 5, state: 'upcoming', is_current: false, is_done: false, is_action_needed: false },
        { key: 'qc', label: 'Quality check', index: 6, state: 'upcoming', is_current: false, is_done: false, is_action_needed: false },
        { key: 'delivery', label: 'Delivery', index: 7, state: 'upcoming', is_current: false, is_done: false, is_action_needed: false },
      ],
      current: { key: 'production', index: 4, label: 'Production', substate: 'Printing', state: 'current' },
      completed: false,
      cancelled: false,
      disputed: false,
      owner: { role: 'printer', label: 'Waiting on the printer' },
      next_action: { code: 'advance_production', label: 'Printing', actor: 'printer' },
      is_action_needed: false,
      due_at: null,
      is_late: false,
    },
    thread: [],
    secondary_actions: [],
  }
  return { ...value, ...overrides }
}

describe('one job view', () => {
  it('gives buyer, manager and printer the same stage and code', () => {
    const shared = card()
    const buyer = buildJobView({ card: shared as never, viewer: 'buyer' })
    const manager = buildJobView({ card: shared as never, viewer: 'manager' })
    const printer = buildJobView({ card: shared as never, viewer: 'printer' })

    expect([buyer.stageLabel, manager.stageLabel, printer.stageLabel]).toEqual(['Production', 'Production', 'Production'])
    expect([buyer.code, manager.code, printer.code]).toEqual(['QR-20261204-0051', 'QR-20261204-0051', 'QR-20261204-0051'])
    expect(buyer.stages).toHaveLength(5)
    expect(buyer.currentStageKey).toBe('production')
    expect(buyer.stages.map(stage => stage.key)).toEqual(['quote_accepted', 'artwork_approval', 'production', 'qc', 'delivery'])
  })

  it('shows the printer as owner to the buyer when production is running', () => {
    const buyerCard = card({
      owner: { role: 'manager', label: 'Waiting on your manager' },
      workflow: {
        ...card().workflow,
        owner: { role: 'manager', label: 'Waiting on your manager' },
        current: { key: 'production', index: 4, label: 'Production', substate: 'Printing', state: 'current' },
      },
    })
    const view = buildJobView({ card: buyerCard as never, viewer: 'buyer' })
    expect(view.ownerRole).toBe('printer')
    expect(view.ownerLabel).toBe('Waiting on the printer')
    expect(ownerPhrase('printer', 'buyer')).toBe('the printer')
    expect(waitingOnLabel('printer', 'buyer')).toBe('Waiting on the printer')
  })

  it('does not show a current stage after completion', () => {
    const completedCard = card({
      stage: { key: 'delivery', label: 'Delivery' },
      workflow: {
        ...card().workflow,
        completed: true,
        current: { key: 'delivery', index: 7, label: 'Delivery', substate: 'Completed', state: 'done' },
        owner: { role: 'none', label: 'No action needed' },
        next_action: { code: 'none', label: 'No action needed', actor: 'none' },
      },
    })
    const view = buildJobView({ card: completedCard as never, viewer: 'buyer' })
    expect(view.statusLabel).toBe('Completed')
    expect(view.completed).toBe(true)
    expect(view.currentStageKey).toBeNull()
    expect(view.stages.every(stage => stage.state === 'done')).toBe(true)
    expect(view.ownerLabel).toBe('No action needed')
  })

  it('always uses the card code before a fallback reference', () => {
    const view = buildJobView({
      card: card() as never,
      job: { code: 'MJ-OLD', job_reference: 'MJ-OLDER' },
      viewer: 'manager',
    })
    expect(view.code).toBe('QR-20261204-0051')
  })
})

describe('desk navigation', () => {
  it('builds one breadcrumb trail with the job code as the leaf', () => {
    const crumbs = buildBreadcrumbs({
      home: '/app/manager/jobs',
      homeLabel: 'Manager desk',
      path: '/app/manager/jobs/51',
      meta: { breadcrumb: [{ label: 'Jobs', to: '/app/manager/jobs' }] },
      leaf: 'QR-20261204-0051',
    })
    expect(crumbs.map(crumb => crumb.label)).toEqual(['Manager desk', 'Jobs', 'QR-20261204-0051'])
    expect(crumbs[1]?.to).toBe('/app/manager/jobs')
  })
})

describe('manager earnings', () => {
  it('reads the settlement payout, never the gross margin', () => {
    const earnings = managerEarnings({
      settlement: { manager_payout: '137.00', gross_margin: '228.00', printy_fee: '91.00' },
      pricing: { manager_payout: '999.00', gross_margin: '999.00' },
    })
    expect(earnings.managerPayout).toBe('137.00')
    expect(earnings.grossMargin).toBe('228.00')
    expect(earnings.printyFee).toBe('91.00')
  })
})

describe('tracking', () => {
  it('uses authenticated lookup without a contact challenge when signed in', () => {
    const lookup = trackingLookup({ code: 'QR-20261204-0051', signedIn: true })
    expect(lookup.auth).toBe(true)
    expect(lookup.requiresContact).toBe(false)
    expect(lookup.query).toBeUndefined()
    expect(lookup.path).toBe('/track/QR-20261204-0051/')
  })

  it('uses the phone challenge for a signed-out lookup', () => {
    const lookup = trackingLookup({ code: 'QR-20261204-0051', phone: '0712 000 111', signedIn: false })
    expect(lookup.auth).toBe(false)
    expect(lookup.requiresContact).toBe(true)
    expect(lookup.query).toEqual({ phone: '0712 000 111' })
    expect(lookup.path).toBe('/public/managed-jobs/track/QR-20261204-0051/')
  })

  it('never renders a completed job as a current quote stage', () => {
    const view = buildTrackView({
      viewer: 'buyer',
      payload: {
        code: 'QR-20261204-0051',
        raw_status: 'completed',
        job_status: 'Completed',
        timeline: {
          current_stage: 'quote_accepted',
          stages: [
            { key: 'quote_accepted', label: 'Quote accepted', state: 'current' },
            { key: 'artwork_approval', label: 'Artwork approval', state: 'pending' },
            { key: 'production', label: 'Production', state: 'pending' },
            { key: 'qc', label: 'Quality check', state: 'pending' },
            { key: 'delivery', label: 'Delivery', state: 'pending' },
          ],
        },
      },
    })
    expect(view.statusLabel).toBe('Completed')
    expect(view.stageLabel).toBe('Completed')
    expect(view.currentStageKey).toBeNull()
    expect(view.stages.some(stage => stage.state === 'current')).toBe(false)
  })

  it('shows the printer role when the buyer tracking stage is production', () => {
    const view = buildTrackView({
      viewer: 'buyer',
      payload: {
        raw_status: 'in_production',
        current_stage: 'production',
        timing: { stage_owner: 'manager', current_stage: 'production' },
        timeline: {
          current_stage: 'production',
          stages: [{ key: 'production', label: 'Production', owner: 'manager', state: 'current' }],
        },
      },
    })
    expect(view.ownerRole).toBe('printer')
    expect(view.ownerLabel).toBe('Waiting on the printer')
  })
})
