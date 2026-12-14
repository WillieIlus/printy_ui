/**
 * The hero job ticket and any real ticket can show a determinate progress bar:
 * a real elapsed/remaining percentage, seven stage chips with per-stage times,
 * and the started/remaining labels. No indeterminate spinner.
 */
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import JobProgressBar from '../app/components/design/job/JobProgressBar.vue'
import { determinatePercent } from '../app/shared/job-progress'

const STAGES = [
  { key: 'quote', label: 'Quote', time: '30 secs', state: 'done' as const },
  { key: 'artwork', label: 'Artwork', time: '46 secs', state: 'done' as const },
  { key: 'payment', label: 'Payment', time: '55 secs', state: 'done' as const },
  { key: 'production', label: 'Production', time: '30 min', state: 'done' as const },
  { key: 'finishing', label: 'Finishing', time: '1 hr, 27 min', state: 'done' as const },
  { key: 'qc', label: 'Quality check', time: '3 min', state: 'current' as const },
  { key: 'delivery', label: 'Delivery', time: '50 secs', state: 'upcoming' as const },
]

describe('determinatePercent', () => {
  it('is the elapsed share of elapsed plus remaining', () => {
    expect(determinatePercent(120, 30)).toBe(80)
    expect(determinatePercent(30, 90)).toBe(25)
    expect(determinatePercent(0, 60)).toBe(0)
    expect(determinatePercent(60, 0)).toBe(100)
  })

  it('refuses to guess when the times are missing or unusable', () => {
    expect(determinatePercent(null, 30)).toBeNull()
    expect(determinatePercent(120, null)).toBeNull()
    expect(determinatePercent('', '')).toBeNull()
    expect(determinatePercent(-1, 30)).toBeNull()
    expect(determinatePercent(0, 0)).toBeNull()
  })

  it('clamps to 0–100', () => {
    expect(determinatePercent(500, 1)).toBe(100)
    expect(determinatePercent(1, 500)).toBe(0)
  })
})

describe('JobProgressBar', () => {
  it('renders a determinate bar, seven stage times, started/remaining and the owner', () => {
    const wrapper = mount(JobProgressBar, {
      props: {
        stages: STAGES,
        progress: 80,
        startedLabel: 'Started 2 hours ago',
        remainingLabel: 'Remaining 30 min',
      },
      slots: { owner: '<span data-testid="owner">Waiting for you</span>' },
    })

    const bar = wrapper.find('[data-testid="job-progress-bar"]')
    expect(bar.attributes('role')).toBe('progressbar')
    expect(bar.attributes('aria-valuemin')).toBe('0')
    expect(bar.attributes('aria-valuemax')).toBe('100')
    expect(bar.attributes('aria-valuenow')).toBe('80')
    expect(bar.attributes('aria-valuetext')).toBe('80% complete')
    // The fill is a real percentage, not an indeterminate animation.
    expect(bar.find('div').attributes('style')).toContain('width: 80%')

    expect(wrapper.findAll('[data-testid="stage-time"]').map(node => node.text())).toEqual([
      '30 secs', '46 secs', '55 secs', '30 min', '1 hr, 27 min', '3 min', '50 secs',
    ])
    expect(wrapper.text()).toContain('Started 2 hours ago')
    expect(wrapper.text()).toContain('Remaining 30 min')
    expect(wrapper.find('[data-testid="owner"]').text()).toBe('Waiting for you')
  })

  it('clamps an out-of-range percentage and reports it to assistive tech', () => {
    const wrapper = mount(JobProgressBar, { props: { stages: STAGES, progress: 140 } })
    expect(wrapper.find('[data-testid="job-progress-bar"]').attributes('aria-valuenow')).toBe('100')
    expect(wrapper.find('[data-testid="job-progress-bar"]').find('div').attributes('style')).toContain('width: 100%')
  })
})
