import { djangoApiBase, djangoProxyTarget } from '../../app/shared/api-upstream'

// Use the same private runtime setting as SSR, not a production URL baked into
// a staging build. H3 preserves separate Set-Cookie headers, including logout.
export default defineEventHandler((event) => {
  const base = djangoApiBase(useRuntimeConfig(event).apiUpstream)
  let target: string
  try {
    target = djangoProxyTarget(base, event.path)
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid API path' })
  }
  return proxyRequest(event, target, {
    fetchOptions: { redirect: 'error' },
    onResponse(event) {
      setResponseHeader(event, 'Cache-Control', 'private, no-store')
    },
  })
})
