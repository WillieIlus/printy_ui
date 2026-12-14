/**
 * Batch 2 item 4 — artwork as a workflow step.
 *
 *  BUG-023  "My manager already has the artwork" was never sent.
 *  BUG-024  the form accepted any file type (size was the only check).
 *  BUG-005  the manager could approve only a "with_manager" claim, never an
 *           uploaded file, so the buyer's STK push was refused with
 *           "Waiting for your manager to approve the artwork".
 *  + plain messages when payment is waiting on the manager.
 *
 * Request-level artwork can change only until a quote is accepted
 * (printy_api api/quote_views.py _BUYER_ARTWORK_CLOSED_STATUSES).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import config from './fixtures/calculator-config.json'
import { BLOCK_AWAITING, BLOCK_CHANGES, BLOCK_UPLOAD, artwork, buyerRequest, inboxResponse, latestResponse } from './fixtures/quote-flow'
import { useCalculatorStore } from '~/stores/calculator'
import { useClientResponsesStore } from '~/stores/responses'
import { useMpesaStore } from '~/stores/mpesa'

const { store } = vi.hoisted(() => ({ store: { current: null as null | Record<string, unknown> } }))
const route = vi.hoisted(() => ({ slug: '3', query: { type: 'request' } as Record<string, string> }))
mockNuxtImport('useRoute', () => () => ({ params: { slug: route.slug }, query: route.query, path: '/x', fullPath: '/x', meta: {} }))

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

vi.mock('~/stores/manager', async () => {
  const { reactive } = await import('vue')
  return {
    useManagerStore: () => {
      if (!store.current) {
        store.current = reactive({
          quotes: [] as unknown[], activeQuote: null as unknown, prefill: null, pricingPreview: null,
          shopOptions: { results: [] }, defaultMarkupRate: 0.5, error: '',
          fetchQuotes: vi.fn(async () => {}), fetchProfile: vi.fn(async () => {}), fetchQuote: vi.fn(async () => {}),
          fetchPrefill: vi.fn(async () => {}), fetchShopOptions: vi.fn(async () => {}), previewPricing: vi.fn(async () => {}),
          prepare: vi.fn(async () => {}), sendToClient: vi.fn(async () => {}), declineQuote: vi.fn(async () => {}),
          saveDefaultMarkup: vi.fn(async () => ({ ok: true })),
        })
      }
      return store.current
    },
  }
})

let request: Record<string, unknown>
let inbox: Record<string, unknown>[]

function calls(url: string) {
  return apiMock.mock.calls.filter(([called]) => called === url)
}

function pick(wrapper: VueWrapper, selector: string, file: File) {
  const input = wrapper.find(selector)
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
  return input.trigger('change')
}

const pdf = () => new File(['%PDF-1.4'], 'cards-front.pdf', { type: 'application/pdf' })
const docx = () => new File(['PK'], 'brief.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })

beforeEach(() => {
  route.slug = '3'
  route.query = { type: 'request' }
  useClientResponsesStore().$reset()
  useMpesaStore().reset()
  window.localStorage.clear()
  request = buyerRequest({ artwork: artwork('missing', BLOCK_UPLOAD) })
  inbox = [inboxResponse()]
  apiMock.mockReset()
  apiMock.mockImplementation(async (url: string, options?: { body?: unknown }) => {
    if (url === '/calculator/config/') return config
    if (url === '/calculator/public-preview/') return { can_calculate: true, total: '893', market_range: { median: 893 }, speed_options: [] }
    if (url === '/intake/recommended-managers/') return { results: [] }
    if (url === '/calculator/drafts/') return { id: 7, title: 'Business cards' }
    if (url === '/calculator/drafts/7/send/') return [{ id: 3, request_reference: 'QR-20261204-0003', code: 'QR-20261204-0003' }]
    if (url === '/calculator/artwork-upload/') return { artwork_token: 'tok-1', filename: 'cards-front.pdf' }
    if (url === '/client/requests/3/') return request
    if (url === '/client/responses/') return inbox
    if (url === '/quote-requests/3/attachments/') return { id: 41, name: 'cards-front.pdf' }
    if (url === '/quote-requests/3/artwork/') return { ...artwork('with_manager', BLOCK_AWAITING), echo: options?.body }
    return {}
  })
})

describe('request form — artwork options (BUG-023, BUG-024)', () => {
  async function mountForm() {
    const Page = (await import('~/pages/app/buyer/new.vue')).default
    const wrapper = await mountSuspended(Page)
    await flushPromises()
    return wrapper
  }

  it('refuses an unsupported file type before uploading', async () => {
    const wrapper = await mountForm()
    await pick(wrapper, '[data-testid="artwork-file"], input[type="file"]', docx())
    await flushPromises()
    expect(wrapper.text()).toContain("That file type isn't supported")
    expect(calls('/calculator/artwork-upload/')).toHaveLength(0)
  })

  it('"My manager already has the artwork" is recorded on the new request', async () => {
    const wrapper = await mountForm()
    await wrapper.find('[data-testid="artwork-with-manager"]').trigger('click')
    await wrapper.find('[data-testid="deliver-to"], input[placeholder="Westlands, near Sarit Centre"]').setValue('Westlands')
    const submit = wrapper.findAll('button').find(button => button.text() === 'Request quote')!
    await submit.trigger('click')
    await flushPromises()
    const claim = calls('/quote-requests/3/artwork/')
    expect(claim).toHaveLength(1)
    expect(claim[0]![1]).toMatchObject({ method: 'POST', body: { state: 'with_manager' } })
  })

  it('a real file goes up with the request and no claim is made', async () => {
    const calculator = useCalculatorStore()
    calculator.$reset()
    calculator.config = config as never
    calculator.configStatus = 'ready'
    calculator.setProduct('business_card')
    const call = calculator.requestQuote as unknown as (...args: unknown[]) => Promise<unknown>
    await call.call(calculator, calculator.spec, null, { token: 'tok-1', filename: 'cards-front.pdf' }, { artworkWithManager: true, deliveryAddress: 'Westlands' })
    expect(calls('/quote-requests/3/artwork/')).toHaveLength(0)
  })
})

describe('quote page — artwork step before accepting (BUG-005/023/024)', () => {
  async function mountQuote() {
    const Page = (await import('~/pages/app/buyer/orders/[slug].vue')).default
    const wrapper = await mountSuspended(Page)
    await flushPromises()
    return wrapper
  }

  it('asks for artwork and refuses a .docx', async () => {
    const wrapper = await mountQuote()
    expect(wrapper.find('[data-testid="artwork-status"]').text()).toBe('Artwork needed')
    await pick(wrapper, '[data-testid="quote-artwork-file"]', docx())
    expect(wrapper.text()).toContain("That file type isn't supported")
    expect(wrapper.find('[data-testid="quote-artwork-upload"]').exists()).toBe(false)
  })

  it('uploads a PDF to the request', async () => {
    const wrapper = await mountQuote()
    await pick(wrapper, '[data-testid="quote-artwork-file"]', pdf())
    request = buyerRequest({ artwork: artwork('uploaded', BLOCK_AWAITING) })
    await wrapper.find('[data-testid="quote-artwork-upload"]').trigger('click')
    await flushPromises()
    const upload = calls('/quote-requests/3/attachments/')
    expect(upload).toHaveLength(1)
    const body = (upload[0]![1] as { body: FormData }).body
    expect(body).toBeInstanceOf(FormData)
    expect((body.get('file') as File).name).toBe('cards-front.pdf')
    expect(wrapper.find('[data-testid="artwork-status"]').text()).toBe('Artwork added')
  })

  it('can say the manager already has it', async () => {
    const wrapper = await mountQuote()
    await wrapper.find('[data-testid="quote-artwork-claim"]').trigger('click')
    await flushPromises()
    expect(calls('/quote-requests/3/artwork/')[0]![1]).toMatchObject({ method: 'POST', body: { state: 'with_manager' } })
  })

  it('drop zone: empty state invites drag/browse with the size hint and claim below', async () => {
    const wrapper = await mountQuote()
    const zone = wrapper.find('[data-testid="artwork-dropzone"]')
    expect(zone.exists()).toBe(true)
    expect(zone.text()).toContain('Drag your artwork here')
    expect(zone.text()).toContain('or click to browse')
    expect(zone.text()).toContain('PDF, AI, EPS, PNG or JPG')
    expect(wrapper.find('[data-testid="quote-artwork-claim"]').exists()).toBe(true)
    // The native-looking input is hidden; the zone is the control.
    expect(wrapper.find('[data-testid="quote-artwork-file"]').classes()).toContain('sr-only')
  })

  it('drop zone: dropping files uses the first and notes the rest', async () => {
    const wrapper = await mountQuote()
    const zone = wrapper.find('[data-testid="artwork-dropzone"]')
    await zone.trigger('drop', { dataTransfer: { files: [pdf(), new File(['x'], 'second.pdf', { type: 'application/pdf' })] } })
    await flushPromises()
    expect(wrapper.find('[data-testid="artwork-file-name"]').text()).toBe('cards-front.pdf')
    expect(wrapper.text()).toContain('Only the first file was used.')
    expect(wrapper.find('[data-testid="quote-artwork-upload"]').exists()).toBe(true)
  })

  it('drop zone: drag-over changes the copy and window drops cannot open the file', async () => {
    const wrapper = await mountQuote()
    const zone = wrapper.find('[data-testid="artwork-dropzone"]')
    await zone.trigger('dragover')
    expect(zone.text()).toContain('Drop to upload')
    const dropEvent = new Event('drop', { bubbles: true, cancelable: true })
    expect(window.dispatchEvent(dropEvent)).toBe(false)
  })

  it('drop zone: Enter on the zone opens the picker', async () => {
    const wrapper = await mountQuote()
    const input = wrapper.find('[data-testid="quote-artwork-file"]').element as HTMLInputElement
    const clickSpy = vi.spyOn(input, 'click').mockImplementation(() => {})
    await wrapper.find('[data-testid="artwork-dropzone"]').trigger('keydown', { key: 'Enter' })
    expect(clickSpy).toHaveBeenCalled()
  })

  it('too-large file shows the exact size message and keeps the zone', async () => {
    const wrapper = await mountQuote()
    const big = new File(['x'], 'huge.pdf', { type: 'application/pdf' })
    Object.defineProperty(big, 'size', { value: 51 * 1024 * 1024 })
    await pick(wrapper, '[data-testid="quote-artwork-file"]', big)
    await flushPromises()
    expect(wrapper.find('[data-testid="artwork-file-error"]').text()).toBe('File is too large. Maximum is 50 MB.')
    expect(wrapper.find('[data-testid="artwork-dropzone"]').exists()).toBe(true)
  })

  it('uploading shows progress and Cancel aborts', async () => {
    apiMock.mockImplementation(async (url: string, options?: { onUploadProgress?: (p: number) => void; signal?: AbortSignal }) => {
      if (url === '/quote-requests/3/attachments/') {
        options?.onUploadProgress?.(40)
        return await new Promise((_resolve, reject) => {
          options?.signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true })
        })
      }
      if (url === '/client/requests/3/') return request
      if (url === '/client/responses/') return inbox
      return {}
    })
    const wrapper = await mountQuote()
    await pick(wrapper, '[data-testid="quote-artwork-file"]', pdf())
    await wrapper.find('[data-testid="quote-artwork-upload"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="artwork-progress-wrap"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('40%')
    await wrapper.find('[data-testid="artwork-cancel"]').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Upload cancelled.')
  })

  it('uploaded state shows the file with Replace only before acceptance', async () => {
    request = buyerRequest({ artwork: artwork('uploaded', BLOCK_AWAITING) })
    const wrapper = await mountQuote()
    expect(wrapper.find('[data-testid="artwork-uploaded"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="artwork-status"]').text()).toBe('Artwork added')
    expect(wrapper.find('[data-testid="artwork-replace-file"]').exists()).toBe(true)
  })

  it('explains in plain words when payment waits on the manager', async () => {
    request = buyerRequest({
      status: 'accepted',
      latest_response: latestResponse({ status: 'accepted', raw_status: 'accepted' }),
      artwork: artwork('with_manager', BLOCK_AWAITING),
    })
    inbox = [inboxResponse({ status: 'accepted', payment: { id: 2, status: 'pending', payer_phone: null } })]
    const wrapper = await mountQuote()
    expect(wrapper.find('[data-testid="artwork-step"]').text()).toContain('You said your manager already has the artwork. They need to confirm it before you can pay.')
    expect(wrapper.find('[data-testid="pay-reason"]').text()).toContain('You can pay as soon as they do')
  })

  it('shows the manager\'s change request and its note', async () => {
    request = buyerRequest({ artwork: artwork('uploaded', BLOCK_CHANGES, { review: { state: 'changes_requested', note: 'Logo is blurry', file_id: 41 } }) })
    const wrapper = await mountQuote()
    expect(wrapper.find('[data-testid="artwork-status"]').text()).toBe('Changes requested')
    expect(wrapper.find('[data-testid="artwork-step"]').text()).toContain('Logo is blurry')
    expect(wrapper.find('[data-testid="accept-reason"]').text()).toContain('Upload the corrected artwork first')
  })
})

describe('manager — approves the artwork (BUG-005)', () => {
  async function mountManager(art: Record<string, unknown>) {
    route.slug = '3'
    route.query = {}
    const { useManagerStore } = await import('~/stores/manager')
    const manager = useManagerStore() as unknown as Record<string, unknown>
    const row = { id: 3, reference: 'QR-20261204-0003', product: 'business_card', status: 'responded', raw_status: 'quoted', status_label: 'Replied', latest_response: { id: 2, status: 'sent', raw_status: 'sent', total: 1432 }, managed_job: null, artwork: art }
    manager.quotes = [row]
    manager.activeQuote = row
    const Page = (await import('~/pages/app/manager/quotes/[slug].vue')).default
    const wrapper = await mountSuspended(Page)
    await flushPromises()
    return wrapper
  }

  it('an uploaded file can be approved, by version', async () => {
    const wrapper = await mountManager(artwork('uploaded', BLOCK_AWAITING))
    expect(wrapper.find('[data-testid="artwork-waiting-on-you"]').text()).toContain('The client cannot pay until you approve the artwork')
    await wrapper.find('[data-testid="artwork-approve"]').trigger('click')
    await flushPromises()
    expect(calls('/quote-requests/3/artwork/')[0]![1]).toMatchObject({ method: 'POST', body: { action: 'approve', attachment_id: 41 } })
  })

  it('asking for changes needs a note', async () => {
    const wrapper = await mountManager(artwork('uploaded', BLOCK_AWAITING))
    await wrapper.find('[data-testid="artwork-changes"]').trigger('click')
    expect(calls('/quote-requests/3/artwork/')).toHaveLength(0)
    expect(wrapper.text()).toContain('Tell the client what to change.')
    await wrapper.find('input[aria-label="Artwork note"]').setValue('Logo is blurry')
    await wrapper.find('[data-testid="artwork-changes"]').trigger('click')
    await flushPromises()
    expect(calls('/quote-requests/3/artwork/')[0]![1]).toMatchObject({ body: { action: 'request_changes', note: 'Logo is blurry', attachment_id: 41 } })
  })

  it('with no artwork, the manager can say they already hold it', async () => {
    const wrapper = await mountManager(artwork('missing', BLOCK_UPLOAD))
    await wrapper.find('[data-testid="artwork-manager-holds"]').trigger('click')
    await flushPromises()
    expect(calls('/quote-requests/3/artwork/')[0]![1]).toMatchObject({ body: { action: 'manager_holds' } })
  })
})
