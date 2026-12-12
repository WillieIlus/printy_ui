/**
 * Manager calculator -> "Send to your client" (law 45-48): the bottom sheet
 * prices the chosen speed plus the manager's markup, validates the client
 * details, sends through the server, and shows the WhatsApp and copy-link result.
 * The calculator page no longer carries the old "Open the quote board" button.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import SendToClientSheet from '~/components/manager/SendToClientSheet.vue'
import {
  sheetClientTotal,
  sheetMarkupAmount,
  validateSheetDetails,
} from '~/shared/manager-calculator-send'
import { useCalculatorStore } from '~/stores/calculator'
import { useManagerStore } from '~/stores/manager'

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

const mounted: Array<{ unmount: () => void }> = []
afterEach(() => {
  while (mounted.length) mounted.pop()!.unmount()
})

const SPEC = {
  product_type: 'business_card',
  quantity: 250,
  finished_size: '90x55mm',
  requested_paper_category: 'gloss',
  requested_gsm: 300,
  print_sides: 'SIMPLEX',
  color_mode: 'COLOR',
  speed_tier: 'faster',
}

const CREATED = {
  id: 77,
  link: 'https://printy.ke/q/abc123token',
  share_message: 'Hi Zawadi, your print quote from Mary: KES 5,005. View and pay securely: https://printy.ke/q/abc123token',
  client_name: 'Zawadi Mwangi',
  client_price: '5005.00',
  client_phone: '254712345678',
  client_email: 'zawadi@example.test',
}

beforeEach(() => {
  apiMock.mockReset()
  apiMock.mockImplementation(async (url: string, options?: { method?: string }) => {
    if (String(url).includes('manager-quotes/speed-option')) {
      return {
        speed_tier: 'faster',
        label: 'Faster +75%',
        speed_card_price: '4550.00',
        printer_price: '2600.00',
        production_total: '2600.00',
        ready_by: '2026-12-14T09:00:00+03:00',
        ready_label: '',
      }
    }
    if (String(url).includes('manager-quotes') && options?.method === 'POST') return CREATED
    return { results: [] }
  })
})

function patchCalculator() {
  const calculator = useCalculatorStore()
  ;(calculator as unknown as { $patch: (v: Record<string, unknown>) => void }).$patch({
    spec: SPEC,
    previewSpec: SPEC,
    configStatus: 'ready',
    preview: {
      can_calculate: true,
      display_price_text: 'KES 2,600',
      market_range: { median: '2600' },
      speed_options: [
        { key: 'standard', label: 'Standard', multiplier: '1.00', total: '2600.00', turnaround_hours: null },
        { key: 'faster', label: 'Faster +75%', multiplier: '1.75', total: '4550.00', turnaround_hours: null },
        { key: 'fastest', label: 'Fastest +162.5%', multiplier: '2.625', total: '6825.00', turnaround_hours: null },
      ],
    },
  })
  return calculator
}

async function mountSheet() {
  patchCalculator()
  const manager = useManagerStore()
  ;(manager as unknown as { $patch: (v: Record<string, unknown>) => void }).$patch({ defaultMarkupRate: 0.75 })
  const wrapper = await mountSuspended(SendToClientSheet)
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

function q<T extends Element = HTMLElement>(testId: string): T | null {
  return document.querySelector<T>(`[data-testid="${testId}"]`)
}

function setInput(testId: string, value: string) {
  const el = q<HTMLInputElement>(testId)!
  el.value = value
  el.dispatchEvent(new Event('input'))
}

async function openSheet(wrapper: Awaited<ReturnType<typeof mountSheet>>) {
  await wrapper.find('[data-testid="send-to-client-open"]').trigger('click')
  await flushPromises()
  await wrapper.vm.$nextTick()
  await flushPromises()
}

function sheetText(): string {
  return q('send-sheet')?.textContent?.replace(/\s+/g, ' ') ?? ''
}

describe('pure helpers', () => {
  it('markup is whole KES on the speed price, percent or fixed', () => {
    expect(sheetMarkupAmount(4550, 'percent', 10)).toBe(455)
    expect(sheetMarkupAmount(1234, 'percent', 12.5)).toBe(154)
    expect(sheetMarkupAmount(4550, 'fixed', 300)).toBe(300)
    expect(sheetMarkupAmount(4550, 'percent', 0)).toBe(0)
    expect(sheetMarkupAmount(4550, 'fixed', -5)).toBe(0)
  })

  it('the client pays the speed price plus the markup', () => {
    expect(sheetClientTotal(4550, 455)).toBe(5005)
    expect(sheetClientTotal(4550, 0)).toBe(4550)
  })

  it('needs a name, an email or phone, a valid phone, a future ready-by and a non-negative markup', () => {
    const now = new Date('2026-12-10T09:00:00')
    const base = { name: 'Zawadi', email: '', phone: '', readyBy: '2026-12-12T09:00', markupValue: '0', markupMode: 'percent' as const }
    expect(validateSheetDetails({ ...base, email: 'zawadi@example.test' }, now)).toEqual({})
    expect(validateSheetDetails({ ...base, phone: '0712 345 678' }, now)).toEqual({})
    expect(validateSheetDetails({ ...base, name: '' }, now).name).toContain('name')
    expect(validateSheetDetails(base, now).email).toContain('email')
    expect(validateSheetDetails({ ...base, email: 'zawadi@example.test', phone: '12345' }, now).phone).toContain('Kenyan')
    expect(validateSheetDetails({ ...base, email: 'not-an-email' }, now).email).toContain('typos')
    expect(validateSheetDetails({ ...base, email: 'z@example.test', readyBy: '2026-12-10T08:00' }, now).readyBy).toContain('future')
    expect(validateSheetDetails({ ...base, email: 'z@example.test', markupValue: '-1' }, now).markup).toContain('percentage')
  })
})

describe('calculator entry point', () => {
  it('the calculator page has the send button in place of the old quote-board button', () => {
    const source = readFileSync(resolve(process.cwd(), 'app/pages/app/manager/index.vue'), 'utf8')
    expect(source).toContain('SendToClientSheet')
    expect(source).not.toContain('Open the quote board')
  })

  it('the primary button opens the sheet, prefills ready-by from the speed, and shows the live price', async () => {
    const wrapper = await mountSheet()
    expect(wrapper.find('[data-testid="send-to-client-open"]').text()).toContain('Send to your client')
    expect(q('send-sheet')).toBeNull()

    await openSheet(wrapper)

    expect(apiMock.mock.calls.some(([url]) => String(url).includes('manager-quotes/speed-option'))).toBe(true)
    expect(q('send-sheet')).not.toBeNull()
    expect(sheetText()).toContain('75% more than Standard')
    expect(q<HTMLInputElement>('send-sheet-ready-by')?.value).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
    expect(q('send-sheet-pays')?.textContent).toContain('Your client pays: KSh 4,550')
    expect((q<HTMLInputElement>('send-sheet-markup'))?.value).toBe('0')
  })

  it('the live line follows the markup as a percentage or a KSh amount', async () => {
    const wrapper = await mountSheet()
    await openSheet(wrapper)

    setInput('send-sheet-markup', '10')
    await flushPromises()
    expect(q('send-sheet-pays')?.textContent).toContain('Your client pays: KSh 5,005')

    q('send-sheet')!.querySelectorAll<HTMLButtonElement>('button').forEach(button => {
      if (button.textContent?.includes('KSh amount')) button.click()
    })
    await flushPromises()
    setInput('send-sheet-markup', '300')
    await flushPromises()
    expect(q('send-sheet-pays')?.textContent).toContain('Your client pays: KSh 4,850')
  })

  it('asks for the client name and an email or phone before sending', async () => {
    const wrapper = await mountSheet()
    await openSheet(wrapper)

    const form = q<HTMLFormElement>('send-sheet-form')!
    form.dispatchEvent(new Event('submit', { cancelable: true }))
    await flushPromises()

    expect(sheetText()).toContain('Enter the client\'s name.')
    expect(sheetText()).toContain('Enter the client\'s email, or a phone number.')
    expect(apiMock.mock.calls.some(([url, opts]) => url === '/manager-quotes/' && opts?.method === 'POST')).toBe(false)
  })

  it('sends the speed, the markup, the expected price and the normalised contact, then shows the link', async () => {
    const wrapper = await mountSheet()
    await openSheet(wrapper)

    setInput('send-sheet-name', 'Zawadi Mwangi')
    setInput('send-sheet-email', 'Zawadi@Example.test')
    setInput('send-sheet-phone', '0712 345 678')
    setInput('send-sheet-markup', '10')
    setInput('send-sheet-ready-by', '2026-12-14T09:00')
    await flushPromises()
    q<HTMLFormElement>('send-sheet-form')!.dispatchEvent(new Event('submit', { cancelable: true }))
    await flushPromises()

    const post = apiMock.mock.calls.find(([url, opts]) => url === '/manager-quotes/' && opts?.method === 'POST')
    expect(post).toBeTruthy()
    const body = (post![1] as { body: Record<string, unknown> }).body
    expect(body.speed_tier).toBe('faster')
    expect(body.expected_price).toBe(4550)
    expect(body.markup_pct).toBe('10')
    expect(body.client_email).toBe('zawadi@example.test')
    expect(body.client_phone).toBe('254712345678')
    expect(body.client_name).toBe('Zawadi Mwangi')
    expect(body.send_now).toBe(true)
    expect(String(body.ready_by)).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    expect(JSON.stringify(body)).not.toMatch(/printer|production/i)

    expect(q('send-sheet-success')).not.toBeNull()
    expect(q<HTMLInputElement>('send-sheet-link')?.value).toBe(CREATED.link)
    expect(q('send-sheet-sent-price')?.textContent).toContain('KSh 5,005')
    expect(q('send-sheet-email-note')?.textContent).toContain('zawadi@example.test')
    const whatsapp = q<HTMLAnchorElement>('send-sheet-whatsapp')
    expect(whatsapp?.getAttribute('href')?.startsWith('https://wa.me/254712345678?text=')).toBe(true)
    expect(decodeURIComponent(whatsapp!.getAttribute('href')!)).toContain(CREATED.link)
    expect(q('send-sheet-copy')?.textContent).toContain('Copy link')
  })

  it('a price that moved on the server is refused with a clear message', async () => {
    const wrapper = await mountSheet()
    await openSheet(wrapper)
    apiMock.mockImplementation(async (url: string, options?: { method?: string }) => {
      if (String(url).includes('manager-quotes/speed-option')) return {
        speed_tier: 'faster', label: 'Faster +75%', speed_card_price: '4550.00', ready_by: '2026-12-14T09:00:00+03:00',
      }
      if (String(url).includes('manager-quotes') && options?.method === 'POST') throw Object.assign(new Error('moved'), { statusCode: 409 })
      return { results: [] }
    })
    setInput('send-sheet-name', 'Zawadi Mwangi')
    setInput('send-sheet-email', 'zawadi@example.test')
    await flushPromises()
    q<HTMLFormElement>('send-sheet-form')!.dispatchEvent(new Event('submit', { cancelable: true }))
    await flushPromises()
    expect(q('send-sheet-error')?.textContent).toContain('just changed')
  })

  it('a speed the printer does not offer disables sending and says so', async () => {
    apiMock.mockImplementation(async (url: string) => {
      if (String(url).includes('manager-quotes/speed-option')) throw new Error('This printer does not offer that speed for this job. Pick another speed.')
      return { results: [] }
    })
    const wrapper = await mountSheet()
    await openSheet(wrapper)
    expect(q('send-sheet-terms-error')?.textContent).toContain('does not offer')
    expect(q<HTMLButtonElement>('send-sheet-submit')?.disabled).toBe(true)
  })
})
