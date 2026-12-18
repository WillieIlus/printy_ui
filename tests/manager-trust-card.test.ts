import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ManagerCard from '~/components/manager/ManagerCard.vue'
import ManagerTrust from '~/components/manager/ManagerTrust.vue'
import AssignedManagerPanel from '~/components/buyer/AssignedManagerPanel.vue'

function manager(overrides: Record<string, unknown> = {}) {
  return {
    public_id: 'mgr-1',
    display_name: 'Amina Wanjiku',
    verified: true,
    availability: { status: 'available_now', label: 'Available now', active_jobs: 0 },
    ready_label: 'Mon 14 Dec, 12:00',
    price: { total: '1850.00', currency: 'KES' },
    preference: null,
    ...overrides,
  }
}

describe('ManagerCard trust signals', () => {
  it('renders on_time signal confidently without new-manager lines', () => {
    const wrapper = mount(ManagerCard, {
      props: {
        manager: manager({
          trust_signal: { type: 'on_time', text: '97% on time' },
          verification_detail: 'ID and shop checked by Printy',
          trust_extras: ['Same-day cards', '6 years in print'],
        }),
      },
    })
    const signal = wrapper.find('[data-testid="manager-trust-signal"]')
    expect(signal.exists()).toBe(true)
    expect(signal.text()).toBe('97% on time')
    expect(signal.attributes('data-trust-type')).toBe('on_time')
    expect(signal.classes()).toContain('font-semibold')
    expect(wrapper.find('[data-testid="manager-verification-detail"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="manager-trust-reassurance"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="manager-trust-extras"]').text()).toContain('Same-day cards')
    expect(wrapper.find('[data-testid="manager-trust-extras"]').text()).toContain('6 years in print')
  })

  it('renders jobs signal without new-manager reassurance', () => {
    const wrapper = mount(ManagerCard, {
      props: {
        manager: manager({
          trust_signal: { type: 'jobs', text: '4 jobs completed' },
          trust_extras: [],
        }),
      },
    })
    expect(wrapper.find('[data-testid="manager-trust-signal"]').text()).toBe('4 jobs completed')
    expect(wrapper.find('[data-testid="manager-trust-signal"]').classes()).toContain('font-semibold')
    expect(wrapper.find('[data-testid="manager-trust-reassurance"]').exists()).toBe(false)
  })

  it('renders new manager calmly with verification detail and reassurance', () => {
    const wrapper = mount(ManagerCard, {
      props: {
        manager: manager({
          trust_signal: { type: 'new', text: 'New on Printy' },
          verification_detail: 'ID and shop checked by Printy',
          trust_extras: ['Booklets', '2 years in print'],
        }),
      },
    })
    const signal = wrapper.find('[data-testid="manager-trust-signal"]')
    expect(signal.text()).toBe('New on Printy')
    expect(signal.attributes('data-trust-type')).toBe('new')
    expect(signal.classes()).toContain('text-ink-2')
    expect(signal.classes()).not.toContain('text-amber')
    expect(signal.classes()).not.toContain('text-red')
    expect(wrapper.find('[data-testid="manager-verification-detail"]').text()).toBe('ID and shop checked by Printy')
    expect(wrapper.find('[data-testid="manager-trust-reassurance"]').text()).toContain('Your payment is held until you approve the job.')
  })

  it('caps trust_extras at two items', () => {
    const wrapper = mount(ManagerTrust, {
      props: {
        manager: manager({
          trust_signal: { type: 'jobs', text: '8 jobs completed' },
          trust_extras: ['Specialty A', '5 years in print', 'Founding manager'],
        }),
      },
    })
    const extras = wrapper.find('[data-testid="manager-trust-extras"]').text()
    expect(extras).toContain('Specialty A')
    expect(extras).toContain('5 years in print')
    expect(extras).not.toContain('Founding manager')
  })

  it('does not render missing signal, detail, extras or reassurance fields', () => {
    const wrapper = mount(ManagerCard, {
      props: {
        manager: manager({ trust_signal: null, verification_detail: null, trust_extras: null }),
      },
    })
    expect(wrapper.find('[data-testid="manager-trust-signal"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="manager-verification-detail"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="manager-trust-extras"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="manager-trust-reassurance"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('0 jobs')
    expect(wrapper.text()).not.toContain('New on Printy')
  })

  it('hides reassurance when the flow is not escrow protected', () => {
    const wrapper = mount(ManagerCard, {
      props: {
        manager: manager({ trust_signal: { type: 'new', text: 'New on Printy' } }),
        escrowProtected: false,
      },
    })
    expect(wrapper.find('[data-testid="manager-trust-reassurance"]').exists()).toBe(false)
  })

  it('keeps the choose button available for all trust variants', () => {
    for (const trust of [
      { type: 'on_time', text: '98% on time' },
      { type: 'jobs', text: '3 jobs completed' },
      { type: 'new', text: 'New on Printy' },
    ]) {
      const wrapper = mount(ManagerCard, {
        props: { manager: manager({ trust_signal: trust }), chooseLabel: 'Choose this manager' },
      })
      expect(wrapper.find('[data-testid="manager-choose"]').text()).toBe('Choose this manager')
    }
  })

  it('assigned-manager panel shows the same trust signal and extras', () => {
    const wrapper = mount(AssignedManagerPanel, {
      props: {
        manager: {
          id: 5,
          name: 'Amina W.',
          verified: true,
          trust_signal: { type: 'jobs', text: '4 jobs completed' },
          verification_detail: null,
          trust_extras: ['Same-day cards', '6 years in print'],
        },
      },
    })
    const panel = wrapper.find('[data-testid="assigned-manager-panel"]')
    expect(panel.exists()).toBe(true)
    expect(panel.text()).toContain('Amina W.')
    expect(panel.text()).toContain('4 jobs completed')
    expect(panel.text()).toContain('Same-day cards')
    expect(panel.text()).toContain('6 years in print')
  })
})
