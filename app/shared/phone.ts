/** One Kenyan phone normalizer for forms that submit to the API. */
export function normalizeKenyanPhone(value: unknown): string {
  const raw = String(value ?? '').trim()
  if (!raw) return ''
  const digits = raw.replace(/\D/g, '')
  if (digits.length === 10 && digits.startsWith('0')) return `254${digits.slice(1)}`
  if (digits.length === 9 && /^[17]/.test(digits)) return `254${digits}`
  if (digits.length === 12 && digits.startsWith('254')) return digits
  return raw
}

export function isValidKenyanPhone(value: unknown): boolean {
  const normalized = normalizeKenyanPhone(value)
  return /^254[17]\d{8}$/.test(normalized)
}
