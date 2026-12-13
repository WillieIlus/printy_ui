import { protoHomeRoute, protoRoleFor } from '~/shared/workspace'

/**
 * QA BUG-037: /app returned 404 for every signed-in user. It now sends each
 * account to its own desk (the active role's home), and signed-out visitors
 * to sign-in with a way back here. A named middleware file, so Nuxt keeps the
 * app context across the await (an inline async page middleware lost it and
 * the server answered 500).
 */
export default defineNuxtRouteMiddleware(async () => {
  const auth = useAuthStore()
  await auth.initializeForRoute()
  if (auth.pending) return
  if (!auth.isAuthenticated) return navigateTo(auth.expired ? '/sign-in?redirect=%2Fapp&expired=1' : '/sign-in?redirect=%2Fapp', { redirectCode: 302 })
  return navigateTo(protoHomeRoute(protoRoleFor(auth.dashboardRole)), { redirectCode: 302 })
})
