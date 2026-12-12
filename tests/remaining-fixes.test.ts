import { describe, expect, it } from 'vitest'
import { payoutReleased } from '../app/shared/job-progress'
import { stablePrinterStages } from '../app/shared/printer-stage'

describe('remaining production fixes', () => {
  it('keeps the accept step when the server drops it after acceptance', () => {
    const stages = stablePrinterStages(
      [{ key: 'artwork_check' }, { key: 'printing' }],
      '2026-12-05T10:00:00+03:00',
    )
    expect(stages.map(stage => stage.key)).toEqual(['accept', 'artwork_check', 'printing'])
    expect((stages[0] as { state?: string }).state).toBe('done')
  })

  it('does not count a completed-but-unreleased payout as paid out', () => {
    expect(payoutReleased('Not paid out yet')).toBe(false)
    expect(payoutReleased('Payout pending')).toBe(false)
    expect(payoutReleased('Payout released')).toBe(true)
    expect(payoutReleased('Paid out')).toBe(true)
  })
})
