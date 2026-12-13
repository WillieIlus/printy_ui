export default defineNuxtRouteMiddleware(async (to) => {
  const auth = useAuthStore()

  await auth.initializeForRoute()
  if (auth.pending) return

  if (!auth.isAuthenticated) {
    return navigateTo({ path: '/sign-in', query: { redirect: to.fullPath, expired: auth.expired ? '1' : undefined } })
  }

  auth.syncRouteRole(to.path)
})