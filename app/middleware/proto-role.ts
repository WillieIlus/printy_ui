import { dashboardForProto, protoHomeRoute, protoRoleFor, type ProtoRole } from '~/shared/workspace'

/**
 * Printer onboarding pages stay reachable for signed-in accounts that don't
 * hold the printer role yet: creating the first shop (which is what grants
 * the role) happens on these very pages.
 */
const PRINTER_ONBOARDING_PATHS = new Set(['/app/printer/shop', '/app/printer/rates', '/app/printer/setup'])

export default defineNuxtRouteMiddleware(async (to) => {
  const auth = useAuthStore()

  await auth.initialize(true)

  if (!auth.isAuthenticated) {
    // A hard refresh can reach SSR with a valid refresh cookie while the
    // access-token rotation only happens in the browser. Do not redirect the
    // document to /sign-in before the client has had a chance to refresh;
    // otherwise the URL stays /app/... but the buyer/printer sees sign-in.
    if (!import.meta.client) {
      const access = useCookie<string | null>('printy_access_token')
      const refresh = useCookie<string | null>('printy_refresh_token')
      if (access.value || refresh.value) return
    }
    return navigateTo(`/sign-in?redirect=${encodeURIComponent(to.fullPath)}`)
  }

  let requested: ProtoRole | null = null
  if (to.path.startsWith('/app/admin')) requested = 'admin'
  if (to.path.startsWith('/app/printer')) requested = 'printer'
  if (to.path.startsWith('/app/manager')) requested = 'manager'
  if (to.path.startsWith('/app/buyer')) requested = 'buyer'

  if (requested) {
    const dashboardRole = dashboardForProto(requested)
    if (!auth.setActiveRole(dashboardRole)) {
      if (requested === 'printer' && PRINTER_ONBOARDING_PATHS.has(to.path)) {
        return
      }
      return navigateTo(protoHomeRoute(protoRoleFor(auth.dashboardRole)), { redirectCode: 302 })
    }
    const workflow = useWorkflowStore()
    workflow.setRole(requested)
  }
})