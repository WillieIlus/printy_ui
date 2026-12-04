/**
 * Item 4 — manager quote page showed a just-submitted request as "sent" and
 * hid the prep controls (QA BUG-002).
 *
 * printy_api quotes/status_normalization.py:28 maps QuoteStatus.SUBMITTED to
 * the frontend status "sent" (sent BY the buyer TO the manager). The page now
 * decides "quote sent to client" from latest_response / managed_job only.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { hasQuoteBeenSent } from '~/shared/manager-quote'

const { store } = vi.hoisted(() => ({ store: { current: null as null | Record<string, unknown> } }))

mockNuxtImport('useRoute', () => () => ({ params: { slug: '1' }, query: {}, path: '/app/manager/quotes/1', fullPath: '/app/manager/quotes/1', meta: {} }))

vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: vi.fn(async () => ({ options: [] })) }),
}))

vi.mock('~/stores/manager', async () => {
  const { reactive } = await import('vue')
  return {
    useManagerStore: () => {
      if (!store.current) {
        store.current = reactive({
          quotes: [] as unknown[],
          activeQuote: null as unknown,
          prefill: null,
          pricingPreview: null,
          shopOptions: { results: [] },
          defaultMarkupRate: 0.5,
          error: '',
          fetchQuotes: vi.fn(async () => {}),
          fetchProfile: vi.fn(async () => {}),
          fetchQuote: vi.fn(async () => {}),
          fetchPrefill: vi.fn(async () => {}),
          fetchShopOptions: vi.fn(async () => {}),
          previewPricing: vi.fn(async () => {}),
          prepare: vi.fn(async () => {}),
          sendToClient: vi.fn(async () => {}),
          declineQuote: vi.fn(async () => {}),
          saveDefaultMarkup: vi.fn(async () => ({ ok: true })),
        })
      }
      return store.current
    },
  }
})

/** The row QA saw for QR-20261204-0001 right after the buyer submitted it. */
const submittedRow = {
  id: 1,
  reference: 'QR-20261204-0001',
  product: 'business_card',
  status: 'sent',
  raw_status: 'submitted',
  status_label: 'Sent',
  latest_response: null,
  managed_job: null,
  artwork: null,
}

async function mountWith(row: Record<string, unknown>) {
  const { useManagerStore } = await import('~/stores/manager')
  const manager = useManagerStore() as unknown as Record<string, unknown>
  manager.quotes = [row]
  manager.activeQuote = row
  const Page = (await import('~/pages/app/manager/quotes/[slug].vue')).default
  const wrapper = await mountSuspended(Page)
  await flushPromises()
  return wrapper
}

// Batch 2 item 7 replaced the one-line "sent" alert with the locked summary card.
const SENT_COPY = 'Sent quote · locked'
const PREP_COPY = 'Find printer options'

beforeEach(() => {
  store.current = null
})

describe('manager quote page — "sent" state', () => {
  it('shows the prep controls for a freshly submitted request (status "sent", no response)', async () => {
    const wrapper = await mountWith(submittedRow)
    expect(wrapper.text()).toContain(PREP_COPY)
    expect(wrapper.text()).not.toContain(SENT_COPY)
  })

  it('still shows prep while the response is only a pending draft', async () => {
    const wrapper = await mountWith({ ...submittedRow, latest_response: { id: 9, raw_status: 'pending', status: 'draft' } })
    expect(wrapper.text()).toContain(PREP_COPY)
    expect(wrapper.text()).not.toContain(SENT_COPY)
  })

  it('shows "sent" and hides prep once a response has been sent', async () => {
    const wrapper = await mountWith({
      ...submittedRow,
      raw_status: 'quoted',
      status: 'responded',
      latest_response: { id: 9, raw_status: 'sent', status: 'sent', sent_at: '2026-12-04T09:00:00Z' },
    })
    expect(wrapper.text()).toContain(SENT_COPY)
    expect(wrapper.text()).not.toContain(PREP_COPY)
  })

  it('treats a request with a managed job as sent', async () => {
    const wrapper = await mountWith({ ...submittedRow, managed_job: { id: 1, reference: 'MJ-20261204-0001' } })
    expect(wrapper.text()).toContain(SENT_COPY)
    expect(wrapper.text()).not.toContain(PREP_COPY)
  })
})

describe('hasQuoteBeenSent', () => {
  it('ignores the request status entirely', () => {
    expect(hasQuoteBeenSent({ latest_response: null })).toBe(false)
    expect(hasQuoteBeenSent({ ...submittedRow, status: 'accepted', raw_status: 'accepted' } as never)).toBe(false)
  })

  it('reads the response status (raw or normalized)', () => {
    expect(hasQuoteBeenSent({ latest_response: { raw_status: 'pending' } })).toBe(false)
    expect(hasQuoteBeenSent({ latest_response: { status: 'draft' } })).toBe(false)
    expect(hasQuoteBeenSent({ latest_response: { raw_status: 'sent' } })).toBe(true)
    expect(hasQuoteBeenSent({ latest_response: { status: 'modified' } })).toBe(true)
    expect(hasQuoteBeenSent({ latest_response: { raw_status: 'accepted' } })).toBe(true)
    expect(hasQuoteBeenSent({ latest_response: { sent_at: '2026-12-04T09:00:00Z' } })).toBe(true)
    expect(hasQuoteBeenSent({ latest_response: {} })).toBe(false)
    expect(hasQuoteBeenSent(null)).toBe(false)
  })
})
