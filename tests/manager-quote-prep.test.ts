/**
 * Batch 2 item 7 — manager quote prep, send, lock, revise.
 *
 *  - Mini calculator: production option → margin → Printy fee → total, using
 *    only the server's preview-pricing breakdown (numbers below are the local
 *    API's answer for QR-20261204-0002 at Kamau Quick Prints, 50% margin).
 *  - Send to client only after Calculate + Prepare; one POST per click
 *    (QA BUG-021, UI side: two parallel sends produced two e-mails).
 *  - A sent quote is locked; "Revise and resend" unlocks it on purpose.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'

const { store, apiMock } = vi.hoisted(() => ({
  store: { current: null as null | Record<string, unknown> },
  apiMock: vi.fn(async (_url: string, _options?: Record<string, unknown>): Promise<Record<string, unknown>> => ({ options: [] })),
}))
mockNuxtImport('useRoute', () => () => ({ params: { slug: '2' }, query: {}, path: '/app/manager/quotes/2', fullPath: '/app/manager/quotes/2', meta: {} }))

vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock }),
}))

const BREAKDOWN = {
  broker_payout: '171',
  production_cost: '570.00', printer_total: '570.00', markup_pct: '50.00', markup_amount: '285',
  broker_client_price: '855', platform_fee: '114', printy_fee: '114', client_total: '855',
  manager_total_to_client: '855', per_piece: '8.55', fee_waived: false,
}
const SHOP = { id: 1, shop_id: 1, name: 'Kamau Quick Prints', location: 'Nairobi CBD', eligible: true, production_cost: '570.00', cost_lines: [] }

const unsentRow = {
  id: 2, reference: 'QR-20261204-0002', product: 'business_card', status: 'sent', raw_status: 'submitted', status_label: 'Sent',
  latest_response: null, managed_job: null, artwork: null, client_name: 'Wanjiku QA',
}
const sentRow = {
  ...unsentRow, status: 'responded', raw_status: 'quoted', status_label: 'Replied', client_total: '855.00', production_cost: '570.00', gross_margin: '285.00', margin_percent: '50.00',
  latest_response: { id: 3, status: 'sent', raw_status: 'sent', status_label: 'Sent', total: 855, sent_at: '2026-12-04T19:45:00Z', revision_number: 1 },
}

vi.mock('~/stores/manager', async () => {
  const { reactive } = await import('vue')
  return {
    useManagerStore: () => {
      if (!store.current) {
        const state: Record<string, unknown> = reactive({
          quotes: [] as unknown[], activeQuote: null as unknown, prefill: null, pricingPreview: null as unknown,
          shopOptions: null as unknown, defaultMarkupRate: 0.5, markupPercent: 50, profile: { markup_min_pct: 7, markup_max_pct: 95 }, error: '',
          fetchQuotes: vi.fn(async () => {}),
          fetchProfile: vi.fn(async () => {}),
          fetchQuote: vi.fn(async () => {}),
          fetchPrefill: vi.fn(async () => {}),
          fetchShopOptions: vi.fn(async () => {
            state.shopOptions = { results: [SHOP], pricing_snapshot: { shop_id: 1 } }
            return state.shopOptions
          }),
          previewPricing: vi.fn(async (_id: number, body: { markup_pct: string }) => {
            const pct = Number(body.markup_pct)
            const margin = Math.round(570 * pct / 100)
            state.pricingPreview = { breakdown: { ...BREAKDOWN, markup_pct: `${pct}.00`, markup_amount: String(margin), client_total: String(570 + margin) }, eligible_shops: [SHOP] }
            return state.pricingPreview
          }),
          prepare: vi.fn(async () => ({ quote_request_id: 2, printy_fee: '114' })),
          sendToClient: vi.fn(async () => {
            await new Promise(resolve => setTimeout(resolve, 5))
            return { quote_request_id: 2, quote_id: 3, pricing: { final_client_price: '855' }, offline_client: false, claim_token: null, payment: null }
          }),
          declineQuote: vi.fn(async () => {}),
          saveDefaultMarkup: vi.fn(async () => ({ ok: true })),
        })
        store.current = state
      }
      return store.current
    },
  }
})

type Manager = Record<string, ReturnType<typeof vi.fn> | unknown>
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const defaults = new Map<string, (...args: any[]) => any>()
const PREFILL = {
  quote_request_id: 2, product_type: 'business_card', product_variant: '', quantity: 100,
  size: { label: '90x55mm' }, paper: { gsm: 250, type: 'matt', tier: '' }, print: { sides: 'DUPLEX', color_mode: 'COLOR' },
  finishing: [], turnaround: '', client_notes: '', uploaded_artwork_url: '', builder_payload: {},
}

async function mountWith(
  row: Record<string, unknown>,
  apiHandler?: (url: string, options?: Record<string, unknown>) => Promise<Record<string, unknown>>,
) {
  apiMock.mockReset()
  apiMock.mockImplementation(apiHandler ?? (async () => ({ options: [] })))
  const { useManagerStore } = await import('~/stores/manager')
  const manager = useManagerStore() as unknown as Manager
  manager.quotes = [row]
  manager.activeQuote = row
  manager.pricingPreview = null
  manager.shopOptions = null
  manager.prefill = PREFILL
  // The store mock is shared across tests: restore every default behaviour.
  for (const key of ['sendToClient', 'prepare', 'previewPricing', 'fetchQuote', 'fetchShopOptions']) {
    const fn = manager[key] as ReturnType<typeof vi.fn>
    const original = defaults.get(key) ?? fn.getMockImplementation()
    if (original && !defaults.has(key)) defaults.set(key, original)
    fn.mockReset()
    if (original) fn.mockImplementation(original)
  }
  const Page = (await import('~/pages/app/manager/quotes/[slug].vue')).default
  const wrapper = await mountSuspended(Page)
  await flushPromises()
  return { wrapper, manager }
}

beforeEach(() => {
  vi.useRealTimers()
})

describe('mini calculator (item 7)', () => {
  it('shows production, margin, client total, Printy fee and what the manager keeps', async () => {
    const { wrapper } = await mountWith(unsentRow)
    const math = wrapper.find('[data-testid="quote-math"]')
    expect(math.exists()).toBe(true)
    const slider = wrapper.get('[data-testid="margin-slider"]')
    expect(slider.attributes('min')).toBe('7')
    expect(slider.attributes('max')).toBe('95')
    expect((slider.element as HTMLInputElement).value).toBe('50')
    expect(math.text()).toContain("Printer's cost")
    expect(math.text()).toContain('570')
    expect(math.text()).toContain('+ KSh 285')
    expect(wrapper.find('[data-testid="quote-total"]').text()).toContain('855')
    expect(math.text()).toContain('Printy service fee (from your earnings)')
    expect(math.text()).toContain('− KSh 114')
    expect(wrapper.find('[data-testid="quote-keep"]').text()).toContain('171')
  })

  it('uses the exact saved percentage, including fractional values', async () => {
    const { wrapper } = await mountWith(unsentRow)
    const slider = wrapper.get('[data-testid="margin-slider"]')
    await slider.setValue('75.25')
    expect((wrapper.get('[data-testid="margin-input"]').element as HTMLInputElement).value).toBe('75.25')
  })

  it('uses the server client price and ready time for the selected printer timeline', async () => {
    const { wrapper, manager } = await mountWith(unsentRow, async (url: string) => {
      if (url.includes('/pricing/speed-options/')) {
        return {
          options: [{
            key: 'standard', label: 'Standard', ready_label: '4h',
            ready_by: '2026-12-15T12:00:00+03:00', price: '570.00', client_price: '855',
            turnaround_hours: 4, surcharge_percent: 0,
          }],
        }
      }
      return { options: [] }
    })
    expect(apiMock.mock.calls.some(([url]) => String(url).includes('/pricing/speed-options/'))).toBe(true)
    const speedCall = apiMock.mock.calls.find(([url]) => String(url).includes('/pricing/speed-options/'))
    expect(speedCall?.[1]).toMatchObject({ query: expect.objectContaining({ quote_request: 2, markup_pct: '50' }) })
    expect(wrapper.find('[data-testid="quote-total"]').text()).toContain('855')
    expect(wrapper.find('[data-testid="prepare-quote"]').attributes('disabled')).toBeUndefined()
    await wrapper.find('[data-testid="prepare-quote"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="send-quote"]').attributes('disabled')).toBeUndefined()
    await wrapper.find('[data-testid="send-quote"]').trigger('click')
    await new Promise(resolve => setTimeout(resolve, 20))
    await flushPromises()
    expect((manager.sendToClient as ReturnType<typeof vi.fn>).mock.calls[0]![1]).toMatchObject({
      broker_margin_value: '50',
      speed_tier: 'standard',
      expected_ready_by: '2026-12-15T12:00:00+03:00',
      expected_client_price: '855',
    })
  })

  it('re-prices by itself when the margin changes', async () => {
    const { wrapper, manager } = await mountWith(unsentRow)
    await wrapper.find('[data-testid="margin-input"]').setValue('60')
    await new Promise(resolve => setTimeout(resolve, 400))
    await flushPromises()
    expect((manager.previewPricing as ReturnType<typeof vi.fn>).mock.calls.at(-1)![1]).toMatchObject({ markup_pct: '60', shop_id: 1 })
    expect(wrapper.find('[data-testid="quote-total"]').text()).toContain('912')
  })
})

describe('send to client (item 7, BUG-021 UI side)', () => {
  it('Send stays disabled with a reason until the quote is prepared', async () => {
    const { wrapper } = await mountWith(unsentRow)
    expect(wrapper.find('[data-testid="send-quote"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="send-reason"]').text()).toBe('Prepare the quote first.')
    await wrapper.find('[data-testid="prepare-quote"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="send-quote"]').attributes('disabled')).toBeUndefined()
  })

  it('a double-click sends once, then the quote is locked', async () => {
    const { wrapper, manager } = await mountWith(unsentRow)
    await wrapper.find('[data-testid="prepare-quote"]').trigger('click')
    await flushPromises()
    ;(manager.fetchQuote as ReturnType<typeof vi.fn>).mockImplementation(async () => { manager.activeQuote = sentRow })
    const send = wrapper.find('[data-testid="send-quote"]')
    await Promise.all([send.trigger('click'), send.trigger('click')])
    await new Promise(resolve => setTimeout(resolve, 20))
    await flushPromises()
    expect(manager.sendToClient).toHaveBeenCalledTimes(1)
    expect((manager.sendToClient as ReturnType<typeof vi.fn>).mock.calls[0]![1]).toMatchObject({ broker_margin_value: '50', product_category: 'business_card' })
    expect(wrapper.find('[data-testid="sent-quote"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="send-quote"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Quote sent to the client.')
  })

  it('a repeat the server already saw is reported, not re-sent', async () => {
    const { wrapper, manager } = await mountWith(unsentRow)
    ;(manager.sendToClient as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ quote_request_id: 2, quote_id: 3, pricing: {}, offline_client: false, claim_token: null, payment: null, already_sent: true })
    await wrapper.find('[data-testid="prepare-quote"]').trigger('click')
    await flushPromises()
    await wrapper.find('[data-testid="send-quote"]').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('This quote was already sent. Nothing was sent twice.')
  })

  it('shows a failed send next to the send button, not far above it', async () => {
    const { wrapper, manager } = await mountWith(unsentRow)
    ;(manager.sendToClient as ReturnType<typeof vi.fn>).mockImplementationOnce(async () => {
      manager.error = 'Prepare and price the quote before sending it to the client.'
      return null
    })
    await wrapper.find('[data-testid="prepare-quote"]').trigger('click')
    await flushPromises()
    await wrapper.find('[data-testid="send-quote"]').trigger('click')
    await flushPromises()

    const feedback = wrapper.find('[data-testid="send-feedback"]')
    expect(feedback.exists()).toBe(true)
    expect(feedback.text()).toContain('Prepare and price the quote before sending it to the client.')
  })

  it('keeps the success message when the post-send refresh fails', async () => {
    const { wrapper, manager } = await mountWith(unsentRow)
    await wrapper.find('[data-testid="prepare-quote"]').trigger('click')
    await flushPromises()
    ;(manager.fetchQuote as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('network'))
    await wrapper.find('[data-testid="send-quote"]').trigger('click')
    await new Promise(resolve => setTimeout(resolve, 20))
    await flushPromises()

    expect(wrapper.text()).toContain('Quote sent to the client.')
    expect(wrapper.text()).not.toContain("We couldn't send the quote")
  })
})

describe('locked sent quote and revise (item 7)', () => {
  it('shows the sent quote as locked with its total', async () => {
    const { wrapper } = await mountWith(sentRow)
    const card = wrapper.find('[data-testid="sent-quote"]')
    expect(card.text()).toContain('Sent quote · locked')
    expect(wrapper.find('[data-testid="sent-total"]').text()).toContain('855')
    expect(wrapper.find('[data-testid="quote-math"]').exists()).toBe(false)
  })

  it('Revise unlocks the form; resending goes through prepare again', async () => {
    const { wrapper, manager } = await mountWith(sentRow)
    await wrapper.find('[data-testid="revise-quote"]').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('the client sees “price updated”')
    expect(wrapper.find('[data-testid="send-quote"]').text()).toContain('Resend to client')
    expect(wrapper.find('[data-testid="send-reason"]').text()).toBe('Prepare the quote first.')
    await wrapper.find('[data-testid="prepare-quote"]').trigger('click')
    await flushPromises()
    await wrapper.find('[data-testid="send-quote"]').trigger('click')
    await new Promise(resolve => setTimeout(resolve, 20))
    await flushPromises()
    expect(manager.sendToClient).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('Revised quote sent. The client must confirm the new price before accepting.')
  })

  it.each([
    ['accepted', { latest_response: { ...sentRow.latest_response, status: 'accepted', raw_status: 'accepted' } }, 'The client accepted this quote. The price is locked.'],
    ['paid', { managed_job: { id: 2 } }, 'The client has paid. The price is locked.'],
  ])('an %s quote cannot be revised', async (_label, patch, reason) => {
    const { wrapper } = await mountWith({ ...sentRow, ...patch })
    expect(wrapper.find('[data-testid="revise-quote"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="sent-quote"]').text()).toContain(reason)
  })
})
