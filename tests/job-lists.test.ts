/**
 * Batch 3 item 4 (law 7.5) + BUG-027 on the job lists: server sections in
 * law order, server order inside a section, only needs_attention rows bold,
 * muted (completed and paid) rows grey and last, never the quote boilerplate
 * as a title.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import JobRow from '~/components/job/JobRow.vue'
import { BOILERPLATE_TITLE, assignment, completedAssignment, managerJob } from './fixtures/production-flow'
import { usePrinterJobsStore } from '~/stores/printer-jobs'
import { useManagerStore } from '~/stores/manager'

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

const mounted: Array<{ unmount: () => void }> = []
afterEach(() => { while (mounted.length) mounted.pop()!.unmount() })

const ROW = { href: '/x', title: 'T', code: 'C', counterpart: 'P', subState: 'S', pillLabel: 'L', dueLabel: 'D', amount: 'A' }
const NEEDS_YOU = {
  needs_you: true,
  primary_code: 'upload_artwork',
  reasons: [{ code: 'upload_artwork', label: 'Upload your artwork', target: '/x' }],
}

describe('JobRow emphasis', () => {
  it('bold only when the row needs the viewer', async () => {
    const needs = await mountSuspended(JobRow, { props: { ...ROW, attention: NEEDS_YOU } })
    const quiet = await mountSuspended(JobRow, { props: { ...ROW } })
    const done = await mountSuspended(JobRow, { props: { ...ROW, completed: true } })
    mounted.push(needs, quiet, done)
    expect(needs.find('[data-testid="job-row-title"]').classes()).toContain('font-extrabold')
    expect(quiet.find('[data-testid="job-row-title"]').classes()).not.toContain('font-extrabold')
    expect(quiet.find('[data-testid="job-row-title"]').classes()).not.toContain('font-bold')
    expect(done.find('[data-testid="job-row-title"]').classes()).toContain('font-normal')
    expect(done.find('a').classes()).toContain('opacity-60')
    expect(needs.find('a').attributes('aria-label')).toContain('needs your action')
  })
})

describe('printer desk list', () => {
  beforeEach(() => {
    usePrinterJobsStore().$reset()
    const rows = [
      completedAssignment({ id: 1, code: 'QR-1' }),
      assignment({
        id: 2,
        code: 'QR-2',
        section: 'in_progress',
        needs_attention: false,
        attention: { needs_you: false, primary_code: null, reasons: [] },
        next_step: {
          owner_role: 'manager',
          is_mine: false,
          next_action: { key: 'advance_production', label: 'Waiting on the manager', target: null },
          due_at: null,
          waiting_since: '2026-12-10T09:00:00Z',
          overdue_level: 'none',
        },
      }, 'printing'),
      assignment({
        id: 3,
        code: 'QR-3',
        section: 'paid',
        section_label: 'Paid',
        needs_attention: true,
        attention: {
          needs_you: true,
          primary_code: 'advance_production',
          reasons: [{ code: 'advance_production', label: 'Advance production', target: '/app/printer/jobs/3' }],
        },
        next_step: {
          owner_role: 'printer',
          is_mine: true,
          next_action: { key: 'advance_production', label: 'Artwork checked', target: '/app/printer/jobs/3' },
          due_at: null,
          waiting_since: '2026-12-10T09:00:00Z',
          overdue_level: 'none',
        },
      }, 'artwork_check'),
    ]
    apiMock.mockReset()
    apiMock.mockImplementation(async (url: string) => (url === '/shop/assignments/' ? rows : []))
  })

  it('groups by server section in law order with completed last', async () => {
    const Page = (await import('~/pages/app/printer/index.vue')).default
    const wrapper = await mountSuspended(Page)
    mounted.push(wrapper)
    await flushPromises()
    const sections = wrapper.findAll('section[data-section]').map(section => section.attributes('data-section'))
    expect(sections).toEqual(['new', 'paid', 'in_progress', 'finished', 'completed'])
    const summaryLinks = wrapper.findAll('[data-testid="printer-summary-cards"] a').map(link => link.attributes('href'))
    expect(summaryLinks).toEqual([
      '/app/printer?view=queue',
      '/app/printer?view=needs',
      '/app/printer?view=payouts',
      '/app/printer?view=earned',
    ])
    const order = wrapper.findAll('a[aria-label]')
      .filter(link => /QR-\d/.test(link.attributes('aria-label') || ''))
      .map(link => link.attributes('aria-label'))
    expect(order[0]).toContain('QR-3')
    expect(order[0]).toContain('needs your action')
    expect(order[1]).toContain('QR-2')
    expect(order[1]).not.toContain('needs your action')
    expect(order[2]).toContain('completed')
    expect(wrapper.find('section[data-section="completed"]').text()).toContain('Completed and paid')
  })

  it('titles rows from the spec (title is null on assignments)', async () => {
    const Page = (await import('~/pages/app/printer/index.vue')).default
    const wrapper = await mountSuspended(Page)
    mounted.push(wrapper)
    await flushPromises()
    const titles = wrapper.findAll('[data-testid="job-row-title"]').map(title => title.text())
    expect(titles).toContain('100 business cards · 90x55mm, double-sided')
    expect(titles).not.toContain('Print job')
  })
})

describe('manager jobs list', () => {
  beforeEach(() => {
    useManagerStore().$reset()
    const rows = [
      managerJob({ id: 1, code: 'QR-1', status: 'completed', section: 'completed', section_label: 'Completed and paid', muted: true, needs_attention: false }),
      managerJob({ id: 2, code: 'QR-2', status: 'payment_confirmed', section: 'paid', needs_attention: true, title: BOILERPLATE_TITLE, attention: { needs_you: true, primary_code: 'dispatch_job', reasons: [{ code: 'dispatch_job', label: 'Assign a production printer', target: '/app/manager/jobs/2' }] }, next_step: { owner_role: 'manager', is_mine: true, next_action: { key: 'dispatch_job', label: 'Assign a production printer', target: '/app/manager/jobs/2' }, due_at: null, waiting_since: '2026-12-10T09:00:00Z', overdue_level: 'none' } }),
    ]
    apiMock.mockReset()
    apiMock.mockImplementation(async (url: string) => (url.startsWith('/dashboard/partner/jobs/') ? rows : []))
  })

  it('never shows the boilerplate, and the completed row sinks and greys out', async () => {
    const Page = (await import('~/pages/app/manager/jobs/index.vue')).default
    const wrapper = await mountSuspended(Page)
    mounted.push(wrapper)
    await flushPromises()
    expect(wrapper.text()).not.toContain('has done the pricing for you')
    const links = wrapper.findAll('a[aria-label]').filter(link => /QR-\d/.test(link.attributes('aria-label') || ''))
    const labels = links.map(link => link.attributes('aria-label'))
    expect(labels.some(label => label?.startsWith('Print job, QR-2'))).toBe(true)
    expect(labels.at(-1)).toContain('QR-1')
    expect(links.at(-1)!.attributes('data-completed')).toBe('true')
    expect(links.at(0)!.attributes('data-needs-action')).toBe('true')
  })
})
