import { describe, it, expect } from 'vitest'
import { toNextActionItem, buildWorkflowPanel } from '~/utils/design/next-action'

/**
 * Audit A: a completed job must never repeat an earlier stage's instruction.
 * The backend can still serve the quote-stage explanation after delivery; the
 * projection overrides it from the job status alone.
 */

function deliveredJob(overrides: Record<string, unknown> = {}) {
  return {
    id: 31,
    job_code: 'MJ-31',
    status: 'completed',
    next_step: {
      current_stage: 'completed',
      stage_label: 'Quote',
      owner_role: 'buyer',
      is_mine: true,
      overdue_level: 'none',
      // Stale backend copy from the quote stage:
      explanation: 'Your Print Manager has done the pricing for you. Review the price and delivery date, then accept when you are ready.',
      next_action: { key: 'accept_quote', label: 'Accept quote', target: '/app/buyer/jobs/31' },
      due_at: '2026-12-10T15:43:00Z',
    },
    ...overrides,
  }
}

describe('completed jobs never show stage instructions (audit A)', () => {
  it('replaces the stale backend explanation with the completed state', () => {
    const item = toNextActionItem(deliveredJob(), 'buyer')

    expect(item.completed).toBe(true)
    expect(item.headline).toBe('Job completed')
    expect(item.next_action).toBeNull()
    expect(item.explanation).not.toContain('pricing')
    expect(item.explanation).not.toContain('Review the price')
    expect(item.explanation).toContain('Delivered')
    expect(item.waiting_label).toBeNull()
    expect(item.is_mine).toBe(false)
    expect(item.overdue_level).toBe('none')
  })

  it('keeps a live job explanation from the backend', () => {
    const item = toNextActionItem(deliveredJob({
      status: 'in_production',
      next_step: {
        current_stage: 'production',
        owner_role: 'printer',
        is_mine: false,
        overdue_level: 'none',
        explanation: 'The shop is printing your job.',
        next_action: { key: 'start_printing', label: 'Start printing', target: '/app/printer/jobs/31' },
      },
    }), 'buyer')

    expect(item.completed).toBe(false)
    expect(item.explanation).toBe('The shop is printing your job.')
    expect(item.is_mine).toBe(false)
  })

  it('drops the stale next action from the workflow panel of a completed job', () => {
    const panel = buildWorkflowPanel(deliveredJob())
    expect(panel).not.toBeNull()
    expect(panel!.nextAction).toBeNull()
    expect(panel!.badge.label).toBe('Delivered')
  })

  it('excludes completed jobs from the mine-filtered attention list', () => {
    const items = [
      deliveredJob(),
      deliveredJob({ id: 32, job_code: 'MJ-32', status: 'in_production', next_step: { current_stage: 'production', owner_role: 'buyer', is_mine: true, overdue_level: 'none', next_action: { key: 'confirm_delivery', label: 'Confirm delivery', target: '/app/buyer/jobs/32' } } }),
    ]
    const attention = items.map(job => toNextActionItem(job, 'buyer')).filter(item => item.is_mine)
    expect(attention).toHaveLength(1)
    expect(attention[0]!.headline).toBe('Confirm delivery')
  })
})
