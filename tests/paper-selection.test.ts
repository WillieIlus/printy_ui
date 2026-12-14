/**
 * A price is only requested after a real paper is chosen. Fresh specs start on
 * Standard (or the first allowed paper for products with no tier mapping).
 */
import { describe, expect, it } from 'vitest'
import config from './fixtures/calculator-config.json'
import { defaultPaperPatch, paperSelectionMissing } from '~/constants/design/calculator-tiers'
import type { CalculatorConfig, CalculatorProductConfig } from '~/shared/calculator-config'
import type { CalculatorSpec } from '~/shared/calculator-spec'

const typedConfig = config as unknown as CalculatorConfig
const product = (key: string) => typedConfig.products.find(item => item.key === key) as CalculatorProductConfig

describe('paper selection before pricing', () => {
  it('defaults business cards to the Standard paper (matt 250)', () => {
    expect(defaultPaperPatch(product('business_card'), typedConfig)).toMatchObject({
      requested_paper_category: 'matt',
      requested_gsm: 250,
    })
  })

  it('defaults products without a tier mapping to their first allowed paper', () => {
    expect(defaultPaperPatch(product('letterhead'), typedConfig)).toEqual({
      requested_paper_category: 'bond',
    })
  })

  it('reports a missing paper and accepts a chosen one', () => {
    const noPaper = { product_type: 'business_card', quantity: 100 } as CalculatorSpec
    expect(paperSelectionMissing(product('business_card'), noPaper)).toBe('requested_paper_category')
    const withPaper = { ...noPaper, requested_paper_category: 'matt' } as CalculatorSpec
    expect(paperSelectionMissing(product('business_card'), withPaper)).toBeNull()
  })

  it('requires a cover paper for a booklet', () => {
    const noCover = { product_type: 'booklet', quantity: 100 } as CalculatorSpec
    expect(paperSelectionMissing(product('booklet'), noCover)).toBe('requested_cover_paper_category')
  })
})
