/**
 * P23: the shared JobTicket renders the server's seven-stage ticket, a real
 * determinate bar, ownership colours and an accessible expand/collapse.
 */
import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import JobTicket from '~/components/job/JobTicket.vue'
import type { JobTicketProjection } from '~/shared/types'

const NOW = Date.now()
const iso = (ms: number) => new Date(ms).toISOString()

function ticket(overrides: Partial<JobTicketProjection> = {}): JobTicketProjection {
  return {
    stage_count: 7,
    current_stage_key: 'finishing',
    stage_index: 5,
    stages: [
      { key: 'quote', label: 'Quote', state: 'done', entered_at: iso(NOW - 7_200_000), exited_at: iso(NOW - 7_170_000), duration_seconds: 30 },
      { key: 'artwork', label: 'Artwork', state: 'done', entered_at: iso(NOW - 7_170_000), exited_at: iso(NOW - 7_124_000), duration_seconds: 46 },
      { key: 'payment', label: 'Payment', state: 'done', entered_at: iso(NOW - 7_124_000), exited_at: iso(NOW - 7_069_000), duration_seconds: 55 },
      { key: 'production', label: 'Production', state: 'done', entered_at: iso(NOW - 7_069_000), exited_at: iso(NOW - 5_269_000), duration_seconds: 1800 },
      { key: 'finishing', label: 'Finishing', state: 'current', entered_at: iso(NOW - 5_269_000), exited_at: null, duration_seconds: null },
      { key: 'qc', label: 'Quality check', state: 'upcoming', entered_at: null, exited_at: null, duration_seconds: null },
      { key: 'delivery', label: 'Delivery', state: 'upcoming', entered_at: null, exited_at: null, duration_seconds: null },
    ],
    started_at: iso(NOW - 7_200_000),
    due_at: iso(NOW + 1_800_000),
    server_now: iso(NOW),
    progress: { mode: 'time', percent: 80, elapsed_seconds: 7200, remaining_seconds: 1800, overdue_seconds: 0, paused: false },
    owner: { role: 'buyer', label: 'You', is_mine: true },
    next_action: { label: 'Review the artwork', target: '/app/buyer/orders/1' },
    waiting_since: iso(NOW - 5_269_000),
    overdue_level: 'on_track',
    ...overrides,
  }
}

describe('P23 JobTicket', () => {
  it('shows seven stages, exactly one current stage and the determinate 80% bar', async () => {
    const wrapper = await mountSuspended(JobTicket, {
      props: { ticket: ticket(), title: '500 business cards', code: 'QR-20261204-0001', viewerRole: 'buyer' },
    })
    expect(wrapper.findAll('[data-testid="stage-duration"]')).toHaveLength(7)
    expect(wrapper.findAll('[data-state="current"]')).toHaveLength(1)
    expect(wrapper.find('[data-testid="stage-position"]').text()).toContain('Stage 5 of 7')
    const bar = wrapper.find('[data-testid="ticket-progress"]')
    expect(bar.attributes('role')).toBe('progressbar')
    expect(bar.attributes('aria-valuenow')).toBe('80')
    expect(bar.find('div').attributes('style')).toContain('width: 80%')
    expect(wrapper.text()).toContain('Started 2 hours ago')
    expect(wrapper.text()).toContain('Remaining 30 min')
    expect(wrapper.findAll('[data-testid="stage-duration"]').map(node => node.text())).toEqual([
      '30 secs', '46 secs', '55 secs', '30 min', '1 hr, 27 min', '', '',
    ])
  })

  it('uses red-orange urgency only when the server says the viewer owns the move', async () => {
    const mine = await mountSuspended(JobTicket, {
      props: { ticket: ticket(), title: 'Job', code: 'QR-1', viewerRole: 'buyer' },
    })
    expect(mine.text()).toContain('Waiting for you')
    expect(mine.find('[data-testid="status-badge"]').attributes('data-variant')).toBe('needs-you')
    expect(mine.find('[data-testid="status-badge"]').attributes('href')).toBe('/app/buyer/orders/1')
    expect(mine.find('[data-testid="ticket-progress"]').find('div').classes()).toContain('bg-red')

    const waiting = await mountSuspended(JobTicket, {
      props: {
        ticket: ticket({ owner: { role: 'manager', label: 'Manager', is_mine: false }, next_action: { label: 'No action needed', target: null } }),
        title: 'Job',
        code: 'QR-1',
        viewerRole: 'buyer',
      },
    })
    expect(waiting.text()).toContain('Waiting on your manager')
    expect(waiting.find('[data-testid="status-badge"]').exists()).toBe(false)
    expect(waiting.find('[data-testid="owner-pill"]').text()).toContain('Waiting on your manager')
    expect(waiting.find('[data-testid="ticket-progress"]').find('div').classes()).toContain('bg-delivered')
  })

  it('marks a completed job done, with no current stage and a full bar', async () => {
    const done = ticket({
      current_stage_key: 'delivery',
      stage_index: 7,
      stages: ticket().stages.map(stage => ({ ...stage, state: 'done', duration_seconds: stage.duration_seconds ?? 60 })),
      progress: { mode: 'time', percent: 100, elapsed_seconds: 9000, remaining_seconds: 0, overdue_seconds: 0, paused: false },
      owner: { role: 'none', label: 'No one', is_mine: false },
      next_action: { label: 'No action needed', target: null },
      overdue_level: 'done',
    })
    const wrapper = await mountSuspended(JobTicket, {
      props: { ticket: done, title: 'Job', code: 'QR-1', viewerRole: 'buyer', completed: true },
    })
    expect(wrapper.findAll('[data-state="current"]')).toHaveLength(0)
    expect(wrapper.find('[data-testid="ticket-progress"]').attributes('aria-valuenow')).toBe('100')
    expect(wrapper.find('[data-testid="owner-pill"]').text()).toContain('Completed')
    expect(wrapper.find('[data-testid="status-badge"]').exists()).toBe(false)
  })

  it('expands and collapses with an accessible 44px button', async () => {
    const wrapper = await mountSuspended(JobTicket, {
      props: { ticket: ticket(), title: 'Job', code: 'QR-1', viewerRole: 'buyer', href: '/app/buyer/orders/1' },
    })
    const button = wrapper.find('[data-testid="ticket-expand"]')
    expect(button.attributes('aria-expanded')).toBe('false')
    expect(button.attributes('aria-controls')).toBeTruthy()
    expect(button.text()).toContain('+')
    await button.trigger('click')
    expect(wrapper.find('[data-testid="ticket-expand"]').attributes('aria-expanded')).toBe('true')
    expect(wrapper.find('[data-testid="ticket-expand"]').text()).toContain('−')
    expect(wrapper.find('[data-testid="ticket-detail"]').exists()).toBe(true)
    await wrapper.find('[data-testid="ticket-expand"]').trigger('click')
    expect(wrapper.find('[data-testid="ticket-expand"]').attributes('aria-expanded')).toBe('false')
  })

  it('opens details when the whole card is clicked and emits read', async () => {
    const wrapper = await mountSuspended(JobTicket, {
      props: { ticket: ticket(), title: 'Job', code: 'QR-1', viewerRole: 'buyer', href: '/app/buyer/orders/1' },
    })
    expect(wrapper.find('[data-testid="ticket-expand"]').attributes('aria-expanded')).toBe('false')
    await wrapper.find('[data-testid="job-ticket"]').trigger('click')
    expect(wrapper.find('[data-testid="ticket-expand"]').attributes('aria-expanded')).toBe('true')
    expect(wrapper.emitted('read')).toHaveLength(1)
  })

  it('shows a New badge on an untouched unread card and clears it when touched', async () => {
    const wrapper = await mountSuspended(JobTicket, {
      props: { ticket: ticket(), title: 'Job', code: 'QR-1', viewerRole: 'buyer', href: '/app/buyer/orders/1', unread: true },
    })
    expect(wrapper.find('[data-testid="ticket-unread"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="ticket-unread"]').text()).toContain('New')
    expect(wrapper.find('[data-testid="job-ticket"]').attributes('data-unread')).toBe('true')
    await wrapper.find('[data-testid="job-ticket"]').trigger('click')
    expect(wrapper.find('[data-testid="ticket-unread"]').exists()).toBe(false)
    expect(wrapper.emitted('read')).toHaveLength(1)

    const alreadyRead = await mountSuspended(JobTicket, {
      props: { ticket: ticket(), title: 'Job', code: 'QR-1', viewerRole: 'buyer', unread: false },
    })
    expect(alreadyRead.find('[data-testid="ticket-unread"]').exists()).toBe(false)
  })

  it('shows the server attention dot and primary reason label under the title', async () => {
    const attention = {
      needs_you: true,
      primary_code: 'upload_artwork',
      reasons: [
        { code: 'approve_proof', label: 'Approve proof', target: null },
        { code: 'upload_artwork', label: 'Upload your artwork', target: '/app/buyer/orders/1' },
      ],
    }
    const wrapper = await mountSuspended(JobTicket, {
      props: { ticket: ticket(), title: 'Job', code: 'QR-1', viewerRole: 'buyer', attention },
    })
    const dot = wrapper.find('[data-testid="attention-dot"]')
    expect(dot.exists()).toBe(true)
    expect(dot.attributes('aria-label')).toBe('Needs your action: Upload your artwork')
    const label = wrapper.find('[data-testid="ticket-attention-label"]')
    expect(label.text()).toBe('Upload your artwork')
    expect(label.classes()).toContain('text-red')
  })

  it('uses the ticket attention when no explicit attention prop is passed', async () => {
    const wrapper = await mountSuspended(JobTicket, {
      props: {
        ticket: ticket({
          attention: {
            needs_you: true,
            primary_code: 'confirm_delivery',
            reasons: [{ code: 'confirm_delivery', label: 'Confirm delivery', target: null }],
          },
        }),
        title: 'Job',
        code: 'QR-1',
        viewerRole: 'buyer',
      },
    })
    expect(wrapper.find('[data-testid="attention-dot"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="ticket-attention-label"]').text()).toBe('Confirm delivery')
  })

  it('never dots terminal cards even if a stale attention payload says needs_you', async () => {
    const attention = { needs_you: true, primary_code: 'x', reasons: [{ code: 'x', label: 'Do this', target: null }] }
    for (const props of [
      { completed: true },
      { status: 'cancelled' },
      { status: 'disputed' },
      { ticket: ticket({ overdue_level: 'cancelled' }) },
    ]) {
      const wrapper = await mountSuspended(JobTicket, {
        props: { ticket: ticket(), title: 'Job', code: 'QR-1', viewerRole: 'buyer', attention, ...props },
      })
      expect(wrapper.find('[data-testid="attention-dot"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="ticket-attention-label"]').exists()).toBe(false)
    }
  })

  it('never dots a card just because it is overdue', async () => {
    const wrapper = await mountSuspended(JobTicket, {
      props: {
        ticket: ticket({ overdue_level: 'overdue' }),
        title: 'Job',
        code: 'QR-1',
        viewerRole: 'buyer',
        attention: { needs_you: false, primary_code: null, reasons: [] },
      },
    })
    expect(wrapper.find('[data-testid="attention-dot"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="ticket-attention-label"]').exists()).toBe(false)
  })

  it('omits durations when the server has no real timestamp', async () => {
    const wrapper = await mountSuspended(JobTicket, {
      props: {
        ticket: ticket({
          stages: ticket().stages.map(stage => ({ ...stage, duration_seconds: null, entered_at: null, exited_at: null })),
        }),
        title: 'Job',
        code: 'QR-1',
        viewerRole: 'buyer',
      },
    })
    expect(wrapper.findAll('[data-testid="stage-duration"]').map(node => node.text())).toEqual(['', '', '', '', '', '', ''])
  })
})
