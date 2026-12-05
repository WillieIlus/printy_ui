import { readAuthCookie } from '~/shared/auth-cookies'

export default defineNuxtRouteMiddleware(async () => {
  if (!import.meta.client) {
    return
  }
  if (!readAuthCookie('printy_access_token') && !readAuthCookie('printy_refresh_token')) {
    return
  }
  const auth = useAuthStore()
  // initialize() is single-flight, so this joins (not races) the auth-init
  // plugin and proto-role when they boot at the same time.
  await auth.initialize(true)
})
