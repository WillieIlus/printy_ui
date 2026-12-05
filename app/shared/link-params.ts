import { safeTrim } from '~/shared/text'

type QueryLike = Record<string, unknown>

function firstValue(value: unknown): string {
  return safeTrim(Array.isArray(value) ? value[0] : value)
}

/**
 * Read a one-time key (confirm-email, reset-password) from an emailed link.
 *
 * Why the `search` fallback exists: /auth/* pages are prerendered. When Nuxt
 * hydrates a prerendered page it first renders the route from the payload
 * (`/auth/confirm-email`, no query) and only switches to the real URL
 * (`?key=…`) after `app:suspense:resolve`. Code that runs on mount sees an
 * empty `route.query` in that window, so the browser's own
 * `window.location.search` is the source of truth on the client.
 */
export function readLinkParam(query: QueryLike | null | undefined, names: readonly string[], search = ''): string {
  for (const name of names) {
    const value = firstValue(query?.[name])
    if (value) return value
  }
  if (!search) return ''
  const params = new URLSearchParams(search)
  for (const name of names) {
    const value = safeTrim(params.get(name))
    if (value) return value
  }
  return ''
}

/** Client-side `location.search`, or '' during SSR / prerender. */
export function currentSearch(): string {
  return import.meta.client && typeof window !== 'undefined' ? window.location.search : ''
}
