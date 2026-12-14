import type { DashboardRole } from '~/shared/types'
import { resolvePostAuthRedirect } from '~/shared/buyer-entry'

export interface GuestRedirectAuthState {
  isAuthenticated: boolean
  homeRoute: string
  dashboardRole?: DashboardRole
  redirect?: string | null
}

const GUEST_ONLY_PATHS = new Set(['/sign-in', '/sign-up'])

function isGuestLoop(target: string): boolean {
  const path = (target.split(/[?#]/)[0] || '').replace(/\/+$/, '')
  return GUEST_ONLY_PATHS.has(path)
}

/**
 * Decision behind the `guest` middleware: an already-authenticated user hitting a
 * guest-only page (sign-in / sign-up) is sent on to the safe `?redirect=` target
 * when one was supplied, otherwise to their role dashboard. A redirect back to a
 * guest-only page is ignored so the middleware can never loop. Anyone else
 * passes through untouched. Kept as a pure function so the redirect behaviour is
 * unit-testable without a Nuxt route/middleware harness.
 */
export function resolveGuestRedirect(auth: GuestRedirectAuthState): string | null {
  if (!auth.isAuthenticated) {
    return null
  }
  const target = auth.redirect
  if (!target || isGuestLoop(target)) {
    return auth.homeRoute
  }
  if (auth.dashboardRole) {
    return resolvePostAuthRedirect({ redirect: target, dashboardRole: auth.dashboardRole })
  }
  if (!target.startsWith('/') || target.startsWith('//') || target.includes('\\')) {
    return auth.homeRoute
  }
  return target
}
