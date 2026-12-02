import { describe, expect, it } from 'vitest'
import {
  activePhaseKey,
  deriveOnboardingPhases,
  stepRoute,
  type PrinterSetupStatus,
} from '~/shared/printer-onboarding'

const allDone: PrinterSetupStatus = {
  is_confirmed: true,
  steps: [
    { code: 'machine', done: true },
    { code: 'paper', done: true },
    { code: 'printing_rate', done: true },
    { code: 'standard_turnaround', done: true },
    { code: 'confirm', done: true },
  ],
}

const freshShop: PrinterSetupStatus = {
  is_confirmed: false,
  steps: [
    { code: 'machine', done: true },
    { code: 'paper', done: false },
    { code: 'printing_rate', done: false },
    { code: 'standard_turnaround', done: false },
    { code: 'confirm', done: false },
  ],
}

describe('deriveOnboardingPhases', () => {
  it('keeps everything pending before a shop exists', () => {
    const phases = deriveOnboardingPhases(null, false)
    expect(phases.map((phase) => phase.done)).toEqual([false, false, false])
    expect(activePhaseKey(phases)).toBe('shop')
  })

  it('completes the shop phase once the machine exists, prices still pending', () => {
    const phases = deriveOnboardingPhases(freshShop, true)
    expect(phases.map((phase) => phase.done)).toEqual([true, false, false])
    expect(activePhaseKey(phases)).toBe('prices')
  })

  it('completes prices only when paper, rate and turnaround are all set', () => {
    const partial: PrinterSetupStatus = {
      is_confirmed: false,
      steps: freshShop.steps!.map((step) => ({
        ...step,
        done: ['machine', 'paper', 'printing_rate'].includes(step.code),
      })),
    }
    const phases = deriveOnboardingPhases(partial, true)
    expect(phases.map((phase) => phase.done)).toEqual([true, false, false])
    expect(activePhaseKey(phases)).toBe('prices')
  })

  it('completes everything when the rate card is confirmed', () => {
    const phases = deriveOnboardingPhases(allDone, true)
    expect(phases.map((phase) => phase.done)).toEqual([true, true, true])
    expect(activePhaseKey(phases)).toBe('live')
  })

  it('ignores shop-scoped status when the shop does not exist yet', () => {
    const phases = deriveOnboardingPhases(freshShop, false)
    expect(phases.map((phase) => phase.done)).toEqual([false, false, false])
  })
})

describe('stepRoute', () => {
  it('sends the paper step to the price wizard (prices live there)', () => {
    expect(stepRoute({ code: 'paper' })).toBe('/app/printer/rates')
  })

  it('keeps the turnaround anchor to the wizard profile section', () => {
    expect(stepRoute({ code: 'standard_turnaround' })).toBe('/app/printer/rates#shop-profile')
  })

  it('sends the machine step to the shop page', () => {
    expect(stepRoute({ code: 'machine' })).toBe('/app/printer/shop')
  })

  it('falls back to the wizard for unknown steps', () => {
    expect(stepRoute({ code: 'mystery' })).toBe('/app/printer/rates')
  })
})
