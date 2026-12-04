/**
 * Batch 3 item 3 + QA BUG-016 / BUG-030 on the printer price list:
 *  - every edit asks the server preview for a fresh example (debounced, only
 *    inputs sent, so the server recalculates); stale replies are dropped;
 *  - "1e3", "abc", "-5" are refused inline and never sent;
 *  - going live bumps the version on the server; the next save sends it
 *    (no 409); a real 409 reloads the latest prices and says so.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { apiError } from './fixtures/production-flow'

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

const PAPER = { key: 'p350', label: '350gsm matte', gsm: 350, sheet_size: 'SRA3', paper_type: 'matte', price: '30', active: true, total_one_side: 55, single_side_price: 25, warnings: [] }

function example(printLine: number, production: number) {
  return { title: '100 business cards', status_text: 'Example', missing_fields: [], production_cost: production, line_items: [{ key: 'print', label: 'Printing', detail: '', total: printLine }] }
}

function setup(version: string, confirmed: boolean, single = '20') {
  return {
    paper_rows: [PAPER],
    finishing_rows: [{ key: 'lamination', label: 'Lamination', price: '10', active: true }],
    shop_details: { shop_name: 'Kamau Quick Prints', standard_turnaround_hours: '24' },
    master_settings: { single_print: single, double_print: null, surcharge: '5', surcharge_threshold_gsm: 250 },
    version,
    is_confirmed: confirmed,
    example_quote: example(375, 925),
    summary: { pricing_items_added: 3 },
  }
}

let serverVersion: string
let confirmed: boolean
let previewImpl: (body: Record<string, unknown>) => Promise<unknown>

const mounted: Array<{ unmount: () => void }> = []
afterEach(() => {
  while (mounted.length) mounted.pop()!.unmount()
  vi.useRealTimers()
})

function calls(url: string, method?: string) {
  return apiMock.mock.calls.filter(([called, options]) => called === url && (!method || (options as { method?: string } | undefined)?.method === method))
}

beforeEach(() => {
  serverVersion = '6'
  confirmed = true
  previewImpl = async (body) => {
    const single = Number((body.master_settings as Record<string, unknown>).single_print)
    return { example_quote: example(single * 25 - 125, single * 25 + 425) }
  }
  apiMock.mockReset()
  apiMock.mockImplementation(async (url: string, options?: { method?: string, body?: Record<string, unknown> }) => {
    if (url.startsWith('/shops/rate-card/setup/')) {
      if (options?.method === 'PATCH') {
        if (options.body?.expected_version !== serverVersion) throw apiError(409, { code: 'rate_card_version_conflict', detail: 'Rate card changed.' })
        serverVersion = String(Number(serverVersion) + 1)
        return setup(serverVersion, confirmed, String((options.body.master_settings as Record<string, unknown>).single_print))
      }
      return setup(serverVersion, confirmed)
    }
    if (url === '/shops/rate-card/onboarding-complete/') {
      serverVersion = String(Number(serverVersion) + 1)
      confirmed = true
      return { completed: true, version: serverVersion }
    }
    if (url === '/for-shops/rate-card/public-preview/') return previewImpl(options?.body ?? {})
    return []
  })
})

async function mountPage() {
  const Page = (await import('~/pages/app/printer/rates.vue')).default
  const wrapper = await mountSuspended(Page)
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

async function settle(ms = 400) {
  await new Promise(resolve => setTimeout(resolve, ms))
  await flushPromises()
}

function saveButton(wrapper: Awaited<ReturnType<typeof mountPage>>) {
  return wrapper.findAll('button').find(button => /Save/.test(button.text()))!
}

describe('rates — live example (item 3)', () => {
  it('recalculates the example from the server after an edit, without saving', async () => {
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="example-total"]').text()).toContain('925')
    await wrapper.find('[data-testid="rate-single"]').setValue('15')
    expect(wrapper.find('[data-testid="example-status"]').text()).toBe('Updating…')
    await settle()
    const preview = calls('/for-shops/rate-card/public-preview/')
    expect(preview).toHaveLength(1)
    expect(wrapper.find('[data-testid="example-total"]').text()).toContain('800')
    expect(wrapper.find('[data-testid="example-status"]').text()).toBe('Up to date')
    expect(calls('/shops/rate-card/setup/', 'PATCH')).toHaveLength(0)
  })

  it('sends inputs only, never the resolved per-row prices that lock old values', async () => {
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="rate-single"]').setValue('15')
    await settle()
    const body = (calls('/for-shops/rate-card/public-preview/')[0]![1] as { body: Record<string, unknown> }).body
    const row = (body.paper_rows as Record<string, unknown>[])[0]!
    expect(row).toMatchObject({ key: 'p350', gsm: 350, active: true })
    expect(row).not.toHaveProperty('total_one_side')
    expect(row).not.toHaveProperty('single_side_price')
    expect(body.master_settings).toMatchObject({ single_print: '15', double_print: '30' })
  })

  it('debounces typing into one preview and drops a slower stale reply', async () => {
    let release: (() => void) | null = null
    previewImpl = async (body) => {
      const single = Number((body.master_settings as Record<string, unknown>).single_print)
      if (single === 12) await new Promise<void>((resolve) => { release = resolve })
      return { example_quote: example(single, single * 100) }
    }
    const wrapper = await mountPage()
    const input = wrapper.find('[data-testid="rate-single"]')
    await input.setValue('1')
    await input.setValue('12')
    await settle()
    expect(calls('/for-shops/rate-card/public-preview/')).toHaveLength(1)
    await input.setValue('18')
    await settle()
    release!()
    await flushPromises()
    expect(wrapper.find('[data-testid="example-total"]').text()).toContain('1,800')
  })
})

describe('rates — strict prices (BUG-030)', () => {
  it.each([
    ['1e3', 'must be a number like 15 or 15.50.'],
    ['abc', 'must be a number like 15 or 15.50.'],
    ['-5', 'cannot be negative.'],
  ])('refuses "%s" inline and sends nothing', async (raw, message) => {
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="rate-single"]').setValue(raw)
    await settle()
    expect(wrapper.text()).toContain(`The one-side price ${message}`)
    expect(wrapper.find('[data-testid="example-status"]').text()).toBe('Fix the highlighted price to update')
    expect(calls('/for-shops/rate-card/public-preview/')).toHaveLength(0)
    await saveButton(wrapper).trigger('click')
    await flushPromises()
    expect(calls('/shops/rate-card/setup/', 'PATCH')).toHaveLength(0)
  })
})

describe('rates — saving twice (BUG-016)', () => {
  it('first save goes live, second save uses the bumped version (no 409)', async () => {
    confirmed = false
    const wrapper = await mountPage()
    await saveButton(wrapper).trigger('click')
    await flushPromises()
    expect(calls('/shops/rate-card/onboarding-complete/')).toHaveLength(1)
    await wrapper.find('[data-testid="rate-single"]').setValue('22')
    await settle()
    await saveButton(wrapper).trigger('click')
    await flushPromises()
    const patches = calls('/shops/rate-card/setup/', 'PATCH')
    expect(patches).toHaveLength(2)
    expect((patches[0]![1] as { body: Record<string, unknown> }).body.expected_version).toBe('6')
    expect((patches[1]![1] as { body: Record<string, unknown> }).body.expected_version).toBe('8')
    expect(wrapper.text()).toContain('Your prices are saved.')
    expect(wrapper.text()).not.toContain('changed somewhere else')
  })

  it('a real conflict reloads the latest prices and explains it', async () => {
    const wrapper = await mountPage()
    serverVersion = '9'
    await saveButton(wrapper).trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Your price list was changed somewhere else')
    await saveButton(wrapper).trigger('click')
    await flushPromises()
    expect((calls('/shops/rate-card/setup/', 'PATCH').at(-1)![1] as { body: Record<string, unknown> }).body.expected_version).toBe('9')
    expect(wrapper.text()).toContain('Your prices are saved.')
  })
})
