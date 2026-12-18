import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, onMounted } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import JobRow from '~/components/job/JobRow.vue'
import LiveUpdatedNote from '~/components/LiveUpdatedNote.vue'
import { useLiveDesk } from '~/composables/useLiveDesk'
import { useLiveDetailRefresh } from '~/composables/useLiveDetailRefresh'
import { LIVE_DESK_INTERVAL_MS, liveDeskBackoffMs } from '~/shared/live-desk'
import { resetMutationActivity } from '~/shared/mutation-activity'
import { assignment } from './fixtures/production-flow'
import { useAttentionStore } from '~/stores/attention'
import { useCalculatorStore } from '~/stores/calculator'
import { useClientJobsStore } from '~/stores/client-jobs'
import { useClientResponsesStore } from '~/stores/responses'
import { useLiveDeskStore } from '~/stores/live-desk'
import { useManagerStore } from '~/stores/manager'
import { useNotificationsStore } from '~/stores/notifications'
import { usePrinterJobsStore } from '~/stores/printer-jobs'

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

const mounted: Array<{ unmount: () => void }> = []
afterEach(() => {
  while (mounted.length) mounted.pop()!.unmount()
  vi.useRealTimers()
  resetMutationActivity()
})

beforeEach(() => {
  useAttentionStore().$reset()
  useCalculatorStore().$reset()
  useClientJobsStore().$reset()
  useClientResponsesStore().$reset()
  useLiveDeskStore().$reset()
  useManagerStore().$reset()
  useNotificationsStore().$reset()
  usePrinterJobsStore().$reset()
  apiMock.mockReset()
})

function mountLive(options: { role?: 'buyer' | 'manager' | 'printer'; intervalMs?: number; random?: () => number; isMutationRunning?: () => boolean } = {}) {
  const role = options.role ?? 'manager'
  const Harness = defineComponent({
    setup() {
      useLiveDesk(() => role, {
        intervalMs: options.intervalMs,
        random: options.random,
        isMutationRunning: options.isMutationRunning,
      })
      return () => h('div', { 'data-testid': 'live-harness' })
    },
  })
  return mountSuspended(Harness)
}

function okChanges(overrides: Record<string, unknown> = {}) {
  return { cursor: 1, unread_count: 0, attention_total: 0, changed: [], ...overrides }
}

describe('live desk scheduler', () => {
  it('sends the stored cursor + If-None-Match and treats 304 as a no-op', async () => {
    vi.useFakeTimers()
    const requests: Array<Record<string, unknown>> = []
    let calls = 0
    apiMock.mockImplementation(async (url: string, options: Record<string, unknown> = {}) => {
      if (url !== '/me/changes/') return []
      calls += 1
      requests.push(options)
      if (calls === 1) {
        options.onResponse?.({ response: { status: 200, headers: new Headers({ ETag: '"changes-7-2"' }) } })
        return okChanges({ cursor: 7, unread_count: 2, attention_total: 1 })
      }
      options.onResponse?.({ response: { status: 304, headers: new Headers({ ETag: '"changes-7-2"' }) } })
      return undefined
    })

    const wrapper = await mountLive({ role: 'manager' })
    mounted.push(wrapper)
    await flushPromises()
    expect(calls).toBe(0)

    await vi.advanceTimersByTimeAsync(LIVE_DESK_INTERVAL_MS)
    await flushPromises()
    expect(calls).toBe(1)
    expect(useLiveDeskStore().cursor).toBe(7)
    expect(useLiveDeskStore().etag).toBe('"changes-7-2"')
    expect(useNotificationsStore().unreadCount).toBe(2)
    expect(useAttentionStore().total).toBe(1)

    await vi.advanceTimersByTimeAsync(LIVE_DESK_INTERVAL_MS)
    await flushPromises()
    expect(calls).toBe(2)
    expect(requests[1]!.query).toEqual({ since: 7 })
    expect((requests[1]!.headers as Record<string, string>)['If-None-Match']).toBe('"changes-7-2"')
    // 304 does not move the cursor, clear highlights or touch counts.
    expect(useLiveDeskStore().cursor).toBe(7)
    expect(useNotificationsStore().unreadCount).toBe(2)
    expect(useAttentionStore().total).toBe(1)
  })

  it('backs off exponentially with jitter on errors and resets after success', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    let calls = 0
    let fail = true
    apiMock.mockImplementation(async (url: string, options: Record<string, unknown> = {}) => {
      if (url !== '/me/changes/') return []
      calls += 1
      if (fail) throw new Error('offline')
      options.onResponse?.({ response: { status: 200, headers: new Headers({ ETag: '"ok"' }) } })
      return okChanges({ cursor: calls })
    })

    const wrapper = await mountLive({ role: 'manager', intervalMs: 20_000, random: () => 0 })
    mounted.push(wrapper)
    await flushPromises()
    expect(calls).toBe(0)

    // First scheduled poll fails; error attempt 1 waits 2 x interval = 40s.
    await vi.advanceTimersByTimeAsync(20_000)
    await flushPromises()
    expect(calls).toBe(1)
    await vi.advanceTimersByTimeAsync(39_999)
    expect(calls).toBe(1)
    await vi.advanceTimersByTimeAsync(1)
    await flushPromises()
    expect(calls).toBe(2)
    // Error attempt 2 waits 4 x interval = 80s.
    await vi.advanceTimersByTimeAsync(79_999)
    expect(calls).toBe(2)
    await vi.advanceTimersByTimeAsync(1)
    await flushPromises()
    expect(calls).toBe(3)

    fail = false
    // Error attempt 3 waits 8 x interval = 160s.
    await vi.advanceTimersByTimeAsync(160_000)
    await flushPromises()
    expect(calls).toBe(4)
    // Success resets to the normal 20s interval.
    await vi.advanceTimersByTimeAsync(20_000)
    await flushPromises()
    expect(calls).toBe(5)
  })

  it('computes exponential backoff with jitter and a cap', () => {
    const first = liveDeskBackoffMs(1, () => 0, 20_000)
    const firstJitter = liveDeskBackoffMs(1, () => 1, 20_000)
    const second = liveDeskBackoffMs(2, () => 0, 20_000)
    expect(first).toBe(40_000)
    expect(firstJitter).toBe(50_000)
    expect(second).toBe(80_000)
    expect(liveDeskBackoffMs(20, () => 0, 20_000)).toBe(300_000)
  })

  it('pauses while document.hidden and immediately polls on visibility/focus', async () => {
    vi.useFakeTimers()
    let hidden = true
    const descriptor = Object.getOwnPropertyDescriptor(document, 'hidden')
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
    let calls = 0
    apiMock.mockImplementation(async (url: string) => {
      if (url !== '/me/changes/') return []
      calls += 1
      return okChanges({ cursor: calls })
    })

    try {
      const wrapper = await mountLive({ role: 'buyer' })
      mounted.push(wrapper)
      await flushPromises()
      expect(calls).toBe(0)
      await vi.advanceTimersByTimeAsync(LIVE_DESK_INTERVAL_MS * 3)
      expect(calls).toBe(0)

      hidden = false
      document.dispatchEvent(new Event('visibilitychange'))
      await flushPromises()
      await vi.advanceTimersByTimeAsync(0)
      await flushPromises()
      expect(calls).toBe(1)

      hidden = true
      document.dispatchEvent(new Event('visibilitychange'))
      await vi.advanceTimersByTimeAsync(LIVE_DESK_INTERVAL_MS * 3)
      expect(calls).toBe(1)
      window.dispatchEvent(new Event('focus'))
      await vi.advanceTimersByTimeAsync(0)
      await flushPromises()
      expect(calls).toBe(1)

      hidden = false
      window.dispatchEvent(new Event('focus'))
      await vi.advanceTimersByTimeAsync(0)
      await flushPromises()
      expect(calls).toBe(2)
    } finally {
      if (descriptor) Object.defineProperty(document, 'hidden', descriptor)
      else delete (document as unknown as Record<string, unknown>).hidden
    }
  })

  it('skips a tick while an action mutation is running', async () => {
    vi.useFakeTimers()
    let mutation = true
    let calls = 0
    apiMock.mockImplementation(async (url: string) => {
      if (url !== '/me/changes/') return []
      calls += 1
      return okChanges({ cursor: calls })
    })

    const wrapper = await mountLive({ role: 'manager', isMutationRunning: () => mutation })
    mounted.push(wrapper)
    await flushPromises()
    expect(calls).toBe(0)
    // First tick is skipped; it reschedules the normal interval instead of firing.
    await vi.advanceTimersByTimeAsync(LIVE_DESK_INTERVAL_MS)
    expect(calls).toBe(0)

    mutation = false
    await vi.advanceTimersByTimeAsync(LIVE_DESK_INTERVAL_MS)
    await flushPromises()
    expect(calls).toBe(1)
  })

  it('never overlaps requests and queues one immediate poll after an in-flight response', async () => {
    vi.useFakeTimers()
    let calls = 0
    let active = 0
    let maxActive = 0
    const pending: Array<() => void> = []
    apiMock.mockImplementation((url: string) => {
      if (url !== '/me/changes/') return Promise.resolve([])
      calls += 1
      active += 1
      maxActive = Math.max(maxActive, active)
      return new Promise((resolve) => {
        pending.push(() => {
          active -= 1
          resolve(okChanges({ cursor: calls }))
        })
      })
    })

    const wrapper = await mountLive({ role: 'manager' })
    mounted.push(wrapper)
    await flushPromises()
    expect(calls).toBe(0)

    await vi.advanceTimersByTimeAsync(LIVE_DESK_INTERVAL_MS)
    await flushPromises()
    expect(calls).toBe(1)

    // Timer cannot fire a second request while the first is still in flight.
    await vi.advanceTimersByTimeAsync(LIVE_DESK_INTERVAL_MS * 3)
    expect(calls).toBe(1)
    window.dispatchEvent(new Event('focus'))
    window.dispatchEvent(new Event('online'))
    await flushPromises()
    expect(calls).toBe(1)

    pending.shift()!()
    await flushPromises()
    await vi.advanceTimersByTimeAsync(0)
    await flushPromises()
    expect(calls).toBe(2)
    expect(maxActive).toBe(1)

    // Resolve the second request; no duplicate queued poll remains.
    pending.shift()!()
    await flushPromises()
    await vi.advanceTimersByTimeAsync(0)
    await flushPromises()
    expect(calls).toBe(2)
    expect(maxActive).toBe(1)
  })
})

describe('live desk detail refresh', () => {
  it('refreshes and shows Updated just now, but waits while the user is typing', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const refresh = vi.fn()
    const Harness = defineComponent({
      setup() {
        const liveDesk = useLiveDeskStore()
        const { updatedJustNow } = useLiveDetailRefresh({ kind: () => 'job', id: () => 7, refresh })
        return () => h('div', [
          h('input', { 'data-testid': 'typing-input' }),
          h(LiveUpdatedNote, { show: updatedJustNow.value }),
          h('span', { 'data-testid': 'version' }, String(liveDesk.jobVersion(7))),
        ])
      },
    })
    const wrapper = await mountSuspended(Harness)
    mounted.push(wrapper)

    useLiveDeskStore().markChanged([7], [])
    await flushPromises()
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-testid="live-updated-note"]').text()).toBe('Updated just now')

    const input = wrapper.find('[data-testid="typing-input"]').element
    const activeDescriptor = Object.getOwnPropertyDescriptor(document, 'activeElement')
    Object.defineProperty(document, 'activeElement', { configurable: true, get: () => input })
    try {
      useLiveDeskStore().markChanged([7], [])
      await flushPromises()
      expect(refresh).toHaveBeenCalledTimes(1)

      Object.defineProperty(document, 'activeElement', { configurable: true, get: () => document.body })
      document.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
      await flushPromises()
      expect(refresh).toHaveBeenCalledTimes(2)
    } finally {
      if (activeDescriptor) Object.defineProperty(document, 'activeElement', activeDescriptor)
      else delete (document as unknown as Record<string, unknown>).activeElement
    }
  })
})

describe('live desk in-place updates', () => {
  it('refreshes a changed job row without collapsing an expanded card or blanking the list', async () => {
    vi.useFakeTimers()
    let assignmentCalls = 0
    const first = assignment({ id: 11, code: 'QR-OLD', managed_job: 7, section_label: 'Before', attention: { needs_you: false, primary_code: null, reasons: [] } }, 'artwork_check')
    const second = assignment({ id: 11, code: 'QR-NEW', managed_job: 7, section_label: 'After', attention: { needs_you: true, primary_code: 'advance_production', reasons: [{ code: 'advance_production', label: 'Advance production', target: '/app/printer/jobs/11' }] } }, 'artwork_check')
    apiMock.mockImplementation(async (url: string, options: Record<string, unknown> = {}) => {
      if (url === '/me/changes/') {
        options.onResponse?.({ response: { status: 200, headers: new Headers({ ETag: '"r1"' }) } })
        return okChanges({
          cursor: 1,
          attention_total: 1,
          changed: [{ object_type: 'managed_job', object_id: 7, managed_job_id: 7, quote_request_id: null, event: 'ready', notification_id: 2 }],
        })
      }
      if (url === '/shop/assignments/') {
        assignmentCalls += 1
        return [assignmentCalls > 1 ? second : first]
      }
      if (url === '/me/attention/') return { total: 1, jobs: 1, quotes: 0 }
      return []
    })

    const Harness = defineComponent({
      setup() {
        useLiveDesk(() => 'printer')
        const printer = usePrinterJobsStore()
        const liveDesk = useLiveDeskStore()
        onMounted(() => { void printer.load() })
        return () => h('div', printer.items.map(item => h(JobRow, {
          key: item.id,
          href: `/app/printer/jobs/${item.id}`,
          title: String(item.section_label || item.code || ''),
          code: String(item.code || ''),
          counterpart: 'Shop',
          subState: 'In progress',
          pillLabel: 'Next',
          dueLabel: 'Due',
          amount: 'KSh 1',
          attention: item.attention ?? null,
          highlight: liveDesk.isJobHighlighted(item.managed_job),
        })))
      },
    })
    const wrapper = await mountSuspended(Harness)
    mounted.push(wrapper)
    await flushPromises()
    const store = usePrinterJobsStore()
    const itemsRef = store.items
    const expand = wrapper.find('[data-testid="ticket-expand"]')
    expect(expand.attributes('aria-expanded')).toBe('false')
    await expand.trigger('click')
    expect(wrapper.find('[data-testid="ticket-expand"]').attributes('aria-expanded')).toBe('true')
    expect(wrapper.find('[data-testid="job-row-title"]').text()).toBe('Before')

    await vi.advanceTimersByTimeAsync(LIVE_DESK_INTERVAL_MS)
    await flushPromises()
    expect(store.items).toBe(itemsRef)
    expect(wrapper.find('[data-testid="job-row-title"]').text()).toBe('After')
    expect(wrapper.find('[data-testid="ticket-expand"]').attributes('aria-expanded')).toBe('true')
    expect(wrapper.find('[data-testid="job-ticket"]').classes()).toContain('live-desk-highlight')
    expect(wrapper.find('[data-testid="job-ticket"]').attributes('data-live-highlighted')).toBe('true')
  })
})
