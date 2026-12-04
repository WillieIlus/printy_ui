/**
 * Batch 4 item 3 — public and signed-in tracking (QA BUG-017, BUG-031, BUG-040).
 *
 * Payloads mirror the live API on 2026-12-04:
 *  - signed out, GET /track/<code>/?phone=… (job 4, completed):
 *    quote_accepted is still `current` with completed_at null (backend bug);
 *  - signed in, GET /track/<code>/ (job 3, mid-production) with `timeline`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { trackStages, trackView, notFoundMessage, TRACK_MESSAGES } from '~/shared/track-view'
import { useAuthStore } from '~/stores/auth'
import type { AuthUser } from '~/shared/types'

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

const mounted: Array<{ unmount: () => void }> = []
afterEach(() => { while (mounted.length) mounted.pop()!.unmount() })

const STAGES = (current: string) => [
  { key: 'quote_accepted', label: 'Quote accepted', owner: 'buyer', state: 'current', started_at: '2026-12-04T09:00:00Z', completed_at: null },
  { key: 'artwork_approval', label: 'Artwork approval', owner: 'manager', state: current === 'artwork_approval' ? 'current' : 'completed', started_at: '2026-12-04T09:10:00Z', completed_at: current === 'artwork_approval' ? null : '2026-12-04T10:00:00Z' },
  { key: 'production', label: 'Production', owner: 'printer', state: 'pending', started_at: null, completed_at: null },
  { key: 'qc', label: 'Quality check', owner: 'printer', state: 'pending', started_at: null, completed_at: null },
  { key: 'delivery', label: 'Delivery', owner: 'printer', state: 'pending', started_at: null, completed_at: null },
]

/** Job 4 signed out: job_status completed, but quote_accepted "current". */
const DONE_PUBLIC = {
  code: 'QR-20261204-0005',
  current_stage: 'delivery',
  current_stage_label: 'Delivery',
  who_has_the_ball: 'none',
  next_action: '',
  stages: STAGES('delivery'),
  dates: { created_at: '2026-12-04T09:00:00Z', completed_at: '2026-12-04T18:20:00Z' },
  job_status: 'completed',
  raw_status: 'completed',
}

/**
 * Job 3 signed in as the buyer — copied from the live response: raw_status
 * "assigned", timing/timeline current_stage "production", and the server's
 * buyer mask (next_step.owner_role "manager", "Waiting on your manager")
 * while the printer holds the job (backend follow-up 17).
 */
const LIVE_STAGES = [
  { key: 'quote_accepted', label: 'Quote accepted', owner: 'buyer', state: 'current', started_at: '2026-12-04T20:01:28Z', completed_at: null, time_taken_minutes: 92 },
  { key: 'artwork_approval', label: 'Artwork approval', owner: 'manager', state: 'completed', started_at: '2026-12-07T09:00:00Z', completed_at: '2026-12-04T21:08:41Z', time_taken_minutes: 0 },
  { key: 'production', label: 'Production', owner: 'manager', state: 'completed', started_at: '2026-12-08T11:00:00Z', completed_at: '2026-12-04T21:08:41Z', time_taken_minutes: 0 },
  { key: 'qc', label: 'Quality check', owner: 'manager', state: 'pending', started_at: '2026-12-14T11:00:00Z', completed_at: null, time_taken_minutes: null },
  { key: 'delivery', label: 'Delivery', owner: 'manager', state: 'pending', started_at: '2026-12-15T09:00:00Z', completed_at: null, time_taken_minutes: null },
]
const MID_SIGNED_IN = {
  code: 'QR-20261204-0004',
  from_quote_ref: 'QR-20261204-0004',
  tracking_url: 'http://localhost:3000/track/QR-20261204-0004',
  job_status: 'Assigned',
  raw_status: 'assigned',
  timing: { due_date: '2026-12-17T13:00:00Z', current_stage: 'production', stage_label: 'Production', stage_owner: 'manager', is_late: false },
  next_step: { current_stage: 'assigned', stage_label: 'Assigned', canonical_stage: 'artwork_approval', owner_role: 'manager', waiting_label: 'Waiting on your manager', completed: false },
  timeline: { due_date: '2026-12-17T13:00:00Z', current_stage: 'production', is_late: false, total_taken_minutes: 92, stages: LIVE_STAGES },
}

function httpError(status: number, message: string) {
  return Object.assign(new Error(message), { statusCode: status, data: { message } })
}

describe('derived stage states (BUG-017)', () => {
  it('a completed job has every stage done — never "Quote accepted · Current"', () => {
    const stages = trackStages(DONE_PUBLIC, true)
    expect(stages.map(stage => stage.state)).toEqual(['completed', 'completed', 'completed', 'completed', 'completed'])
    const view = trackView(DONE_PUBLIC, 'public', new Date('2026-12-05T00:00:00Z'))
    expect(view.badge).toBe('Completed')
    expect(view.headline).toBe('Your job is complete.')
    expect(view.lastUpdated).toBe('2026-12-04T18:20:00.000Z')
  })

  it('mid-job: stages before the current one are done, later ones pending', () => {
    const stages = trackStages(MID_SIGNED_IN, false)
    // Server: quote_accepted "current", production "completed". Derived: in order.
    expect(stages.map(stage => stage.state)).toEqual(['completed', 'completed', 'current', 'pending', 'pending'])
  })

  it('the signed-in buyer sees the same owner the other desks see', () => {
    const view = trackView(MID_SIGNED_IN, 'buyer')
    expect(view.status.code).toBe('QR-20261204-0004')
    expect(view.status.ownerLabel).toBe('Waiting on the printer')
  })
})

describe('track page', () => {
  beforeEach(() => {
    apiMock.mockReset()
    const auth = useAuthStore()
    auth.$reset()
    auth.initialized = true
  })

  async function mountTrack(code = '') {
    const Track = (await import('~/components/track/TrackJob.vue')).default
    const wrapper = await mountSuspended(Track, { props: { initialCode: code } })
    mounted.push(wrapper)
    await flushPromises()
    return wrapper
  }

  it('signed out: job code + phone are both asked for, and the phone is sent', async () => {
    apiMock.mockResolvedValue(DONE_PUBLIC)
    const wrapper = await mountTrack()
    expect(wrapper.find('[data-testid="track-phone"]').exists()).toBe(true)
    await wrapper.find('[data-testid="track-code"]').setValue('qr-20261204-0005')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[data-testid="track-error"]').text()).toBe(TRACK_MESSAGES.missingPhone)
    expect(apiMock).not.toHaveBeenCalled()
    await wrapper.find('[data-testid="track-phone"]').setValue('0712345678')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(apiMock).toHaveBeenCalledWith('/track/QR-20261204-0005/', { auth: false, query: { phone: '0712345678' } })
    expect(wrapper.find('[data-testid="track-stage-quote_accepted"]').attributes('data-state')).toBe('completed')
    expect(wrapper.find('[data-testid="track-result"]').text()).not.toContain('Current')
    expect(wrapper.find('[data-testid="track-badge"]').text()).toBe('Completed')
    expect(wrapper.find('[data-testid="track-updated"]').text()).not.toContain('—')
    expect(wrapper.find('[data-testid="job-code"]').text()).toBe('QR-20261204-0005')
  })

  it('BUG-040/031: an unknown code or wrong phone gets one clear message, not "Not found."', async () => {
    apiMock.mockRejectedValue(httpError(404, 'Not found.'))
    const wrapper = await mountTrack()
    await wrapper.find('[data-testid="track-code"]').setValue('QR-19990101-0001')
    await wrapper.find('[data-testid="track-phone"]').setValue('0700000000')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    const message = wrapper.find('[data-testid="track-error"]').text()
    expect(message).toBe(notFoundMessage('QR-19990101-0001'))
    expect(message).not.toBe('Not found.')
    expect(message).not.toMatch(/email address/i)
  })

  it('rejects text that is not a job code before calling the API', async () => {
    const wrapper = await mountTrack()
    await wrapper.find('[data-testid="track-code"]').setValue('my business cards')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('[data-testid="track-error"]').text()).toBe(TRACK_MESSAGES.badCode)
    expect(apiMock).not.toHaveBeenCalled()
  })

  it('signed in: ?code= opens the job straight away, with no phone or email asked', async () => {
    const auth = useAuthStore()
    auth.user = { id: 5, email: 'wanjiku.qa@example.com', name: 'Wanjiku', roles: ['buyer'], primary_role: 'buyer' } as unknown as AuthUser
    apiMock.mockResolvedValue(MID_SIGNED_IN)
    const wrapper = await mountTrack('QR-20261204-0004')
    expect(apiMock).toHaveBeenCalledWith('/track/QR-20261204-0004/')
    expect(wrapper.find('[data-testid="track-phone"]').exists()).toBe(false)
    expect(wrapper.text()).not.toMatch(/email address|phone number/i)
    expect(wrapper.find('[data-testid="job-owner"]').text()).toBe('Waiting on the printer')
    expect(wrapper.find('[data-testid="track-stage-production"]').attributes('data-state')).toBe('current')
    expect(wrapper.find('[data-testid="track-stage-quote_accepted"]').attributes('data-state')).toBe('completed')
  })

  it('signed in, job not on the account: then (and only then) the phone is asked for', async () => {
    const auth = useAuthStore()
    auth.user = { id: 5, email: 'x@example.com', name: 'X', roles: ['buyer'], primary_role: 'buyer' } as unknown as AuthUser
    apiMock.mockRejectedValueOnce(httpError(404, 'Not found.'))
    const wrapper = await mountTrack('QR-20261204-0004')
    expect(wrapper.find('[data-testid="track-error"]').text()).toBe(TRACK_MESSAGES.notOnAccount)
    expect(wrapper.find('[data-testid="track-phone"]').exists()).toBe(true)
  })
})

describe('/track/<code> share link (law 7.7 tracking_url)', () => {
  it('is a real route', () => {
    const paths = useRouter().getRoutes().map(route => route.path)
    expect(paths).toContain('/track')
    expect(paths.some(path => path.startsWith('/track/:code'))).toBe(true)
  })
})
