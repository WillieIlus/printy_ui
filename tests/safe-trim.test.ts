import { describe, expect, it } from 'vitest'
import { parseOptionalNumber, safeTrim } from '~/shared/text'
import { optionLabel } from '~/shared/calculator-config'

describe('safeTrim', () => {
  it('trims strings', () => {
    expect(safeTrim('  Westlands  ')).toBe('Westlands')
    expect(safeTrim('')).toBe('')
  })

  it('accepts numbers (v-model on <input type="number"> yields a Number)', () => {
    expect(safeTrim(300)).toBe('300')
    expect(safeTrim(0)).toBe('0')
    expect(safeTrim(-5)).toBe('-5')
  })

  it('returns an empty string for null, undefined, NaN, objects and booleans', () => {
    expect(safeTrim(null)).toBe('')
    expect(safeTrim(undefined)).toBe('')
    expect(safeTrim(Number.NaN)).toBe('')
    expect(safeTrim(Number.POSITIVE_INFINITY)).toBe('')
    expect(safeTrim({ toString: () => 'x' })).toBe('')
    expect(safeTrim(['a'])).toBe('')
    expect(safeTrim(true)).toBe('')
  })
})

describe('parseOptionalNumber', () => {
  it('turns empty values into null', () => {
    expect(parseOptionalNumber('')).toBeNull()
    expect(parseOptionalNumber('   ')).toBeNull()
    expect(parseOptionalNumber(null)).toBeNull()
    expect(parseOptionalNumber(undefined)).toBeNull()
  })

  it('accepts both the string and the number a number input can produce', () => {
    expect(parseOptionalNumber('48')).toBe(48)
    expect(parseOptionalNumber(' 300 ')).toBe(300)
    expect(parseOptionalNumber(48)).toBe(48)
    expect(parseOptionalNumber('1e3')).toBe(1000)
  })

  it('turns invalid values into null', () => {
    expect(parseOptionalNumber('abc')).toBeNull()
    expect(parseOptionalNumber(Number.NaN)).toBeNull()
    expect(parseOptionalNumber({})).toBeNull()
    expect(parseOptionalNumber('12abc')).toBeNull()
  })
})

describe('optionLabel (shared/calculator-config.ts:99)', () => {
  it('does not throw on a numeric label', () => {
    // Quantity chips come back from the config API as numbers.
    expect(optionLabel({ value: 500, label: 500 as unknown as string })).toBe('500')
  })

  it('falls back to the option value when the label is null', () => {
    expect(optionLabel({ value: 'a5', label: null as unknown as string })).toBe('a5')
  })
})
