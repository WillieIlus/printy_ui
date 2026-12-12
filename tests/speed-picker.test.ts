/**
 * Batch 2 item 6 — speed picker (QA BUG-012: "Standard priced at 2,619.75,
 * above Fastest's 2,344.13").
 *
 * Diagnosis (results.txt BATCH 2 / ITEM 6): the server prices tiers
 * consistently. QA's "Standard" click hit the PAPER tier chip (also labelled
 * "Standard", also aria-pressed) while speed stayed on Fastest, so the panel
 * showed the new paper at Fastest: 998 Ã— 2.625 = 2,619.75. The fix makes the
 * two controls unambiguous, keeps speed_tier the only speed input, and says
 * which speed the headline price includes.
 *
 * Totals below are the local API's public-preview answers for business cards
 * (100, 90x55, duplex, colour, 250gsm matt, square): 893 / 1,562.75 / 2,344.13.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import config from './fixtures/calculator-config.json'
import { buyerRequest, inboxResponse, latestResponse } from './fixtures/quote-flow'
import CalculatorFields from '~/components/calculator/CalculatorFields.vue'
import PricePanel from '~/components/calculator/PricePanel.vue'
import SpeedOptions from '~/components/calculator/SpeedOptions.vue'
import { useCalculatorStore } from '~/stores/calculator'
import { useClientResponsesStore } from '~/stores/responses'
import type { CalculatorConfig } from '~/shared/calculator-config'

mockNuxtImport('useRoute', () => () => ({ params: { slug: '3' }, query: { type: 'request' }, path: '/app/buyer/orders/3', fullPath: '/app/buyer/orders/3?type=request', meta: {} }))

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

const MULTIPLIER: Record<string, number> = { standard: 1, faster: 1.75, fastest: 2.625 }
const BASE = 893

function preview(tier: string) {
  const options = Object.entries(MULTIPLIER).map(([key, multiplier]) => ({
    key,
    label: key === 'standard' ? 'Standard' : key === 'faster' ? 'Faster +75%' : 'Fastest +162.5%',
    multiplier: String(multiplier),
    total: (Math.round(BASE * multiplier * 100) / 100).toFixed(2),
  }))
  const total = Math.round(BASE * MULTIPLIER[tier]! * 100) / 100
  return { can_calculate: true, product_type: 'business_card', price_mode: 'exact', total: String(total), market_range: { min: total, max: total, median: total }, speed_options: options }
}

let request: Record<string, unknown>

beforeEach(() => {
  useClientResponsesStore().$reset()
  request = buyerRequest()
  apiMock.mockReset()
  apiMock.mockImplementation(async (url: string, options?: { body?: { speed_tier?: string } }) => {
    if (url === '/calculator/public-preview/') return preview(options?.body?.speed_tier || 'standard')
    if (url === '/client/requests/3/') return request
    if (url === '/client/responses/') return [inboxResponse()]
    return {}
  })
})

async function setupStore() {
  const store = useCalculatorStore()
  store.$reset()
  window.localStorage.clear()
  store.config = config as unknown as CalculatorConfig
  store.configStatus = 'ready'
  store.setProduct('business_card')
  await store.refreshPreview()
  return store
}

function lastPreviewBody() {
  const previews = apiMock.mock.calls.filter(([url]) => url === '/calculator/public-preview/')
  return (previews.at(-1)![1] as { body: Record<string, unknown> }).body
}

describe('speed picker (BUG-012)', () => {
  it('labels speed cards and paper chips so "Standard" is never ambiguous', async () => {
    await setupStore()
    const fields = await mountSuspended(CalculatorFields)
    const speed = await mountSuspended(SpeedOptions)
    await flushPromises()
    expect(fields.find('button[aria-label="Paper: Standard"]').exists()).toBe(true)
    const standardSpeed = speed.find('[data-speed="standard"]')
    expect(standardSpeed.attributes('aria-label')).toMatch(/^Speed: Standard/)
    expect(speed.find('[role="group"]').attributes('aria-labelledby')).toBe('calculator-speed-heading')
  })

  it('prices Standard â‰¤ Faster â‰¤ Fastest and switching back restores the base price', async () => {
    const store = await setupStore()
    const speed = await mountSuspended(SpeedOptions)
    const panel = await mountSuspended(PricePanel)
    await flushPromises()
    const price = (key: string) => Number(speed.find(`[data-speed="${key}"]`).text().match(/KSh\s*([\d,.]+)/)![1]!.replace(/,/g, ''))
    expect(price('standard')).toBeLessThanOrEqual(price('faster'))
    expect(price('faster')).toBeLessThanOrEqual(price('fastest'))

    await speed.find('[data-speed="fastest"]').trigger('click')
    await store.refreshPreview()
    await flushPromises()
    expect(lastPreviewBody()).toMatchObject({ speed_tier: 'fastest' })
    expect(panel.text()).toContain('2,344')
    expect(panel.find('[data-testid="price-speed"]').text()).toContain('162.5% more than Standard speed')

    await speed.find('[data-speed="standard"]').trigger('click')
    await store.refreshPreview()
    await flushPromises()
    expect(store.spec?.speed_tier).toBe('standard')
    expect(panel.text()).toContain('893')
    expect(panel.text()).not.toContain('2,344')
    expect(panel.find('[data-testid="price-speed"]').text()).toContain('Standard speed')
  })

  it('every tier sends urgency_type "standard"; speed travels only in speed_tier', async () => {
    const store = await setupStore()
    const speed = await mountSuspended(SpeedOptions)
    await flushPromises()
    for (const key of ['faster', 'fastest', 'standard']) {
      await speed.find(`[data-speed="${key}"]`).trigger('click')
      expect(store.spec).toMatchObject({ speed_tier: key, urgency_type: 'standard' })
    }
  })

  it('a paper change keeps the chosen speed and the panel says so (QA\'s 2,619.75 case)', async () => {
    const store = await setupStore()
    const fields = await mountSuspended(CalculatorFields)
    const speed = await mountSuspended(SpeedOptions)
    const panel = await mountSuspended(PricePanel)
    await speed.find('[data-speed="fastest"]').trigger('click')
    await fields.find('button[aria-label="Paper: Standard"]').trigger('click')
    await store.refreshPreview()
    await flushPromises()
    expect(store.spec?.speed_tier).toBe('fastest')
    expect(panel.find('[data-testid="price-speed"]').text()).toContain('162.5% more than Standard')
  })
})

describe('speed options on the buyer quote page (item 6)', () => {
  it('shows the manager\'s speed options with prices when the quote offers them', async () => {
    request = buyerRequest({
      latest_response: latestResponse({
        speed: { key: 'standard', label: 'Standard', ready_label: 'Ready Monday' },
        speed_options: [
          { key: 'standard', label: 'Standard', price: '1432', ready_label: 'Ready Monday' },
          { key: 'faster', label: 'Faster +75%', price: '2506', ready_label: 'Ready Saturday' },
          { key: 'fastest', label: 'Fastest +162.5%', price: '3759', ready_label: 'Ready tomorrow' },
        ],
      }),
    })
    const Page = (await import('~/pages/app/buyer/orders/[slug].vue')).default
    const wrapper = await mountSuspended(Page)
    await flushPromises()
    const text = wrapper.text()
    expect(text).toContain('Choose your speed')
    expect(text).toContain('75% more than Standard')
    expect(text).toContain('3,759')
  })
})

describe('P18 public product scope', () => {
  it('hides Large Format and Booklets from the public calculator only', async () => {
    await setupStore()
    const fields = await mountSuspended(CalculatorFields, { props: { publicOnly: true } })
    await flushPromises()
    const labels = fields.findAll('button').map(button => button.text())
    expect(labels).not.toContain('Booklets')
    expect(labels).not.toContain('Large Format')
    expect(labels).toContain('Business Cards')
    expect(labels).toContain('Flyers')
    expect(labels).toContain('Label Stickers / Tictac')
    expect(labels).toContain('Letterheads / Conqueror')
  })
})
