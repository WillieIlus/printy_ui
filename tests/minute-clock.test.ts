import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

describe('shared relative-time clock', () => {
  it('uses a single app-level minute interval and no per-card intervals', () => {
    const clock = readFileSync('app/plugins/minute-clock.client.ts', 'utf8')
    const eventCard = readFileSync('app/components/job/OrderActivityTimeline.vue', 'utf8')
    const stageTimeline = readFileSync('app/components/design/job/JobDetailTimeline.vue', 'utf8')
    expect(clock).toContain('window.setInterval')
    expect(clock).toContain('60_000')
    expect(eventCard).not.toMatch(/setInterval|setTimeout/)
    expect(stageTimeline).not.toMatch(/setInterval|setTimeout/)
  })
})
