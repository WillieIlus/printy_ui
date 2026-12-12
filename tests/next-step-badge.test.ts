import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { mount } from '@vue/test-utils'
import StatusBadge from '../app/components/StatusBadge.vue'
import NextStepLine from '../app/components/job/NextStepLine.vue'
import {
  formatWaitingDuration,
  managerOwnsNextStep,
  nextStepLine,
  readNextStep,
} from '../app/shared/next-step'

describe('server action targets have real UI pages', () => {
  it('has a buyer, manager and printer page for every target pattern', () => {
    const pages = [
      'app/pages/app/buyer/orders/[slug].vue',
      'app/pages/app/manager/jobs/[slug].vue',
      'app/pages/app/printer/jobs/[slug].vue',
    ]
    for (const page of pages) {
      expect(existsSync(resolve(process.cwd(), page)), page).toBe(true)
    }
    const buyerPage = readFileSync(resolve(process.cwd(), pages[0]!), 'utf8')
    expect(buyerPage).toContain("route.query.type")
    expect(buyerPage).toContain("'request'")
  })
})

const ownerStep = {
  current_stage: 'artwork_approval',
  stage_label: 'Artwork',
  owner_role: 'buyer',
  is_mine: true,
  next_action: {
    key: 'approve_artwork',
    label: 'Approve artwork',
    target: '/app/buyer/orders/42',
  },
  due_at: null,
  waiting_since: '2026-12-10T09:00:00Z',
  overdue_level: 'none',
}

const waitingStep = {
  ...ownerStep,
  owner_role: 'manager',
  is_mine: false,
  next_action: { key: 'review_quote', label: 'Waiting on the client', target: null },
}

describe('next-step presentation', () => {
  it('shows Needs you in red only to the owner', () => {
    const line = nextStepLine(ownerStep)
    expect(line?.variant).toBe('needs-you')
    expect(line?.badge).toBe('Needs you')
    expect(line?.text).toContain('Approve artwork')
    expect(line?.to).toBe('/app/buyer/orders/42')
  })

  it('shows waiting, not red, to everyone else', () => {
    const line = nextStepLine(
      waitingStep,
      false,
      Date.parse('2026-12-12T09:00:00Z'),
    )
    expect(line?.variant).toBe('waiting')
    expect(line?.badge).toBe('Waiting')
    expect(line?.text).toBe('on manager · 2 days')
    expect(line?.to).toBeUndefined()
  })

  it('shows waiting even when the server uses the none action key for a non-owner', () => {
    const line = nextStepLine({
      ...waitingStep,
      waiting_since: null,
      next_action: { key: 'none', label: 'Waiting on the buyer', target: null },
    })
    expect(line?.variant).toBe('waiting')
    expect(line?.badge).toBe('Waiting')
    expect(line?.text).toBe('on manager')
  })

  it('renders nothing when the server sends no next action', () => {
    expect(nextStepLine(null)).toBeNull()
    expect(nextStepLine({ ...ownerStep, next_action: { key: 'none', label: '', target: null } })).toBeNull()
  })

  it('uses the server next_step first and the workflow envelope as a fallback', () => {
    expect(readNextStep({ next_step: ownerStep })?.next_action?.label).toBe('Approve artwork')
    const fromWorkflow = readNextStep({
      workflow: {
        owner: { role: 'manager' },
        is_action_needed: false,
        next_action: { code: 'none', label: 'Waiting on the client', target: null },
        due_at: null,
        is_late: false,
      },
    })
    expect(fromWorkflow?.owner_role).toBe('manager')
    expect(fromWorkflow?.next_action?.label).toBe('Waiting on the client')
  })

  it('formats waiting duration from the server timestamp only', () => {
    const now = Date.parse('2026-12-12T09:00:00Z')
    expect(formatWaitingDuration('2026-12-12T08:55:00Z', now)).toBe('5 min')
    expect(formatWaitingDuration('2026-12-12T06:00:00Z', now)).toBe('3 hours')
    expect(formatWaitingDuration('2026-12-10T09:00:00Z', now)).toBe('2 days')
    expect(formatWaitingDuration(null, now)).toBe('')
  })

  it('uses the manager owner field as the one waiting-on-manager definition', () => {
    expect(managerOwnsNextStep({ ...ownerStep, owner_role: 'manager' })).toBe(true)
    expect(managerOwnsNextStep(ownerStep)).toBe(false)
    expect(managerOwnsNextStep(null)).toBe(false)
    const rows = [
      { next_step: { ...ownerStep, owner_role: 'manager', is_mine: true } },
      { next_step: ownerStep },
    ]
    expect(rows.filter(row => managerOwnsNextStep(row.next_step)).length).toBe(1)
  })
})

describe('StatusBadge', () => {
  const stubs = {
    NuxtLink: {
      props: ['to'],
      template: '<a :href="to"><slot /></a>',
    },
  }

  it('always renders a text label and never relies on colour alone', () => {
    for (const variant of ['needs-you', 'waiting', 'done', 'neutral'] as const) {
      const wrapper = mount(StatusBadge, {
        props: { variant, label: 'Label' },
        global: { stubs },
      })
      expect(wrapper.text()).toContain('Label')
      expect(wrapper.attributes('data-variant')).toBe(variant)
    }
  })

  it('gives the interactive needs-you badge a 44px tap area', () => {
    const wrapper = mount(StatusBadge, {
      props: { variant: 'needs-you', label: 'Needs you', to: '/app/buyer/orders/42' },
      global: { stubs },
    })
    expect(wrapper.element.tagName.toLowerCase()).toBe('a')
    expect(wrapper.classes()).toContain('min-h-[44px]')
  })

  it('keeps waiting grey unless the server marks it late', () => {
    const grey = mount(StatusBadge, {
      props: { variant: 'waiting', label: 'Waiting' },
      global: { stubs },
    })
    const amber = mount(StatusBadge, {
      props: { variant: 'waiting', label: 'Waiting', overdue: true },
      global: { stubs },
    })
    expect(grey.classes().join(' ')).toContain('text-ink-2')
    expect(amber.classes().join(' ')).toContain('bg-amber-soft')
  })

  it('NextStepLine renders nothing for a missing action', () => {
    const wrapper = mount(NextStepLine, {
      props: { nextStep: { ...ownerStep, next_action: { key: 'none', label: '', target: null } } },
      global: { stubs },
    })
    expect(wrapper.find('[data-testid="next-step-line"]').exists()).toBe(false)
  })
})
