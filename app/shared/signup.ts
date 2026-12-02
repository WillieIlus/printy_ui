import { API } from '~/shared/api-paths'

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
    email: fields.email.trim(),
    password: fields.password,
    phone: fields.phone.trim(),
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
