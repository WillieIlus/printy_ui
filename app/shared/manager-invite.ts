/**
 * Manager recruitment link.
 *
 * One canonical URL (/join/manager) that can be sent on WhatsApp or shared on
 * socials, the email-first handoff into the existing sign-up form, and the
 * prefilled WhatsApp message. Pure helpers so the page, the share card and the
 * tests all agree on the same strings.
 */

export const MANAGER_JOIN_PATH = '/join/manager'

/** Short, human message that accompanies the link when it is forwarded. */
export const MANAGER_SHARE_MESSAGE =
  'Printy is onboarding print managers. We give you clients. You send one clear quote, coordinate production and get paid. Sign up free with your email:'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim())
}

/** Canonical join URL, without a trailing slash on the origin or a double slash in the path. */
export function managerJoinUrl(siteUrl: string): string {
  return `${siteUrl.trim().replace(/\/+$/, '')}${MANAGER_JOIN_PATH}`
}

/** "printy.ke/join/manager" - the link as it is printed on the share card. */
export function managerJoinDisplayUrl(url: string): string {
  return url.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '')
}

/**
 * Email-first handoff into the existing manager sign-up: the role step is
 * skipped and the email the manager typed is already filled in.
 */
export function managerSignupHref(email = ''): string {
  const value = email.trim()
  const base = '/sign-up?role=manager'
  return value ? `${base}&email=${encodeURIComponent(value)}` : base
}

/** WhatsApp "share to any chat" link, with the invite message and URL prefilled. */
export function managerWhatsAppShareUrl(url: string, message: string = MANAGER_SHARE_MESSAGE): string {
  return `https://wa.me/?text=${encodeURIComponent(`${message}\n\n${url}`)}`
}
