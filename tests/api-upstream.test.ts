import { describe, expect, it } from 'vitest'
import { djangoApiBase, djangoProxyTarget } from '~/shared/api-upstream'

describe('same-origin session proxy', () => {
  const base = djangoApiBase('https://staging.example/api/', false)
  it('keeps SSR and browser requests on the configured API including query and trailing slash', () => {
    expect(djangoProxyTarget(base, '/api/auth/me/?a=x%20y&b=1')).toBe(`${base}/auth/me/?a=x%20y&b=1`)
    expect(djangoProxyTarget(base, '/api/auth/token/refresh/')).toBe(`${base}/auth/token/refresh/`)
  })
  it.each(['http://example.org/api', 'https://example.org/', 'https://example.org/api?override', '/api'])('rejects an invalid production upstream: %s', (url) => {
    expect(() => djangoApiBase(url, false)).toThrow()
  })
  it.each(['//example.org/api', '/api/../admin', '/api/%2e%2e/admin', '/api/\\admin'])('rejects paths outside the proxy: %s', path => {
    expect(() => djangoProxyTarget(base, path)).toThrow()
  })
})
