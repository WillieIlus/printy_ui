import { resolveGuestRedirect } from '~/shared/guest-redirect'

export default defineNuxtRouteMiddleware(async (to) => {
  const auth = useAuthStore()
  await auth.initializeForRoute()
  if (auth.pending) return
  const redirect = resolveGuestRedirect({
    isAuthenticated: auth.isAuthenticated,
    homeRoute: auth.homeRoute,
    dashboardRole: auth.dashboardRole,
    redirect: typeof to.query.redirect === 'string' ? to.query.redirect : null,
  })
  if (redirect) {
    return navigateTo(redirect)
  }
})
