import { browserApiBase, djangoApiBase } from '~/shared/api-upstream'
import { createApiClient, createPublicApiClient, createPublicApiNoAuthClient } from '~/shared/api'
import { getCookie } from 'h3'

export default defineNuxtPlugin(() => {
  const config = useRuntimeConfig()
  // SSR talks to the private upstream. The browser uses the public API base:
  // in dev this is the same-origin /api proxy; in the static production build
  // it is https://api.printy.ke/api (the Nitro proxy does not exist there).
  const apiBase = import.meta.server
    ? djangoApiBase(config.apiUpstream)
    : browserApiBase(String(config.public.apiBaseUrl || '/api'))
  // Request-scoped closure, never stored in Pinia or serialized to the page.
  let accessCookie: string | undefined
  if (import.meta.server) {
    const event = useRequestEvent()
    const access = event && getCookie(event, '__Host-printy-access')
    if (access) accessCookie = `__Host-printy-access=${encodeURIComponent(access)}`
  }

  return {
    provide: {
      api: createApiClient(apiBase, accessCookie),
      publicApi: createPublicApiClient(apiBase),
      publicApiNoAuth: createPublicApiNoAuthClient(apiBase),
    },
  }
})
