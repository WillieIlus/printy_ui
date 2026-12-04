import { API } from '~/shared/api-paths'
import { normalizeKenyanPhone } from '~/shared/phone'

export type SignUpRole = 'buyer' | 'manager' | 'printer'

export interface SignUpFields {
  name: string
  email: string
  password: string
  phone: string
  organisation: string
}

/**
 * Build the registration payload for the chosen sign-up role.
 *
 * Printer sign-up must NOT include a `role` field: it posts to
 * `/auth/register/production/`, which always creates a client-role account
 * (the production role is granted later, when the printer creates their
 * shop) and rejects any role value with a 400.
 */
export function buildSignUpPayload(role: SignUpRole, fields: SignUpFields) {
  const base = {
    name: fields.name.trim(),
    email: fields.email.trim().toLowerCase(),
    password: fields.password,
    phone: normalizeKenyanPhone(fields.phone),
  }
  const organisation = fields.organisation.trim()
  if (role === 'printer') {
    return organisation ? { ...base, shop_name: organisation } : { ...base }
  }
  return {
    ...base,
    role: role === 'buyer' ? ('client' as const) : ('partner' as const),
  }
}

/** Registration endpoint for the chosen sign-up role. */
export function signUpPath(role: SignUpRole): string {
  return role === 'printer' ? API.auth.registerProduction : API.auth.register
}

/** Where each role lands after activating and signing in. */
export function signInHrefFor(role: SignUpRole): string {
  return role === 'printer' ? '/sign-in?redirect=/app/printer/shop' : '/sign-in'
}

/**
 * Remember the chosen sign-up role in localStorage so the email-confirmation
 * → sign-in detour still lands printer applicants on their shop setup, even
 * when the sign-in link carries no ?redirect=. Cleared once the shop exists.
 */
const SIGNUP_ROLE_KEY = 'printy_signup_role'

export function rememberSignupRole(role: SignUpRole): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(SIGNUP_ROLE_KEY, role)
  } catch {
    // Storage unavailable (private mode) — the plain flow still works.
  }
}

export function peekSignupRole(): SignUpRole | null {
  if (typeof window === 'undefined') return null
  try {
    const value = window.localStorage.getItem(SIGNUP_ROLE_KEY)
    return value === 'buyer' || value === 'manager' || value === 'printer' ? value : null
  } catch {
    return null
  }
}

export function clearSignupRole(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(SIGNUP_ROLE_KEY)
    window.localStorage.removeItem(SIGNUP_DETAILS_KEY)
  } catch {
    // Ignore.
  }
}

/**
 * Optional details typed during printer sign-up (shop name, phone). They
 * pre-fill the create-shop form so the second screen needs almost no typing.
 */
const SIGNUP_DETAILS_KEY = 'printy_signup_details'

export interface SignupDetails {
  organisation?: string
  phone?: string
}

export function rememberSignupDetails(details: SignupDetails): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(SIGNUP_DETAILS_KEY, JSON.stringify(details))
  } catch {
    // Storage unavailable — the forms still work empty.
  }
}

export function peekSignupDetails(): SignupDetails | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(SIGNUP_DETAILS_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as SignupDetails
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}
