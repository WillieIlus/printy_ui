import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import AttentionDot from '~/components/AttentionDot.vue'
import { assignment } from './fixtures/production-flow'
import { useAttentionStore } from '~/stores/attention'
import { useManagerStore } from '~/stores/manager'
import { usePrinterJobsStore } from '~/stores/printer-jobs'

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

const mounted: Array<{ unmount: () => void }> = []
afterEach(() => { while (mounted.length) mounted.pop()!.unmount() })

describe('AttentionDot', () => {
  it('renders a red dot with an accessible label for a single card', async () => {
    const wrapper = await mountSuspended(AttentionDot, { props: { label: 'Upload your artwork' } })
    mounted.push(wrapper)
    const dot = wrapper.find('[data-testid="attention-dot"]')
    expect(dot.exists()).toBe(true)
    expect(dot.text()).toBe('')
    expect(dot.classes()).toContain('bg-red')
    expect(dot.attributes('aria-label')).toBe('Needs your action: Upload your artwork')
  })

  it('renders a numbered pill for counts and caps at 9+', async () => {
    const three = await mountSuspended(AttentionDot, { props: { count: 3, label: 'Quotes' } })
    const capped = await mountSuspended(AttentionDot, { props: { count: 12, label: 'Jobs' } })
    mounted.push(three, capped)
    expect(three.find('[data-testid="attention-dot"]').text()).toBe('3')
    expect(three.find('[data-testid="attention-dot"]').attributes('aria-label')).toBe('Needs your action: Quotes')
    expect(three.find('[data-testid="attention-dot"]').classes()).toContain('rounded-full')
    expect(capped.find('[data-testid="attention-dot"]').text()).toBe('9+')
  })

  it('hides when count is zero or needs_you is false', async () => {
    const zero = await mountSuspended(AttentionDot, { props: { count: 0, label: 'Quotes' } })
    const needsFalse = await mountSuspended(AttentionDot, { props: { needsYou: false, label: 'Quotes' } })
    mounted.push(zero, needsFalse)
    expect(zero.find('[data-testid="attention-dot"]').exists()).toBe(false)
    expect(needsFalse.find('[data-testid="attention-dot"]').exists()).toBe(false)
  })
})

describe('printer desk stat cards', () => {
  beforeEach(() => {
    useAttentionStore().$reset()
    usePrinterJobsStore().$reset()
  })

  async function mountPrinter(total: number) {
    apiMock.mockReset()
    apiMock.mockImplementation(async (url: string) => {
      if (url === '/me/attention/') return { total, jobs: total, quotes: 0 }
      if (url === '/shop/assignments/') {
        return [assignment({
          id: 1,
          code: 'QR-1',
          attention: {
            needs_you: total > 0,
            primary_code: total > 0 ? 'advance_production' : null,
            reasons: total > 0 ? [{ code: 'advance_production', label: 'Advance production', target: '/app/printer/jobs/1' }] : [],
          },
        }, 'artwork_check')]
      }
      return []
    })
    const Page = (await import('~/pages/app/printer/index.vue')).default
    const wrapper = await mountSuspended(Page)
    mounted.push(wrapper)
    await flushPromises()
    return wrapper
  }

  it('uses the attention total for both the Needs you value and its badge', async () => {
    const wrapper = await mountPrinter(4)
    const card = wrapper.find('[data-testid="printer-summary-cards"] a[href="/app/printer?view=needs"]')
    expect(card.exists()).toBe(true)
    expect(card.findAll('p').map(p => p.text())).toContain('4')
    const badge = card.find('[data-testid="attention-dot"]')
    expect(badge.exists()).toBe(true)
    expect(badge.text()).toBe('4')
    expect(badge.attributes('aria-label')).toBe('Needs your action: Needs you')

    const queue = wrapper.find('[data-testid="printer-summary-cards"] a[href="/app/printer?view=queue"]')
    expect(queue.find('[data-testid="attention-dot"]').exists()).toBe(false)
  })

  it('shows zero and no badge when the attention total is zero', async () => {
    const wrapper = await mountPrinter(0)
    const card = wrapper.find('[data-testid="printer-summary-cards"] a[href="/app/printer?view=needs"]')
    expect(card.findAll('p').map(p => p.text())).toContain('0')
    expect(card.find('[data-testid="attention-dot"]').exists()).toBe(false)
  })
})

describe('manager calculator quote rows', () => {
  beforeEach(() => {
    useManagerStore().$reset()
  })

  it('renders the dot and primary action label only when the server needs the manager', async () => {
    apiMock.mockReset()
    apiMock.mockImplementation(async (url: string) => {
      if (url === '/dashboard/partner/quotes/') return { results: [] }
      if (url === '/manager-quotes/') {
        return {
          results: [
            {
              id: 9,
              status: 'draft',
              client_price: '1500.00',
              client_name: 'Wanjiku',
              spec_snapshot: { product_type: 'business_card', quantity: 100 },
              attention: {
                needs_you: true,
                primary_code: 'send_quote',
                reasons: [{ code: 'send_quote', label: 'Send the quote', target: null }],
              },
            },
            {
              id: 10,
              status: 'sent',
              client_price: '2000.00',
              client_name: 'Otieno',
              spec_snapshot: { product_type: 'flyer', quantity: 50 },
              attention: { needs_you: false, primary_code: null, reasons: [] },
            },
            {
              id: 11,
              status: 'paid',
              client_price: '2500.00',
              client_name: 'Achieng',
              spec_snapshot: { product_type: 'poster', quantity: 20 },
              attention: {
                needs_you: true,
                primary_code: 'send_quote',
                reasons: [{ code: 'send_quote', label: 'Send the quote', target: null }],
              },
            },
          ],
        }
      }
      return { results: [] }
    })
    const Page = (await import('~/pages/app/manager/quotes/index.vue')).default
    const wrapper = await mountSuspended(Page)
    mounted.push(wrapper)
    await flushPromises()
    const rows = wrapper.findAll('[data-testid="calc-quote-row"]')
    expect(rows).toHaveLength(3)
    expect(rows[0]!.find('[data-testid="attention-dot"]').exists()).toBe(true)
    expect(rows[0]!.find('[data-testid="calc-attention-label"]').text()).toBe('Send the quote')
    expect(rows[0]!.find('[data-testid="calc-attention-label"]').classes()).toContain('text-red')
    expect(rows[1]!.find('[data-testid="attention-dot"]').exists()).toBe(false)
    expect(rows[1]!.find('[data-testid="calc-attention-label"]').exists()).toBe(false)
    expect(rows[2]!.find('[data-testid="attention-dot"]').exists()).toBe(false)
  })
})
