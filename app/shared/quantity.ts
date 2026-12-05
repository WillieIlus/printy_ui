import { safeTrim } from '~/shared/text'

/**
 * Bounds for the buyer calculator quantity box.
 *
 * MAX is a UI guard only. printy_api accepts and prices any integer (it priced
 * 199,999,999,999 business cards) and only rejects values from 1e21 up, as
 * "not an integer". The real limit belongs in the backend; see results.txt
 * BACKEND FOLLOW-UP for item 5.
 */
export const MIN_CALCULATOR_QUANTITY = 1
export const MAX_CALCULATOR_QUANTITY = 1_000_000

export type QuantityCheck =
  | { ok: true, value: number }
  | { ok: false, reason: 'empty' | 'not_whole' | 'too_small' | 'too_large', message: string }

const formatted = (value: number) => value.toLocaleString('en-KE')

/** Validate what the user typed. Empty is its own (non-error) state while typing. */
export function checkQuantityInput(raw: unknown): QuantityCheck {
  const text = safeTrim(raw).replace(/[\s,]/g, '')
  if (!text) {
    return { ok: false, reason: 'empty', message: 'Enter how many pieces you need.' }
  }
  const value = Number(text)
  if (!Number.isFinite(value) || !Number.isInteger(value)) {
    // Very long digit strings overflow to Infinity or to exponent form;
    // they are always too large.
    if (/^\d+$/.test(text)) {
      return { ok: false, reason: 'too_large', message: `Printy can price up to ${formatted(MAX_CALCULATOR_QUANTITY)} pieces. For bigger runs, request a quote.` }
    }
    return { ok: false, reason: 'not_whole', message: 'Enter a whole number of pieces.' }
  }
  if (value < MIN_CALCULATOR_QUANTITY) {
    return { ok: false, reason: 'too_small', message: 'Enter at least 1 piece.' }
  }
  if (value > MAX_CALCULATOR_QUANTITY) {
    return { ok: false, reason: 'too_large', message: `Printy can price up to ${formatted(MAX_CALCULATOR_QUANTITY)} pieces. For bigger runs, request a quote.` }
  }
  return { ok: true, value }
}
