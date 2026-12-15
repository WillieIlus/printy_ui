/**
 * Batch 5: the QA bugs still open after batch 4 (results.txt BATCH 5).
 *
 *  BUG-009  sign-up rejected "+254 722 000 111" (the regex counted spaces)
 *  BUG-010  calculator showed "KES 0.00" when the server could not price
 *  BUG-032  "Sign in to lock this manager" shown to signed-in buyers
 *  BUG-033  signed-out calculator had no speed tiers / "Usually ready in …"
 *  BUG-036  raw API wording on sign-in / sign-up failures
 *  BUG-039  /legal was a 404 and the 404 copy talked about a "workspace"
 *  BUG-041  hero ticket placeholders ("Your job code", "Ym" avatar)
 *  BUG-042  no Track link in the mobile header; stray "+" over "JOB TICKET"
 *  BUG-043  sign-in password box narrower than the email box
 *  + recommended managers: a useful empty state instead of one grey line
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import type { NuxtError } from '#app'
import { h } from 'vue'
import config from './fixtures/calculator-config.json'
import PricePanel from '~/components/calculator/PricePanel.vue'
import SpeedOptions from '~/components/calculator/SpeedOptions.vue'
import OwnerChip from '~/components/design/OwnerChip.vue'
import { useAuthStore } from '~/stores/auth'
import { useCalculatorStore } from '~/stores/calculator'
import type { CalculatorConfig } from '~/shared/calculator-config'
import * as speedPricing from '~/shared/calculator-speed-pricing'

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

// import.meta.glob yields {} when the file is missing (pre-batch-5 code), so
// the suite still loads and these tests fail one by one instead.
type AuthErrorsModule = typeof import('~/shared/auth-errors')
const authErrorModules = import.meta.glob<AuthErrorsModule>('../app/shared/auth-errors.ts')
async function authErrors(): Promise<AuthErrorsModule | null> {
  const load = Object.values(authErrorModules)[0]
  return load ? await load() : null
}

/* Live local API answers (/public/recommended-managers/, business cards). */
const TIERS_WITH_MANAGERS = {
  standard: { label: 'Standard', not_offered: false, turnaround_hours: 80, managers: [{ public_id: 'm-1', display_name: 'Otieno Mgr', verified: true, recommended: true, ready_label: null, price: { total: 718, currency: 'KES' } }] },
  faster: { label: 'Faster +75%', not_offered: false, turnaround_hours: 40, managers: [] },
  fastest: { label: 'Fastest +162.5%', not_offered: false, turnaround_hours: 20, managers: [] },
}
/* Large format: nobody offers any tier. */
const TIERS_NONE = {
  standard: { label: 'Standard', not_offered: true, turnaround_hours: null, managers: [] },
  faster: { label: 'Faster +75%', not_offered: true, turnaround_hours: null, managers: [] },
  fastest: { label: 'Fastest +162.5%', not_offered: true, turnaround_hours: null, managers: [] },
}

const MULT: Record<string, number> = { standard: 1, faster: 1.75, fastest: 2.625 }
function businessCardPreview() {
  return {
    can_calculate: true,
    product_type: 'business_card',
    price_mode: 'exact',
    total: '718.00',
    display_price_text: 'KES 718.00',
    market_range: { min: 718, max: 718, median: '718.00' },
    speed_options: Object.entries(MULT).map(([key, multiplier]) => ({ key, label: key === 'standard' ? 'Standard' : key === 'faster' ? 'Faster +75%' : 'Fastest +162.5%', multiplier: String(multiplier), total: (718 * multiplier).toFixed(2), turnaround_hours: null })),
  }
}
/* Live answer for large format (no material can be picked: options []). */
const LARGE_FORMAT_PREVIEW = {
  can_calculate: false,
  product_type: 'large_format',
  display_price_text: 'KES 0.00',
  summary: 'Choose material to price this large format.',
  missing_fields: ['material_type'],
  missing_requirements: ['material_type'],
  speed_options: [],
}

async function calculatorStore(product = 'business_card') {
  const store = useCalculatorStore()
  store.$reset()
  window.localStorage.clear()
  store.config = config as unknown as CalculatorConfig
  store.configStatus = 'ready'
  store.setProduct(product)
  await store.refreshPreview()
  return store
}

let mounted: Array<{ unmount: () => void }> = []
async function mount<T>(component: T, options: Record<string, unknown> = {}) {
  const wrapper = await mountSuspended(component as never, options as never)
  mounted.push(wrapper)
  return wrapper
}

let recommended: unknown = { tiers: TIERS_WITH_MANAGERS }
beforeEach(() => {
  apiMock.mockReset()
  recommended = { tiers: TIERS_WITH_MANAGERS }
  apiMock.mockImplementation(async (url: string, options?: { body?: { product_type?: string } }) => {
    if (url === '/calculator/public-preview/') return options?.body?.product_type === 'large_format' ? LARGE_FORMAT_PREVIEW : businessCardPreview()
    if (url === '/public/recommended-managers/') return recommended
    if (url === '/calculator/config/') return config
    return {}
  })
  const auth = useAuthStore()
  auth.$reset()
})
afterEach(() => {
  for (const wrapper of mounted) wrapper.unmount()
  mounted = []
  vi.restoreAllMocks()
})

describe('P09 server estimates', () => {
  it('never turns hours or missing totals into a local promise or price', () => {
    const preview = businessCardPreview()
    const option = { ...preview.speed_options[0]!, turnaround_hours: 80, total: null }
    expect(speedPricing.speedPriceOptions({ ...preview, speed_options: [option] } as never)[0]).toMatchObject({ text: '', ready: 'Ready-by confirmed in your quote' })
  })

  it('shows the same server total and ready-by in the headline and Standard card', async () => {
    const store = await calculatorStore()
    store.preview!.market_range!.median = '999'
    store.preview!.source_label = 'Estimated from market median'
    store.preview!.display_price_text = 'From KES 3,840 to KES 5,120'
    Object.assign(store.preview!.speed_options![0]!, { total: '4320', ready_label: 'Mon 14 Dec, 12:00' })
    for (const component of [PricePanel, SpeedOptions]) {
      const card = await mount(component)
      expect(card.text()).toContain('4,320')
      expect(card.text()).toContain('Mon 14 Dec, 12:00')
      expect(card.text()).not.toContain('working day')
      if (component === PricePanel) {
        expect(card.text()).toContain('Estimated from market median')
        expect(card.text()).toContain('From KES 3,840 to KES 5,120')
      }
    }
  })

  it('the homepage #price section renders the speed tiers', async () => {
    const Home = (await import('~/pages/index.vue')).default
    const page = await mount(Home)
    await flushPromises()
    const price = page.find('#price')
    expect(price.exists()).toBe(true)
    expect(price.findComponent(SpeedOptions).exists()).toBe(true)
  })
})

/* ── BUG-010: no "KES 0.00" when the server cannot price ────────────────── */

describe('BUG-010 price panel when can_calculate is false', () => {
  it('large format shows "No instant price" and a reason, never KES 0.00', async () => {
    await calculatorStore('large_format')
    const panel = await mount(PricePanel)
    await flushPromises()
    expect(panel.text()).not.toMatch(/0\.00|KSh 0\b|KES 0\b/)
    expect(panel.find('[data-testid="price-unavailable"]').text()).toContain('No instant price for this job')
    // Material has no options to pick, so "Choose material" would be a dead end.
    expect(panel.text()).toContain('No printer on Printy lists prices for this yet.')
    expect(panel.text()).toContain('Request a quote')
  })

  it('falls back to the server summary when the missing field can be picked', async () => {
    const store = await calculatorStore('business_card')
    store.preview = { ...LARGE_FORMAT_PREVIEW, product_type: 'business_card', summary: 'Choose a paper to price these cards.', missing_fields: ['paper_stock'] } as never
    const panel = await mount(PricePanel)
    expect(panel.text()).toContain('Choose a paper to price these cards.')
    expect(panel.text()).not.toContain('0.00')
  })
})

/* ── BUG-032 + empty state: recommended managers ────────────────────────── */

describe('BUG-032 / empty state: ManagerCards', () => {
  it('asks a signed-out visitor to sign in, but tells a signed-in buyer "Choose this manager"', async () => {
    await calculatorStore()
    const ManagerCards = (await import('~/components/marketing/ManagerCards.vue')).default
    const out = await mount(ManagerCards, { props: { speedId: 'standard' } })
    await flushPromises()
    expect(out.text()).toContain('Choose Otieno M. as your manager')
    out.unmount()
    mounted = mounted.filter(item => item !== out)

    const auth = useAuthStore()
    auth.user = { id: 33, email: 'wanjiku.qa@example.com', role: 'client' } as never
    expect(auth.isAuthenticated).toBe(true)
    const signedIn = await mount(ManagerCards, { props: { speedId: 'standard' } })
    await flushPromises()
    expect(signedIn.text()).toContain('Choose this manager')
    expect(signedIn.text()).not.toContain('Sign in to lock')
  })

  it('no manager at all: explains, offers "Request a quote anyway" and "Change the job"', async () => {
    recommended = { tiers: TIERS_NONE }
    await calculatorStore('large_format')
    const ManagerCards = (await import('~/components/marketing/ManagerCards.vue')).default
    const cards = await mount(ManagerCards, { props: { speedId: 'standard' } })
    await flushPromises()
    const empty = cards.find('[data-testid="managers-empty"]')
    expect(empty.exists()).toBe(true)
    expect(empty.text()).toContain('No verified manager can take this exact job yet.')
    expect(empty.find('[data-testid="managers-request-quote"]').attributes('href')).toBe('/sign-up?role=buyer')
    expect(empty.text()).toContain('Change the job')
  })

  it('none at this speed but some at another: offers that speed', async () => {
    recommended = { tiers: { ...TIERS_WITH_MANAGERS, standard: { ...TIERS_WITH_MANAGERS.standard, managers: [] }, faster: { ...TIERS_WITH_MANAGERS.faster, managers: TIERS_WITH_MANAGERS.standard.managers } } }
    await calculatorStore()
    const ManagerCards = (await import('~/components/marketing/ManagerCards.vue')).default
    const cards = await mount(ManagerCards, { props: { speedId: 'standard' } })
    await flushPromises()
    expect(cards.text()).toContain('No verified manager offers Standard for this job yet.')
    await cards.find('[data-testid="managers-try-faster"]').trigger('click')
    expect(cards.emitted('speed')?.[0]).toEqual(['faster'])
  })
})

/* ── BUG-041 / 042: hero ticket and header ──────────────────────────────── */

describe('BUG-041 / BUG-042 landing chrome', () => {
  it('OwnerChip initials skip filler words ("Your manager" → "M", not "Ym")', async () => {
    const chip = await mount(OwnerChip, { props: { name: 'Your manager', waiting: true } })
    expect(chip.find('span span').text()).toBe('M')
    const named = await mount(OwnerChip, { props: { name: 'amina wanjiru' } })
    expect(named.find('span span').text()).toBe('AW')
  })

  it('the hero ticket is a worked example, with no placeholders and no stray mark in the flow', async () => {
    const Home = (await import('~/pages/index.vue')).default
    const page = await mount(Home)
    await flushPromises()
    const text = page.text()
    expect(text).not.toContain('Your job code')
    expect(text).not.toContain('Your print job')
    expect(text).not.toMatch(/\bYm\b/)
    expect(page.find('[data-testid="ticket-code"]').text()).toMatch(/^QR-\d{8}-\d{4}$/)
    expect(page.find('[data-testid="job-ticket"]').exists()).toBe(true)
    expect(page.find('[data-testid="ticket-example"]').text()).toContain('Example job')
    // A determinate progress bar under the seven chips, not an indeterminate spinner.
    expect(page.findAll('[data-testid="stage-duration"]')).toHaveLength(7)
    const bar = page.find('[data-testid="ticket-progress"]')
    expect(bar.attributes('role')).toBe('progressbar')
    expect(bar.attributes('aria-valuenow')).toBe('80')
    expect(bar.find('div').attributes('style')).toContain('width: 80%')
    expect(text).toContain('Started 2 hours ago')
    expect(text).toContain('Remaining 30 min')
    expect(text).toContain('Waiting for you')
    // .reg-mark carries position:relative in main.css, so it must sit inside
    // an absolutely positioned wrapper, never carry `absolute` itself.
    for (const mark of page.findAll('.reg-mark')) {
      expect(mark.classes()).not.toContain('absolute')
      expect(mark.element.parentElement?.classList.contains('absolute')).toBe(true)
    }
  })

  it('the header has a Track link that shows on mobile', async () => {
    const Layout = (await import('~/layouts/default.vue')).default
    const layout = await mount(Layout, { slots: { default: () => h('p', 'body') } })
    const trackLinks = layout.findAll('header a[href="/track"]')
    const mobile = trackLinks.filter(link => !link.classes().includes('hidden'))
    expect(mobile.length).toBeGreaterThan(0)
  })
})

/* ── BUG-039: /legal and the 404 copy ───────────────────────────────────── */

describe('BUG-039 /legal and the 404 page', () => {
  it('/legal is a real page linking terms, privacy and help', async () => {
    const Legal = (await import('~/pages/[legal].vue')).default
    const page = await mount(Legal, { route: '/legal' })
    const hrefs = page.findAll('[data-testid="legal-index"] a').map(link => link.attributes('href'))
    expect(hrefs).toEqual(['/terms', '/privacy', '/help'])
  })

  it('the public 404 copy does not mention a "workspace", and links the footer pages', async () => {
    const ErrorPage = (await import('~/error.vue')).default
    const error = { statusCode: 404, statusMessage: 'Page not found' } as NuxtError
    const page = await mount(ErrorPage, { props: { error } })
    expect(page.text()).not.toMatch(/workspace/i)
    expect(page.text()).toContain('The link may be wrong, or the page may have moved.')
    const hrefs = page.findAll('[data-testid="error-footer"] a').map(link => link.attributes('href'))
    expect(hrefs).toEqual(expect.arrayContaining(['/terms', '/privacy', '/help']))
  })
})

/* ── BUG-009 / 036 / 043: sign-up and sign-in ───────────────────────────── */

const WRONG_PASSWORD = { statusCode: 400, data: { code: 'BAD_REQUEST', message: 'No active account found with the given credentials.', field_errors: {} } }
const EMAIL_TAKEN = { statusCode: 400, data: { code: 'VALIDATION_ERROR', message: 'A user with that email already exists.', field_errors: { email: ['A user with that email already exists.'] } } }

describe('BUG-009 / BUG-036 helpers', () => {
  it('accepts spaced Kenyan numbers and rejects junk', async () => {
    const mod = await authErrors()
    expect(mod?.signUpPhoneError('+254 722 000 111')).toBeNull()
    expect(mod?.signUpPhoneError('0712 345 678')).toBeNull()
    expect(mod?.signUpPhoneError('')).toBeNull()
    expect(mod?.signUpPhoneError('12345')).toMatch(/Kenyan mobile number/)
    expect(mod?.signUpPhoneError('+1 415 555 0100')).toMatch(/Kenyan mobile number/)
  })

  it('rewrites the SimpleJWT credentials message per sign-in mode', async () => {
    const mod = await authErrors()
    expect(mod?.friendlySignInError(WRONG_PASSWORD, 'email')).toBe("That email and password don't match. Check both, or reset your password.")
    expect(mod?.friendlySignInError(WRONG_PASSWORD, 'phone')).toBe("That phone number and password don't match. Check both, or reset your password.")
    expect(mod?.friendlySignInError({ statusCode: 429, data: {} }, 'email')).toMatch(/Too many attempts/)
    expect(mod?.friendlySignInError(new TypeError('Failed to fetch'), 'email')).toMatch(/reach Printy/)
    // Keeps "activation" wording so sign-in still offers the resend button.
    expect(mod?.friendlySignInError({ statusCode: 400, data: { message: 'Please verify your email address.' } }, 'email')).toMatch(/activat/)
  })

  it('puts "email already exists" on the email field in plain words', async () => {
    const mod = await authErrors()
    expect(mod?.friendlySignUpError(EMAIL_TAKEN)).toEqual({
      message: '',
      fieldErrors: { email: 'This email already has a Printy account. Sign in instead, or reset your password.' },
    })
  })
})

describe('BUG-009 / 036 / 043 auth pages', () => {
  it('sign-up accepts "+254 722 000 111" and shows a taken email next to the email box', async () => {
    const auth = useAuthStore()
    const signUp = vi.spyOn(auth, 'signUp').mockRejectedValue(EMAIL_TAKEN)
    const SignUp = (await import('~/pages/sign-up.vue')).default
    const page = await mount(SignUp, { route: '/sign-up' })
    await page.findAll('button').find(button => button.text().includes('I want to order printing'))!.trigger('click')
    await flushPromises()
    const inputs = page.findAll('form input')
    await inputs[0]!.setValue('Dup Test')
    await page.find('input[type="email"]').setValue('wanjiku.qa@example.com')
    await page.find('input[type="tel"]').setValue('+254 722 000 111')
    await page.find('input[type="password"]').setValue('Password#2026')
    await page.find('input[type="checkbox"]').setValue(true)
    await page.find('form').trigger('submit')
    await flushPromises()
    expect(page.text()).not.toContain("That phone number doesn't look right.")
    expect(signUp).toHaveBeenCalledTimes(1)
    expect(page.text()).toContain('This email already has a Printy account.')
    expect(page.text()).not.toContain('A user with that email already exists.')
  })

  it('sign-in shows plain words for a wrong password and a full-width password box', async () => {
    const auth = useAuthStore()
    vi.spyOn(auth, 'signIn').mockRejectedValue(WRONG_PASSWORD)
    const SignIn = (await import('~/pages/sign-in.vue')).default
    const page = await mount(SignIn, { route: '/sign-in' })
    const password = page.find('input[autocomplete="current-password"]')
    // BUG-043: the email box fills its label (flex column); the password box
    // sits inside a block wrapper, so it needs w-full to match.
    expect(password.classes()).toContain('w-full')
    await page.find('input[type="email"]').setValue('wanjiku.qa@example.com')
    await password.setValue('wrong-pass-1')
    await page.find('form').trigger('submit')
    await flushPromises()
    expect(page.text()).toContain("That email and password don't match.")
    expect(page.text()).not.toContain('No active account found')
  })
})

describe('P18 new quote products', () => {
  it('offers only the four remaining products and selects each one', async () => {
    const store = await calculatorStore()
    const fields = await mount((await import('~/pages/index.vue')).default)
    await flushPromises()
    const chips = fields.findAll('button').filter(b => config.products.some(p => p.label === b.text()))
    const keys = ['business_card', 'flyer', 'label_sticker', 'letterhead']
    expect(chips.map(b => b.text())).toEqual(keys.map(key => config.products.find(p => p.key === key)?.label))
    for (const [index, chip] of chips.entries()) {
      await chip.trigger('click')
      expect(store.spec?.product_type).toBe(keys[index])
    }
  })

  it.each(['booklet', 'large_format'])('does not restore %s into a new calculator', async key => {
    const store = await calculatorStore(key)
    store.$reset() // Keep local storage, as on a fresh page load.
    apiMock.mockClear()
    const page = await mount((await import('~/pages/index.vue')).default)
    await flushPromises()
    expect(store.spec?.product_type).toBe('business_card')
    expect(store.config?.products.some(p => p.key === key)).toBe(true)
    expect(page.find('[data-testid="price-unavailable"]').exists()).toBe(false)
    expect(apiMock).not.toHaveBeenCalledWith('/calculator/public-preview/', expect.objectContaining({
      body: expect.objectContaining({ product_type: key }),
    }))
  })

  it('mutes a product no printer can price and removes it from the calculator even when already selected', async () => {
    const gatedConfig = {
      ...config,
      products: config.products.map(product => product.key === 'letterhead'
        ? { ...product, available: false, muted: true, unavailable_reason: 'No printer on Printy can price this product yet.' }
        : { ...product, available: true, muted: false }),
    } as unknown as CalculatorConfig

    // A spec already in the calculator (e.g. restored from storage) is moved
    // away from the muted product instead of staying on a dead product.
    const store = useCalculatorStore()
    store.$reset()
    window.localStorage.clear()
    store.config = config as unknown as CalculatorConfig
    store.configStatus = 'ready'
    store.setProduct('letterhead')
    expect(store.spec?.product_type).toBe('letterhead')

    apiMock.mockImplementation(async (url: string, options?: { body?: { product_type?: string } }) => {
      if (url === '/calculator/config/') return gatedConfig
      if (url === '/calculator/public-preview/') return businessCardPreview()
      if (url === '/public/recommended-managers/') return recommended
      return {}
    })
    await store.loadConfig(true)
    expect(store.selectableProducts.map(p => p.key)).not.toContain('letterhead')
    expect(store.spec?.product_type).toBe('business_card')
    store.setProduct('letterhead')
    expect(store.spec?.product_type).toBe('business_card')

    apiMock.mockClear()
    const page = await mount((await import('~/pages/index.vue')).default)
    await flushPromises()
    const labels = page.findAll('button').map(button => button.text())
    expect(labels).not.toContain('Letterheads / Conqueror')
    expect(labels).toContain('Business Cards')
  })
})
