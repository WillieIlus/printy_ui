import { djangoApiBase } from '~/shared/api-upstream'
import { createApiClient, createPublicApiClient, createPublicApiNoAuthClient } from '~/shared/api'
import { getCookie } from 'h3'

export default defineNuxtPlugin(() => {
  const apiBase = import.meta.server ? djangoApiBase(useRuntimeConfig().apiUpstream) : '/api'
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
