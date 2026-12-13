/**
 * Batch 2 item 1 — QA BUG-003: a received quote had no Accept button, and a
 * price changed after sending had no "price updated" acknowledgement.
 *
 * Mounts the real buyer page /app/buyer/orders/3?type=request. HTTP is mocked
 * at useApi with the payload shapes the local printy_api returned.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { BLOCK_AWAITING, BLOCK_UPLOAD, artwork, buyerRequest, inboxResponse, latestResponse } from './fixtures/quote-flow'
import { useClientResponsesStore } from '~/stores/responses'
import { useMpesaStore } from '~/stores/mpesa'

mockNuxtImport('useRoute', () => () => ({ params: { slug: '3' }, query: { type: 'request' }, path: '/app/buyer/orders/3', fullPath: '/app/buyer/orders/3?type=request', meta: {} }))

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

let request: Record<string, unknown>
let inbox: Record<string, unknown>[]

function calls(url: string) {
  return apiMock.mock.calls.filter(([called]) => called === url)
}

beforeEach(() => {
  useClientResponsesStore().$reset()
  useMpesaStore().reset()
  request = buyerRequest()
  inbox = [inboxResponse()]
  apiMock.mockReset()
  apiMock.mockImplementation(async (url: string) => {
    if (url === '/client/requests/3/') return request
    if (url === '/client/responses/') return inbox
    if (url === '/client/responses/2/accept/') {
      await new Promise(resolve => setTimeout(resolve, 5))
      return { id: 2, request_id: 3, status: 'accepted', payment_id: 2, payment_status: 'pending', message: 'Quote accepted successfully.' }
    }
    if (url === '/client/responses/2/acknowledge/') return { status: 'acknowledged' }
    return {}
  })
})

async function mountPage() {
  const Page = (await import('~/pages/app/buyer/orders/[slug].vue')).default
  const wrapper = await mountSuspended(Page)
  await flushPromises()
  return wrapper
}

describe('buyer quote — Accept (BUG-003)', () => {
  it('shows an Accept button with the price on a received quote', async () => {
    const wrapper = await mountPage()
    const accept = wrapper.find('[data-testid="accept-quote"]')
    expect(accept.exists()).toBe(true)
    expect(accept.text()).toContain('1,432')
    expect(accept.attributes('disabled')).toBeUndefined()
  })

  it('names the manager who sent the quote (BUG-022, UI side)', async () => {
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="quote-sender"]').text()).toContain('Otieno Manager QA sent you this quote')
  })

  it('accepts once, even when the confirm button is double-clicked', async () => {
    const wrapper = await mountPage()
    await wrapper.find('[data-testid="accept-quote"]').trigger('click')
    const confirm = wrapper.find('[data-testid="confirm-accept"]')
    expect(confirm.exists()).toBe(true)
    await Promise.all([confirm.trigger('click'), confirm.trigger('click')])
    await new Promise(resolve => setTimeout(resolve, 20))
    await flushPromises()
    expect(calls('/client/responses/2/accept/')).toHaveLength(1)
    expect(calls('/client/responses/2/accept/')[0]![1]).toMatchObject({ method: 'POST' })
  })

  it('moves to the pay step after accepting (page re-reads the server state)', async () => {
    const wrapper = await mountPage()
    request = buyerRequest({ status: 'accepted', raw_status: 'closed', latest_response: latestResponse({ status: 'accepted', raw_status: 'accepted' }) })
    inbox = [inboxResponse({ status: 'accepted', payment: { id: 2, status: 'pending', payer_phone: null } })]
    await wrapper.find('[data-testid="accept-quote"]').trigger('click')
    await wrapper.find('[data-testid="confirm-accept"]').trigger('click')
    await new Promise(resolve => setTimeout(resolve, 20))
    await flushPromises()
    expect(wrapper.find('[data-testid="accept-step"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="pay-panel"]').exists()).toBe(true)
  })

  it('keeps Accept disabled, with the reason, when no artwork was added', async () => {
    request = buyerRequest({ artwork: artwork('missing', BLOCK_UPLOAD) })
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="accept-quote"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="accept-reason"]').text()).toBe('Add your artwork first. Files cannot be changed after you accept.')
  })

  it('refuses an expired quote with a reason', async () => {
    request = buyerRequest({ latest_response: latestResponse({ is_expired: true }) })
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="accept-quote"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="accept-reason"]').text()).toContain('expired')
  })
})

describe('buyer quote — price updated after sending (BUG-003)', () => {
  beforeEach(() => {
    request = buyerRequest({ artwork: artwork('uploaded', BLOCK_AWAITING), latest_response: latestResponse({ total: 1432, revision_number: 2 }) })
    inbox = [inboxResponse({ price_updated: true, price_updated_old_total: 1343, price_updated_new_total: 1432 })]
  })

  it('shows old → new price and blocks Accept until acknowledged', async () => {
    const wrapper = await mountPage()
    const card = wrapper.find('[data-testid="price-updated"]')
    expect(card.exists()).toBe(true)
    expect(card.text()).toContain('1,343')
    expect(card.text()).toContain('1,432')
    expect(wrapper.find('[data-testid="accept-quote"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="accept-reason"]').text()).toContain('Confirm you have seen the new price first')
    expect(wrapper.find('[data-testid="quote-workflow"]').attributes('data-stage')).toBe('price_updated')
  })

  it('acknowledging calls the API and then unlocks Accept', async () => {
    const wrapper = await mountPage()
    inbox = [inboxResponse({ price_updated: false, price_acknowledged_at: '2026-12-04T19:35:00Z' })]
    await wrapper.find('[data-testid="ack-price"]').trigger('click')
    await flushPromises()
    expect(calls('/client/responses/2/acknowledge/')).toHaveLength(1)
    expect(wrapper.find('[data-testid="price-updated"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="accept-quote"]').attributes('disabled')).toBeUndefined()
  })

  it('a later revision raises the flag again even after an earlier acknowledgement', async () => {
    inbox = [inboxResponse({ price_updated: true, price_acknowledged_at: '2026-12-04T19:35:00Z', price_updated_old_total: 1432, price_updated_new_total: 1500 })]
    const wrapper = await mountPage()
    expect(wrapper.find('[data-testid="price-updated"]').exists()).toBe(true)
  })
})

describe('P11 buyer manager identity', () => {
  it('uses the public assignment for the manager and sender, not a private account name', async () => {
    request = buyerRequest({ assigned_manager: { id: 8, display_name: 'Test Studio' } })
    const page = await mountPage()
    expect(page.get('[data-testid="quote-manager"]').text()).toBe('Test Studio')
    expect(page.get('[data-testid="quote-sender"]').text()).toContain('Test Studio')
    expect(page.text()).not.toContain('Otieno Manager QA')
    expect(page.text()).not.toContain('Printy will assign one')
  })

  it.each([
    ['printy_auto', null, 'Printy will assign one'],
    ['printy_auto', { display_name: 'Printy', is_printy_fallback: true }, 'Printy will assign one'],
    ['printy_auto', { display_name: 'Printy', is_printy_fallback: false }, 'Printy'],
    ['printy_auto', { display_name: 'Test Studio' }, 'Test Studio'],
    ['', null, 'Printy will assign one'],
    ['client_selected', null, 'Your print manager'],
    ['client_selected', { display_name: ' ' }, 'Your print manager'],
  ] as const)('displays %s / %j as %s', async (mode, manager, expected) => {
    request = buyerRequest({ status: 'sent', raw_status: 'submitted', manager_selection_mode: mode, assigned_manager: manager, latest_response: null })
    inbox = []
    const page = await mountPage()
    expect(page.get('[data-testid="quote-manager"]').text()).toBe(expected)
  })

  it('does not promise matching on an already quoted request with missing assignment data', async () => {
    request = buyerRequest({ assigned_manager: null, manager_selection_mode: '' })
    const page = await mountPage()
    expect(page.text()).not.toContain('Printy will assign one')
  })

  it('does not display an email used as a fallback name', async () => {
    request = buyerRequest({ assigned_manager: { id: 8, display_name: 'private@example.test' } })
    const page = await mountPage()
    expect(page.text()).not.toContain('private@example.test')
  })
})
