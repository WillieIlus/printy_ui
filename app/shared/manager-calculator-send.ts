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

/* ── Send-to-your-client sheet: speed price + markup ─────────────────────── */

/**
 * Markup on the speed card price, in whole KES. A percentage is taken of the
 * speed price, rounded half up exactly as the server rounds it, so the live
 * line in the sheet and the saved quote agree.
 */
export function sheetMarkupAmount(speedPrice: number, mode: 'percent' | 'fixed', value: number): number {
  if (!Number.isFinite(speedPrice) || !Number.isFinite(value) || value < 0) return 0
  if (mode === 'fixed') return Math.round(value)
  return Math.round(Number(((speedPrice * value) / 100).toFixed(6)))
}

/** What the client pays: the speed card price plus the markup, in whole KES. */
export function sheetClientTotal(speedPrice: number, markupAmount: number): number {
  return Math.round(speedPrice) + Math.round(markupAmount)
}

export interface SheetDetails {
  name: string
  email: string
  phone: string
  readyBy: string
  markupValue: string
  markupMode: 'percent' | 'fixed'
}

/** Field errors for the send sheet, keyed by field. Empty when it can be sent. */
export function validateSheetDetails(details: SheetDetails, now: Date = new Date()): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!details.name.trim()) errors.name = 'Enter the client\'s name.'
  const email = details.email.trim()
  const phone = details.phone.trim()
  if (phone && !normalizeKenyanPhone(phone)) {
    errors.phone = 'Enter a valid Kenyan phone number, for example 0712 345 678.'
  }
  if (email && !EMAIL_RE.test(email)) {
    errors.email = 'That email doesn\'t look right — check for typos.'
  }
  if (!phone && !email) {
    errors.email = 'Enter the client\'s email, or a phone number.'
  }
  const readyError = validateReadyBy(details.readyBy, now)
  if (readyError) errors.readyBy = readyError
  const markup = Number(details.markupValue || 0)
  if (!Number.isFinite(markup) || markup < 0) {
    errors.markup = details.markupMode === 'percent' ? 'Enter your margin as a percentage.' : 'Enter your margin in KSh.'
  }
  return errors
}
