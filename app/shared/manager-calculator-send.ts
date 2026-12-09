/**
 * Manager desk calculator -> "Send to client" (law 45-48): pure helpers for
 * contact validation/normalization to Kenyan formats and share links.
 * Pricing itself is always server-side; nothing here computes a price.
 */

export type SendContact =
  | { kind: 'phone'; normalized: string; error: '' }
  | { kind: 'email'; normalized: string; error: '' }
  | { kind: 'invalid'; normalized: ''; error: string }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Normalize a Kenyan phone to 254XXXXXXXXX, or return null when invalid. */
export function normalizeKenyanPhone(value: string): string | null {
  const digits = String(value || '').replace(/[\s()-]/g, '').replace(/^\+/, '')
  if (/^254[17]\d{8}$/.test(digits)) return digits
  if (/^0[17]\d{8}$/.test(digits)) return `254${digits.slice(1)}`
  if (/^[17]\d{8}$/.test(digits)) return `254${digits}`
  return null
}

/** One contact field: a Kenyan phone number or an email address. */
export function validateSendContact(value: string): SendContact {
  const trimmed = String(value || '').trim()
  if (!trimmed) {
    return { kind: 'invalid', normalized: '', error: 'Enter the client\'s phone number or email address.' }
  }
  if (trimmed.includes('@')) {
    return EMAIL_RE.test(trimmed)
      ? { kind: 'email', normalized: trimmed.toLowerCase(), error: '' }
      : { kind: 'invalid', normalized: '', error: 'That email doesn\'t look right — check for typos.' }
  }
  const phone = normalizeKenyanPhone(trimmed)
  return phone
    ? { kind: 'phone', normalized: phone, error: '' }
    : { kind: 'invalid', normalized: '', error: 'Enter a valid Kenyan phone number, for example 0712 345 678.' }
}

/** Ready-by must be a future date/time. `value` is a datetime-local string. */
export function validateReadyBy(value: string, now: Date = new Date()): string {
  if (!String(value || '').trim()) return 'Choose a ready-by date and time.'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return 'Choose a valid ready-by date and time.'
  if (parsed.getTime() <= now.getTime()) return 'Ready-by must be in the future.'
  return ''
}

/** WhatsApp share URL with the ready-made message prefilled. */
export function whatsappShareUrl(phoneNormalized: string, message: string): string {
  const digits = String(phoneNormalized || '').replace(/\D/g, '')
  const base = digits ? `https://wa.me/${digits}` : 'https://wa.me/'
  return `${base}?text=${encodeURIComponent(message)}`
}
