/**
 * Batch 3 item 5: the public tracker shows time taken per stage and in total
 * from the law 7.6 stage_timeline (states: completed | current | overdue | pending).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

const mounted: Array<{ unmount: () => void }> = []
afterEach(() => { while (mounted.length) mounted.pop()!.unmount() })

beforeEach(() => {
  apiMock.mockReset()
  apiMock.mockResolvedValue({
    job_code: 'QR-20261204-0007',
    status: 'in_production',
    estimated_ready: '2026-12-17T13:00:00Z',
    is_late: false,
    timeline: {
      due_date: '2026-12-17T13:00:00Z',
      current_stage: 'production',
      is_late: false,
      lateness_minutes: 0,
      time_remaining_minutes: 100,
      total_allowed_minutes: 4800,
      total_taken_minutes: 185,
      stages: [
        { key: 'quote_accepted', label: 'Quote accepted', owner: 'buyer', state: 'completed', time_taken_minutes: 5 },
        { key: 'artwork_approval', label: 'Artwork approval', owner: 'manager', state: 'completed', time_taken_minutes: 60 },
        { key: 'production', label: 'Production', owner: 'printer', state: 'current', time_taken_minutes: 120 },
        { key: 'qc', label: 'Quality check', owner: 'printer', state: 'pending', time_taken_minutes: null },
        { key: 'delivery', label: 'Delivery', owner: 'printer', state: 'pending', time_taken_minutes: null },
      ],
    },
  })
})

describe('public tracker — time taken (item 5)', () => {
  it('shows per-stage time and the total', async () => {
    const Page = (await import('~/pages/track/index.vue')).default
    const wrapper = await mountSuspended(Page)
    mounted.push(wrapper)
    await flushPromises()
    await wrapper.find('[data-testid="track-code"]').setValue('QR-20261204-0007')
    // Batch 4 item 3: signed out, the phone on the job is required.
    await wrapper.find('[data-testid="track-phone"]').setValue('0712345678')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[data-testid="track-total"]').text()).toBe('Time taken so far 3 h 5 min')
    expect(wrapper.find('[data-testid="track-taken-artwork_approval"]').text()).toBe('Took 1 h')
    expect(wrapper.find('[data-testid="track-taken-production"]').text()).toBe('So far 2 h')
    expect(wrapper.find('[data-testid="track-taken-qc"]').exists()).toBe(false)
  })
})
