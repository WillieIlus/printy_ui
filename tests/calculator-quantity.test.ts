/**
 * Item 5 — calculator quantity box (QA BUG-011) and config-failure retry.
 *
 * Real CalculatorFields + PricePanel + calculator store. HTTP is mocked at
 * useApi, and the config fixture is the local API's /calculator/config/.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import config from './fixtures/calculator-config.json'
import CalculatorFields from '~/components/calculator/CalculatorFields.vue'
import PricePanel from '~/components/calculator/PricePanel.vue'
import { PREVIEW_TIMEOUT_MS, useCalculatorStore } from '~/stores/calculator'
import { checkQuantityInput, MAX_CALCULATOR_QUANTITY } from '~/shared/quantity'
import type { CalculatorConfig } from '~/shared/calculator-config'

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

function previewFor(quantity: number) {
  return {
    can_calculate: true,
    product_type: 'business_card',
    price_mode: 'exact',
    total: String(quantity * 3),
    display_price_text: `KES ${quantity * 3}`,
    market_range: { median: quantity * 3 },
  }
}

function previewCalls() {
  return apiMock.mock.calls.filter(([url]) => url === '/calculator/public-preview/')
}

async function setupStore() {
  const store = useCalculatorStore()
  store.$reset()
  window.localStorage.clear()
  store.config = config as unknown as CalculatorConfig
  store.configStatus = 'ready'
  store.setProduct('business_card')
  return store
}

/** Type like a person: one character at a time, appended to what is shown. */
async function typeKeys(input: ReturnType<VueWrapper['find']>, keys: string) {
  const element = input.element as HTMLInputElement
  for (const key of keys) {
    element.value = `${element.value}${key}`
    await input.trigger('input')
    await flushPromises()
  }
}

beforeEach(() => {
  apiMock.mockReset()
  apiMock.mockImplementation(async (url: string, options?: { body?: { quantity?: number } }) => {
    if (url === '/calculator/public-preview/') return previewFor(Number(options?.body?.quantity))
    if (url === '/calculator/config/') return config
    throw new Error(`unexpected ${url}`)
  })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('quantity box', () => {
  it('can be cleared and retyped: backspace to empty, type 250 -> 250 (not 1250)', async () => {
    const store = await setupStore()
    const wrapper = await mountSuspended(CalculatorFields)
    const input = wrapper.find('input[aria-label="Custom quantity"]')
    await input.trigger('focus')

    ;(input.element as HTMLInputElement).value = ''
    await input.trigger('input')
    await flushPromises()
    expect((input.element as HTMLInputElement).value).toBe('') // no snap to 1
    expect(store.quantityError).toBe('')

    await typeKeys(input, '250')
    expect((input.element as HTMLInputElement).value).toBe('250')
    expect(store.spec?.quantity).toBe(250)
  })

  it('restores the last priced quantity when left empty on blur', async () => {
    const store = await setupStore()
    const wrapper = await mountSuspended(CalculatorFields)
    const input = wrapper.find('input[aria-label="Custom quantity"]')
    await input.trigger('focus')
    ;(input.element as HTMLInputElement).value = ''
    await input.trigger('input')
    await input.trigger('blur')
    await flushPromises()
    expect((input.element as HTMLInputElement).value).toBe(String(store.spec?.quantity))
    expect(store.quantityError).toBe('')
  })

  it.each([
    ['199999999999', /up to 1,000,000 pieces/],
    ['0', /at least 1 piece/],
    ['-5', /at least 1 piece/],
    ['2.5', /whole number/],
  ])('rejects %s with a clear message and does not price it', async (typed, message) => {
    const store = await setupStore()
    const before = store.spec?.quantity
    const fields = await mountSuspended(CalculatorFields)
    const panel = await mountSuspended(PricePanel)
    const input = fields.find('input[aria-label="Custom quantity"]')
    await input.trigger('focus')
    await input.setValue(typed)
    await input.trigger('blur')
    await flushPromises()

    expect(store.spec?.quantity).toBe(before) // the bad value never reaches the spec
    expect(fields.text()).toMatch(message)
    expect(panel.text()).toMatch(message)
    expect(panel.text()).not.toContain('Checking live prices')
    await store.refreshPreview().catch(() => {})
    expect(previewCalls()).toHaveLength(0)
  })

  it('never prices a huge quantity restored from localStorage', async () => {
    const store = await setupStore()
    store.spec = { ...store.spec!, quantity: 199_999_999_999 }
    const panel = await mountSuspended(PricePanel)
    await store.refreshPreview()
    await flushPromises()
    expect(previewCalls()).toHaveLength(0)
    expect(panel.text()).toMatch(/up to 1,000,000 pieces/)
  })
})

describe('live price panel', () => {
  it('reports a preview that never answers instead of "Checking live prices…" forever', async () => {
    vi.useFakeTimers()
    const store = await setupStore()
    apiMock.mockImplementation(() => new Promise(() => {})) // hangs
    const panel = await mountSuspended(PricePanel)
    const pending = store.refreshPreview().catch(() => null)
    await vi.advanceTimersByTimeAsync(0)
    expect(panel.text()).toContain('Checking live prices')
    await vi.advanceTimersByTimeAsync(PREVIEW_TIMEOUT_MS + 10)
    await pending
    expect(store.previewStatus).toBe('error')
    expect(panel.text()).toContain('taking too long')
  })

  it('keeps the newest price when an older response lands late', async () => {
    const store = await setupStore()
    let releaseSlow: (value: unknown) => void = () => {}
    apiMock.mockImplementationOnce(() => new Promise((resolve) => { releaseSlow = resolve }))
    const slow = store.refreshPreview({ ...store.spec!, quantity: 100 })
    const fast = store.refreshPreview({ ...store.spec!, quantity: 250 })
    await fast
    releaseSlow(previewFor(100))
    await slow
    expect(store.previewSpec?.quantity).toBe(250)
    expect(store.previewStatus).toBe('ready')
  })
})

describe('config failure', () => {
  it('shows an error with a retry button that reloads the calculator', async () => {
    const store = useCalculatorStore()
    store.$reset()
    window.localStorage.clear()
    apiMock.mockImplementationOnce(async () => { throw new Error('502 Bad Gateway') })
    await store.loadConfig().catch(() => {})
    expect(store.configStatus).toBe('error')

    const wrapper = await mountSuspended(CalculatorFields)
    expect(wrapper.text()).toContain('We could not load the calculator right now.')
    expect(wrapper.text()).not.toContain('loading its product list')
    const retry = wrapper.findAll('button').find(button => button.text() === 'Try again')
    expect(retry, 'retry button').toBeTruthy()

    await retry!.trigger('click')
    await flushPromises()
    expect(store.configStatus).toBe('ready')
    expect(wrapper.text()).toContain('Quantity')
    expect(previewCalls().length).toBeGreaterThan(0) // priced after recovery
  })
})

describe('checkQuantityInput', () => {
  it('validates bounds and whole numbers', () => {
    expect(checkQuantityInput('250')).toEqual({ ok: true, value: 250 })
    expect(checkQuantityInput(' 1,000 ')).toEqual({ ok: true, value: 1000 })
    expect(checkQuantityInput(String(MAX_CALCULATOR_QUANTITY))).toMatchObject({ ok: true })
    expect(checkQuantityInput(String(MAX_CALCULATOR_QUANTITY + 1))).toMatchObject({ ok: false, reason: 'too_large' })
    expect(checkQuantityInput('9'.repeat(400))).toMatchObject({ ok: false, reason: 'too_large' })
    expect(checkQuantityInput('')).toMatchObject({ ok: false, reason: 'empty' })
    expect(checkQuantityInput('abc')).toMatchObject({ ok: false, reason: 'not_whole' })
  })
})
