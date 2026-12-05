/**
 * Item 1 — ".trim is not a function" at the call sites found in QA (BUG-007).
 * Each test mounts the real component with the non-string value the browser /
 * API / localStorage can actually produce.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { reactive } from 'vue'
import type { NuxtError } from '#app'

const apiMock = vi.fn()

vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock }),
}))

vi.mock('~/stores/manager', () => {
  const store = reactive({
    defaultMarkupRate: 0.5,
    marketRates: [] as unknown[],
    error: '',
    fetchProfile: vi.fn(async () => {}),
    fetchMarketRates: vi.fn(async () => {}),
    saveDefaultMarkup: vi.fn(async () => ({ ok: true })),
  })
  return { useManagerStore: () => store }
})

vi.mock('~/shared/calculator-spec', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>()
  return { ...actual, buildPublicPreviewPayload: () => ({ product: 'flyers', quantity: 100 }) }
})

const profileBundle = {
  profile: {
    displayName: 'Otieno Prints',
    businessName: 'Otieno Ltd',
    bio: '',
    areas: ['Westlands'],
    specialties: [],
    turnaroundHours: 24,
    acceptsNewJobs: true,
    verificationStatus: 'verified',
  },
}

beforeEach(() => {
  apiMock.mockReset()
})

describe('manager setup — turnaround hours (setup.vue:108)', () => {
  async function mountSetup() {
    apiMock.mockImplementation(async (_url: string, options?: { method?: string, body?: unknown }) => {
      if (options?.method === 'PATCH') return { profile: { ...profileBundle.profile, ...(options.body as object) } }
      return profileBundle
    })
    const SetupPage = (await import('~/pages/app/manager/setup.vue')).default
    const wrapper = await mountSuspended(SetupPage)
    await flushPromises()
    return wrapper
  }

  function patchBody() {
    const call = apiMock.mock.calls.find(([, options]) => options?.method === 'PATCH')
    return call?.[1]?.body as Record<string, unknown> | undefined
  }

  async function clickSave(wrapper: Awaited<ReturnType<typeof mountSetup>>) {
    const save = wrapper.findAll('button').find(button => button.text() === 'Save')
    expect(save, 'Save button').toBeTruthy()
    await save!.trigger('click')
    await flushPromises()
  }

  it('saves when the number input has produced a Number', async () => {
    const wrapper = await mountSetup()
    const input = wrapper.find('input[type="number"]')
    // happy-dom + v-model on type=number casts to Number, exactly like the browser.
    await input.setValue('48')
    await clickSave(wrapper)

    expect(wrapper.text()).not.toContain('trim is not a function')
    expect(patchBody()?.turnaroundHours).toBe(48)
    expect(wrapper.text()).toContain('Manager setup saved.')
  })

  it('sends null when the field is cleared', async () => {
    const wrapper = await mountSetup()
    await wrapper.find('input[type="number"]').setValue('')
    await clickSave(wrapper)
    expect(patchBody()?.turnaroundHours).toBeNull()
  })
})

describe('ManagerCards — null display_name', () => {
  it('renders and emits lock without throwing', async () => {
    apiMock.mockResolvedValue({
      tiers: {
        standard: {
          turnaround_hours: 24,
          managers: [
            { public_id: 'mgr-1', display_name: null, recommended: true, price: { total: 1500, currency: 'KES' } },
            { public_id: 'mgr-2', display_name: '  Amina  Wanjiru ', price: null },
          ],
        },
      },
    })
    const ManagerCards = (await import('~/components/marketing/ManagerCards.vue')).default
    const wrapper = await mountSuspended(ManagerCards, { props: { speedId: 'standard' } })
    await flushPromises()

    expect(wrapper.text()).toContain('Verified manager')
    expect(wrapper.text()).toContain('AW')

    const lockButtons = wrapper.findAll('button')
    expect(lockButtons.length).toBeGreaterThan(0)
    await lockButtons[0]!.trigger('click')
    const emitted = wrapper.emitted('lock')?.[0]?.[0] as { publicId: string, name: string, firstName: string }
    expect(emitted.publicId).toBe('mgr-1')
    expect(emitted.name).toBe('Verified manager')
    expect(emitted.firstName).toBe('Verified')
  })
})

describe('error page — non-string messages (error.vue:15-17)', () => {
  it('does not throw when statusMessage is not a string', async () => {
    const ErrorPage = (await import('~/error.vue')).default
    const error = { statusCode: 500, statusMessage: 503, message: 'Upstream failed.' } as unknown as NuxtError
    const wrapper = await mountSuspended(ErrorPage, { props: { error } })
    expect(wrapper.text()).toContain('Error 500')
  })
})
