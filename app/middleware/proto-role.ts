import { dashboardForProto, protoHomeRoute, protoRoleFor, type ProtoRole } from '~/shared/workspace'

/**
 * Printer onboarding pages stay reachable for signed-in accounts that don't
 * hold the printer role yet: creating the first shop (which is what grants
 * the role) happens on these very pages.
 */
const PRINTER_ONBOARDING_PATHS = new Set(['/app/printer/shop', '/app/printer/rates', '/app/printer/setup'])

export default defineNuxtRouteMiddleware(async (to) => {
  const auth = useAuthStore()

  await auth.initializeForRoute()
  if (auth.pending) return

  if (!auth.isAuthenticated) {
    return navigateTo({ path: '/sign-in', query: { redirect: to.fullPath, expired: auth.expired ? '1' : undefined } })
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
      return navigateTo({ path: protoHomeRoute(protoRoleFor(auth.dashboardRole)), query: { wrongDesk: requested } }, { redirectCode: 302 })
    }
    const workflow = useWorkflowStore()
    workflow.setRole(requested)
  }
})