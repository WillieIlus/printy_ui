/**
 * Manager desk calculator -> Send to client (law 45-48): contact validation
 * and normalization, ready-by validation, WhatsApp share URL, and the send
 * panel's validation / success / limit states.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import ManagerQuoteSendPanel from '~/components/manager/ManagerQuoteSendPanel.vue'
import { normalizeKenyanPhone, validateReadyBy, validateSendContact, whatsappShareUrl } from '~/shared/manager-calculator-send'
import { calculatorQuoteChip, jobPayoutChip } from '~/shared/manager-quote'
import { useCalculatorStore } from '~/stores/calculator'
import { useManagerStore } from '~/stores/manager'

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

const mounted: Array<{ unmount: () => void }> = []
afterEach(() => { while (mounted.length) mounted.pop()!.unmount() })
beforeEach(() => {
  apiMock.mockReset()
  apiMock.mockImplementation(async (url: string) => {
    if (String(url).includes('manager-money/preview')) {
      return {
        ready_by: '2099-12-14T09:00:00Z', ready_label: 'Mon 14 Dec, 12:00', printer_price: '1234.00',
        markup: '925.50',
        client_price: '2159.50',
        printy_fee: '0.00',
        manager_earnings: '925.50',
        fee_waived: true,
        cost_lines: [
          { label: 'Print', amount: '1000.00' },
          { label: 'Finishing', amount: '234.00' },
        ],
      }
    }
    return {}
  })
})

describe('contact validation and Kenyan normalization', () => {
  it('normalizes local and international phone formats', () => {
    expect(normalizeKenyanPhone('0712 345 678')).toBe('254712345678')
    expect(normalizeKenyanPhone('+254 712-345-678')).toBe('254712345678')
    expect(normalizeKenyanPhone('254712345678')).toBe('254712345678')
    expect(normalizeKenyanPhone('12345')).toBeNull()
    expect(normalizeKenyanPhone('+442071234567')).toBeNull()
  })

  it('classifies phone vs email and rejects invalid input', () => {
    expect(validateSendContact('0712345678')).toEqual({ kind: 'phone', normalized: '254712345678', error: '' })
    expect(validateSendContact('Zawadi@Example.Test')).toEqual({ kind: 'email', normalized: 'zawadi@example.test', error: '' })
    expect(validateSendContact('not-an-email@')).toMatchObject({ kind: 'invalid' })
    expect(validateSendContact('')).toMatchObject({ kind: 'invalid' })
    expect(validateSendContact('12345')).toMatchObject({ kind: 'invalid' })
  })

  it('ready-by must be a future date/time', () => {
    const now = new Date('2026-12-10T09:00:00')
    expect(validateReadyBy('', now)).toContain('Choose')
    expect(validateReadyBy('2026-12-10T08:00', now)).toContain('future')
    expect(validateReadyBy('2026-12-12T09:00', now)).toBe('')
  })

  it('whatsapp url prefills the message', () => {
    const url = whatsappShareUrl('254712345678', 'Hi, your quote: https://printy.ke/q/abc')
    expect(url.startsWith('https://wa.me/254712345678?text=')).toBe(true)
    expect(decodeURIComponent(url)).toContain('https://printy.ke/q/abc')
    expect(whatsappShareUrl('', 'hello')).toBe('https://wa.me/?text=hello')
  })
})

describe('payout and status chips', () => {
  it('job payout chip derives from existing statuses', () => {
    expect(jobPayoutChip({ status: 'awaiting_payment', payment_status: 'pending' })?.label).toBe('Awaiting payment')
    expect(jobPayoutChip({ status: 'in_production', payment_status: 'confirmed' })?.label).toBe('Held in escrow')
    expect(jobPayoutChip({ status: 'completed', payment_status: 'released' })?.label).toBe('Released')
    expect(jobPayoutChip({ status: 'cancelled', payment_status: 'refunded' })?.label).toBe('Refunded')
    expect(jobPayoutChip({ status: 'quoted', payment_status: 'pending' })?.label).toBe('Quoted')
  })

  it('calculator quote chips cover the lifecycle', () => {
    expect(calculatorQuoteChip('sent').label).toBe('Sent')
    expect(calculatorQuoteChip('viewed').label).toBe('Viewed')
    expect(calculatorQuoteChip('accepted').label).toBe('Accepted')
    expect(calculatorQuoteChip('paid').label).toBe('Paid')
    expect(calculatorQuoteChip('expired').label).toBe('Expired')
    expect(calculatorQuoteChip('superseded').label).toBe('Replaced by a newer quote')
  })
})

async function mountPanel() {
  const calculator = useCalculatorStore()
  ;(calculator as unknown as { $patch: (v: Record<string, unknown>) => void }).$patch({
    spec: { product_type: 'business_card', quantity: 250 },
    preview: { can_calculate: true, display_price_text: 'KES 1,851', market_range: { median: '1851' } },
    configStatus: 'ready',
  })
  const manager = useManagerStore()
  ;(manager as unknown as { $patch: (v: Record<string, unknown>) => void }).$patch({ defaultMarkupRate: 0.75 })
  const wrapper = await mountSuspended(ManagerQuoteSendPanel)
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

describe('send panel', () => {
  it('shows inline validation before any API call', async () => {
    const wrapper = await mountPanel()
    await wrapper.find('[data-testid="send-open"]').trigger('click')
    await wrapper.find('[data-testid="send-form"]').trigger('submit')
    expect(wrapper.find('[data-testid="send-form"]').exists()).toBe(true)
    expect(apiMock.mock.calls.some(([url]) => String(url).includes('/manager-quotes/'))).toBe(false)
    expect(wrapper.text()).toContain('Enter the client')
  })

  it('sends and shows fee-waived price with copy + WhatsApp actions', async () => {
    apiMock.mockImplementation(async (url: string) => {
      if (String(url).includes('manager-money/preview')) {
        return { ready_by: '2099-12-14T09:00:00Z', ready_label: 'Mon 14 Dec, 12:00', printer_price: '1234.00', markup: '617.00', client_price: '1851.00', printy_fee: '0.00', manager_earnings: '617.00', fee_waived: true, cost_lines: [{ label: 'Print', amount: '1234.00' }] }
      }
      return {
        id: 9,
        status: 'sent',
        token: 'tok-abc',
        link: 'https://printy.ke/q/tok-abc',
        share_message: 'Hi Zawadi, your print quote from Mary Manager: https://printy.ke/q/tok-abc',
        client_price: '1851.00',
        fee_waived: true,
        client_email: 'zawadi@example.test',
      }
    })
    const wrapper = await mountPanel()
    await flushPromises()
    // Manager-only printer price + live client price at 75% default markup
    // appears in the calculator result before sending.
    expect(wrapper.find('[data-testid="printer-price"]').text()).toContain('1,234')
    expect(wrapper.text()).toContain('Your client sees only the final price')
    await wrapper.find('[data-testid="send-open"]').trigger('click')
    await wrapper.find('[data-testid="send-name"]').setValue('Zawadi Mwangi')
    await wrapper.find('[data-testid="send-contact"]').setValue('0712 345 678')
    await wrapper.find('[data-testid="send-markup"]').setValue('50')
    await new Promise(resolve => setTimeout(resolve, 300))
    await flushPromises()
    expect(wrapper.get('[data-testid="send-ready-by"]').text()).toContain('Mon 14 Dec, 12:00')
    await wrapper.find('[data-testid="send-form"]').trigger('submit')
    await flushPromises()

    expect(wrapper.find('[data-testid="send-success"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('no Printy service fee')
    expect(wrapper.text()).toContain('1,851')
    const whatsapp = wrapper.find('[data-testid="whatsapp-share"]')
    expect(whatsapp.attributes('href')).toContain('wa.me/254712345678')
    expect(decodeURIComponent(whatsapp.attributes('href') || '')).toContain('/q/tok-abc')
    expect(wrapper.find('[data-testid="copy-link"]').exists()).toBe(true)

    const createCall = apiMock.mock.calls.find(([url]) => String(url).includes('/manager-quotes/'))
    const body = createCall?.[1]?.body
    expect(body).toMatchObject({ client_phone: '254712345678', client_name: 'Zawadi Mwangi' })
    expect(String(body.markup_pct)).toBe('50')
    expect(body.send_now).toBe(true)
    expect(wrapper.find('[data-testid="send-by-email"]').exists()).toBe(true)
  })

  it('429 shows the daily limit state', async () => {
    apiMock.mockImplementation(async (url: string) => {
      if (String(url).includes('manager-money/preview')) {
        return { ready_by: '2099-12-14T09:00:00Z', ready_label: 'Mon 14 Dec, 12:00', printer_price: '1234.00', markup: '617.00', client_price: '1851.00', printy_fee: '0.00', manager_earnings: '617.00', fee_waived: true, cost_lines: [] }
      }
      throw Object.assign(new Error('Too many'), { statusCode: 429 })
    })
    const wrapper = await mountPanel()
    await wrapper.find('[data-testid="send-open"]').trigger('click')
    await wrapper.find('[data-testid="send-name"]').setValue('Zawadi')
    await wrapper.find('[data-testid="send-contact"]').setValue('zawadi@example.test')
    await new Promise(resolve => setTimeout(resolve, 300))
    await flushPromises()
    expect(wrapper.get('[data-testid="send-ready-by"]').text()).toContain('Mon 14 Dec, 12:00')
    await wrapper.find('[data-testid="send-form"]').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[data-testid="send-limit"]').exists()).toBe(true)
  })
})
