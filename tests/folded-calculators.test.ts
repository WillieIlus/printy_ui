import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import config from './fixtures/calculator-config.json'

mockNuxtImport('useRoute', () => () => ({ query: {}, params: {}, path: '/app/buyer/new', fullPath: '/app/buyer/new', hash: '', meta: {} }))

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

beforeEach(() => {
  apiMock.mockReset()
  apiMock.mockImplementation(async (url: string) => {
    if (url === '/calculator/config/') return config
    if (url === '/calculator/public-preview/') return { can_calculate: true, total: '893', market_range: { median: 893 }, speed_options: [] }
    if (url === '/intake/recommended-managers/') return { results: [] }
    return {}
  })
})

describe('calculator folds', () => {
  it('folds the buyer new-quote calculator closed by default, with a useful summary', async () => {
    const Page = (await import('~/pages/app/buyer/new.vue')).default
    const wrapper = await mountSuspended(Page)
    await flushPromises()
    const fold = wrapper.find('[data-testid="buyer-calculator-fold"]')
    expect(fold.exists()).toBe(true)
    expect(fold.attributes('open')).toBeUndefined()
    expect(fold.text()).toContain('Calculator')
    expect(fold.text()).toContain('Business Cards')
    expect(fold.text()).toContain('tap to change product, paper or quantity')
  })

  it('folds the manager dashboard calculator and keeps the quote action wired to open it', () => {
    const source = readFileSync(resolve(process.cwd(), 'app/pages/app/manager/index.vue'), 'utf8')
    expect(source).toContain('data-testid="manager-calculator-fold"')
    expect(source).toContain('@click="openCalculator"')
    expect(source).toContain('route.hash === \'#manager-calculator\'')
  })
})
