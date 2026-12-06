/**
 * Auth cookie access that works the same during SSR and in the browser.
 *
 * Before: the auth store read the refresh token with a document.cookie helper
 * that returned null on the server. A hard refresh with an expired access
 * token therefore failed the server-side refresh, cleared the session and
 * bounced the user to /sign-in even though the refresh token was valid
 * (QA BUG-008).
 *
 * Server rules:
 *  - reads come from the incoming request's Cookie header;
 *  - writes are remembered for the rest of the request (so the retry after a
 *    refresh sends the NEW access token), and are sent to the browser as
 *    Set-Cookie. That matters because the API rotates refresh tokens and
 *    blacklists the old one: if the server refreshes and does not forward the
 *    new pair, the browser is left holding a dead token.
 */

import { setCookie as setResponseCookie } from 'h3'

export type AuthCookieName = 'printy_access_token' | 'printy_refresh_token' | 'printy_remember_me' | 'printy_active_role'

export interface AuthCookieBackend {
  read(name: string): string | null
  write(name: string, value: string | null, maxAge?: number): void
}

function parseCookieHeader(header: unknown, name: string): string | null {
  if (typeof header !== 'string' || !header) return null
  const prefix = `${encodeURIComponent(name)}=`
  const row = header.split(/;\s*/).find(part => part.startsWith(prefix))
  if (!row) return null
  try {
    return decodeURIComponent(row.slice(prefix.length))
  } catch {
    return row.slice(prefix.length)
  }
}

export const documentCookieBackend: AuthCookieBackend = {
  read(name) {
    if (typeof document === 'undefined') return null
    return parseCookieHeader(document.cookie, name)
  },
  write(name, value, maxAge) {
    if (typeof document === 'undefined') return
    const encodedName = encodeURIComponent(name)
    if (value === null) {
      document.cookie = `${encodedName}=; Max-Age=0; Path=/; SameSite=Lax`
      return
    }
    const maxAgePart = typeof maxAge === 'number' ? `; Max-Age=${maxAge}` : ''
    document.cookie = `${encodedName}=${encodeURIComponent(value)}; Path=/; SameSite=Lax${maxAgePart}`
  },
}

/**
 * Cookie backend for one SSR request: reads the request header, keeps writes
 * visible to later reads, and hands every write to `emit` (Set-Cookie).
 */
export function createRequestCookieBackend(
  cookieHeader: string | null | undefined,
  emit: (name: string, value: string | null, maxAge?: number) => void,
): AuthCookieBackend {
  const written = new Map<string, string | null>()
  return {
    read(name) {
      return written.has(name) ? written.get(name)! : parseCookieHeader(cookieHeader, name)
    },
    write(name, value, maxAge) {
      written.set(name, value)
      emit(name, value, maxAge)
    },
  }
}

const SSR_BACKEND_KEY = '__printyAuthCookies'

type RequestEventLike = {
  node?: { req?: { headers?: Record<string, string | string[] | undefined> } }
  headers?: { get?: (name: string) => string | null }
} | undefined

/** Cookie header of the SSR request (h3 v1 node request or web Headers). */
function requestCookieHeader(event: unknown): string | undefined {
  const source = event as RequestEventLike
  const nodeHeader = source?.node?.req?.headers?.cookie
  if (typeof nodeHeader === 'string') return nodeHeader
  if (Array.isArray(nodeHeader)) return nodeHeader.join('; ')
  const webHeader = typeof source?.headers?.get === 'function' ? source.headers.get('cookie') : null
  return typeof webHeader === 'string' ? webHeader : undefined
}

function serverBackend(): AuthCookieBackend | null {
  const nuxtApp = tryUseNuxtApp()
  const ssrContext = nuxtApp?.ssrContext as (Record<string, unknown> & { [SSR_BACKEND_KEY]?: AuthCookieBackend }) | undefined
  if (!nuxtApp || !ssrContext) return null
  if (!ssrContext[SSR_BACKEND_KEY]) {
    // Read the header straight off the request event: runWithContext() can
    // return a Promise on the server, so it is not usable for a sync read.
    ssrContext[SSR_BACKEND_KEY] = createRequestCookieBackend(requestCookieHeader(ssrContext.event), (name, value, maxAge) => {
      const event = ssrContext.event as { node?: { res?: unknown } } | undefined
      if (event?.node?.res) {
        // Write synchronously. `useCookie` queues the header through the Nuxt
        // context and a failed refresh inside a late SSR call could finish
        // after the response was already flushed, leaving the browser with the
        // old (blacklisted) refresh token. `setCookie` writes the header now.
        setResponseCookie(event as never, name, value ?? '', {
          path: '/',
          sameSite: 'lax',
          maxAge: value === null ? 0 : maxAge,
        })
        return
      }
      // Fallback for an event without a Node response object.
      // Fire-and-forget: useCookie() only queues the Set-Cookie for the response.
      void Promise.resolve(nuxtApp.runWithContext(() => {
        // useCookie on the server queues a Set-Cookie for the response.
        const cookie = useCookie<string | null>(name, {
          path: '/',
          sameSite: 'lax',
          maxAge: value === null ? undefined : maxAge,
          watch: false,
          encode: (val: string | null) => encodeURIComponent(val ?? ''),
          decode: (val: string) => (val ? decodeURIComponent(val) : val),
        })
        cookie.value = value
      })).catch(() => {})
    })
  }
  return ssrContext[SSR_BACKEND_KEY]!
}

/** Like authCookies(), but null on the server when there is no request context. */
export function tryAuthCookies(): AuthCookieBackend | null {
  return import.meta.server ? serverBackend() : documentCookieBackend
}

/** The cookie backend for the current runtime (request on SSR, document in the browser). */
export function authCookies(): AuthCookieBackend {
  if (import.meta.server) {
    return serverBackend() ?? { read: () => null, write: () => {} }
  }
  return documentCookieBackend
}

export function readAuthCookie(name: AuthCookieName): string | null {
  return authCookies().read(name)
}

export function writeAuthCookie(name: AuthCookieName, value: string | null, maxAge?: number) {
  authCookies().write(name, value, maxAge)
}
