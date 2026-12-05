/**
 * Small, total text helpers for values that are *supposed* to be strings but
 * are not always: `v-model` on `<input type="number">` yields a Number,
 * API fields can be null, and localStorage holds whatever an older build wrote.
 *
 * `value.trim()` on any of those throws ("P.value.trim is not a function" in
 * the minified build), so trim through these helpers instead.
 */

/** Trimmed string for strings and finite numbers; '' for everything else. */
export function safeTrim(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : ''
  if (typeof value === 'bigint') return String(value)
  return ''
}

/**
 * Optional numeric field: empty or invalid -> null, otherwise the Number.
 * Accepts both the string a text input gives and the Number a number input
 * gives. "12abc" is invalid (Number() semantics, not parseFloat()).
 */
export function parseOptionalNumber(value: unknown): number | null {
  const text = safeTrim(value)
  if (!text) return null
  const parsed = Number(text)
  return Number.isFinite(parsed) ? parsed : null
}
