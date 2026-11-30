import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import JobDetailTimeline from '~/components/design/job/JobDetailTimeline.vue'
import JobCardPage from '~/components/workbench/JobCardPage.vue'
import JobWorkspaceResources from '~/components/workbench/JobWorkspaceResources.vue'
import type { JobCardEnvelope } from '~/shared/job-card'

const { apiMock } = vi.hoisted(() => ({ apiMock: vi.fn() }))
vi.mock('~/composables/useApi', () => ({ useApi: () => ({ api: apiMock, getMediaUrl: (value: string) => value }) }))
const stages = [
  { key: 'printing', label: 'Printing', state: 'done', started_at: '2026-11-28T08:00:00Z', completed_at: '2026-11-28T10:00:00Z' },
  { key: 'finishing', label: 'Finishing', state: 'current', started_at: '2026-11-28T10:00:00Z' },
  { key: 'qc', label: 'Quality check', state: 'upcoming' },
]
function card(key = 'finishing'): JobCardEnvelope {
  return {
    id: 'card-12', viewer: { role: 'printer' }, jobs: [{
      id: 12, code: 'MJ-12', title: 'Business cards', stage: { key, label: key === 'qc' ? 'Quality check' : 'Finishing' },
      owner: { role: 'printer', label: 'With you' }, next_action: { code: key === 'qc' ? 'pass_qc' : 'advance_production', label: key === 'qc' ? 'Pass QC' : 'Complete finishing', actor: 'printer' },
      thread: [], secondary_actions: [], workflow: {
        stages: stages.map((s, index) => ({ key: s.key, label: s.label, index: index + 1, state: s.key === key ? 'current' : key === 'qc' || index === 0 ? 'done' : 'upcoming', is_current: s.key === key, is_done: index === 0 || (key === 'qc' && index === 1), is_action_needed: s.key === key })),
        current: { key, index: key === 'qc' ? 3 : 2, label: key, substate: '', state: 'current' }, completed: false, cancelled: false, disputed: false,
        owner: { role: 'printer', label: 'With you' }, next_action: { code: 'advance_production', label: 'Complete finishing', actor: 'printer' }, is_action_needed: true, due_at: null, is_late: false,
      },
    }],
  }
}
beforeEach(() => { apiMock.mockReset() })
describe('Actual job detail workspace', () => {
  it('renders one active slot, keeps server order, blue role accent, and only recorded timestamps', async () => {
    const wrapper = await mountSuspended(JobDetailTimeline, { props: { stages, viewerRole: 'printer', currentKey: 'finishing' }, slots: { default: '<button data-action>Work here</button>' } })
    expect(wrapper.findAll('[aria-current="step"]')).toHaveLength(1)
    expect(wrapper.findAll('[data-action]')).toHaveLength(1)
    expect(wrapper.findAll('li').map(li => li.attributes('data-state'))).toEqual(['done', 'active', 'upcoming'])
    expect(wrapper.get('ol').attributes('style')).toContain('#2563EB')
    expect(wrapper.findAll('li')[2]!.get('.detail-time').text()).toBe('')
    expect(wrapper.text()).not.toContain('Planned')
    await wrapper.setProps({ completed: true, stages: stages.map(s => ({ ...s, state: 'done' })) })
    expect(wrapper.findAll('[aria-current="step"]')).toHaveLength(0)
    expect(wrapper.findAll('[data-action]')).toHaveLength(0)
  })
  it('performs the real server action and updates the same detail page without a workflow link', async () => {
    apiMock.mockImplementation(async (path: string) => {
      if (path === '/managed-jobs/12/card/') return card()
      if (path === '/managed-jobs/12/actions/next/') return { applied: true, code: 'advance_production', card: card('qc') }
      if (path === '/managed-jobs/12/files/' || path === '/shop/assignments/') return []
      throw Error(path)
    })
    const wrapper = await mountSuspended(JobCardPage, { props: { jobId: 12, viewerRole: 'printer', backTo: '/app/printer' } })
    await flushPromises()
    expect(wrapper.get('li[aria-current="step"] h3').text()).toBe('Finishing')
    await wrapper.get('[data-job-card-primary-action="true"]').trigger('click')
    await flushPromises()
    expect(apiMock).toHaveBeenCalledWith('/managed-jobs/12/actions/next/', { method: 'POST', body: { code: 'advance_production' } })
    expect(wrapper.get('li[aria-current="step"] h3').text()).toBe('Quality check')
    expect(wrapper.findAll('[data-job-card-primary-action="true"]')).toHaveLength(1)
    expect(wrapper.find('[data-test="job-card-primary-link"]').exists()).toBe(false)
    expect(wrapper.get('[data-job-card-primary-action="true"]').attributes('disabled')).toBeDefined()
    for (const checkbox of wrapper.findAll('fieldset input[type="checkbox"]')) await checkbox.setValue(true)
    expect(wrapper.get('[data-job-card-primary-action="true"]').attributes('disabled')).toBeUndefined()
  })
  it('does not advance when the server rejects an action', async () => {
    apiMock.mockImplementation(async (path: string) => {
      if (path === '/managed-jobs/12/card/') return card()
      if (path === '/managed-jobs/12/actions/next/') throw Error('Stage could not be completed')
      return []
    })
    const wrapper = await mountSuspended(JobCardPage, { props: { jobId: 12, viewerRole: 'printer', backTo: '/app/printer' } })
    await flushPromises(); await wrapper.get('[data-job-card-primary-action="true"]').trigger('click'); await flushPromises()
    expect(wrapper.get('li[aria-current="step"] h3').text()).toBe('Finishing')
    expect(wrapper.get('[data-test="job-card-action-error"]').exists()).toBe(true)
  })
  it('keeps buyer resources free of internal endpoint requests', async () => {
    apiMock.mockResolvedValue([])
    const wrapper = await mountSuspended(JobWorkspaceResources, { props: { jobId: 12, viewerRole: 'buyer', actionCode: 'none' } })
    await flushPromises()
    expect(apiMock.mock.calls.map(call => call[0])).toEqual(['/managed-jobs/12/files/'])
    expect(wrapper.text()).not.toContain('Printer payout')
    expect(wrapper.find('input[type="file"]').exists()).toBe(false)
  })
})
