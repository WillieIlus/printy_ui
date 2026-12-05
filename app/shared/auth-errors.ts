/**
 * Friendly sign-in / sign-up messages (QA BUG-036, BUG-009).
 *
 * The API answers a wrong password with SimpleJWT's "No active account found
 * with the given credentials." and a taken email with "A user with that email
 * already exists." Both are accurate, but not words a buyer uses, and the
 * sign-up one appeared under the form instead of next to the email box.
 */
import { getApiErrorDetail, getApiErrorField, getApiErrorPayload } from '~/shared/api'
import { normalizeMpesaPhone } from '~/shared/quote-flow'

export type SignInMode = 'email' | 'phone'

function statusOf(error: unknown): number | null {
  if (!error || typeof error !== 'object') return null
  const record = error as { statusCode?: unknown, status?: unknown, response?: { status?: unknown } }
  for (const value of [record.statusCode, record.status, record.response?.status]) {
    if (typeof value === 'number' && value > 0) return value
  }
  return null
}

/** True for a request that never got an HTTP answer (offline, DNS, CORS). */
function isNetworkError(error: unknown): boolean {
  if (statusOf(error) !== null || getApiErrorPayload(error)) return false
  const message = error instanceof Error ? error.message : String(error ?? '')
  return /fetch|network|failed to|load failed|ECONN/i.test(message)
}

const NETWORK = "We couldn't reach Printy. Check your internet connection and try again."
const TOO_MANY = 'Too many attempts. Wait a minute, then try again.'

/** One message for a failed sign-in. Keeps "verify/activate" wording so the
 *  resend-activation helper still appears. */
export function friendlySignInError(error: unknown, mode: SignInMode): string {
  if (isNetworkError(error)) return NETWORK
  const status = statusOf(error)
  if (status === 429) return TOO_MANY
  if (status !== null && status >= 500) return 'Printy is having trouble right now. Try again in a minute.'
  const detail = getApiErrorDetail(error) || ''
  if (/verif|activat|confirm/i.test(detail)) {
    return 'Your email is not confirmed yet. Tap the activation link we sent you, or send it again below.'
  }
  if (/no active account|credentials|invalid|incorrect|unable to log in/i.test(detail) || status === 400 || status === 401) {
    return mode === 'phone'
      ? "That phone number and password don't match. Check both, or reset your password."
      : "That email and password don't match. Check both, or reset your password."
  }
  return detail || 'Could not sign in. Check your details and try again.'
}

export interface SignUpErrorView {
  /** Message for under the form; empty when every problem has a field. */
  message: string
  fieldErrors: Record<string, string>
}

/** Map a failed registration onto the form's fields with plain wording. */
export function friendlySignUpError(error: unknown): SignUpErrorView {
  if (isNetworkError(error)) return { message: NETWORK, fieldErrors: {} }
  const status = statusOf(error)
  if (status === 429) return { message: TOO_MANY, fieldErrors: {} }
  if (status !== null && status >= 500) {
    return { message: 'Printy is having trouble right now. Try again in a minute.', fieldErrors: {} }
  }

  const fieldErrors: Record<string, string> = {}
  const email = getApiErrorField(error, 'email')
  if (email) {
    fieldErrors.email = /already|exists|taken|in use/i.test(email)
      ? 'This email already has a Printy account. Sign in instead, or reset your password.'
      : "That email doesn't look right — check for typos."
  }
  const phone = getApiErrorField(error, 'phone')
  if (phone) {
    fieldErrors.phone = /already|exists|linked|in use/i.test(phone)
      ? 'This phone number is already linked to another account.'
      : 'Enter a Kenyan mobile number, like 0712 345 678.'
  }
  const password = getApiErrorField(error, 'password')
  if (password) fieldErrors.password = password
  const name = getApiErrorField(error, 'name')
  if (name) fieldErrors.name = name
  const shop = getApiErrorField(error, 'shop_name')
  if (shop) fieldErrors.organisation = shop

  if (Object.keys(fieldErrors).length) return { message: '', fieldErrors }
  return {
    message: getApiErrorDetail(error) || 'We could not create your account. Check your details and try again.',
    fieldErrors,
  }
}

/**
 * QA BUG-009: the old check `/^[0-9+\s-]{7,15}$/` counted spaces, so a
 * correctly spaced "+254 722 000 111" (16 characters) was rejected. Validate
 * the digits with the same Kenyan rule the API applies (normalize_phone →
 * normalize_mpesa_phone). Empty is fine: phone is optional.
 */
export function signUpPhoneError(raw: unknown): string | null {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (!value) return null
  return normalizeMpesaPhone(value) ? null : 'Enter a Kenyan mobile number, like 0712 345 678.'
}
