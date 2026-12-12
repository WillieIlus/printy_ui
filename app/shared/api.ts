import { $fetch, FetchError } from 'ofetch'
import { useAuthStore } from '~/stores/auth'
import type { ApiListResponse } from '~/shared/types'
import { resolveAbsoluteApiBase } from '~/shared/runtime-url'
import { readAuthCookie } from '~/shared/auth-cookies'

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export interface ApiRequestOptions {
  method?: HttpMethod
  body?: unknown
  query?: Record<string, unknown>
  headers?: Record<string, string>
  auth?: boolean
  skipAuthRefresh?: boolean
  _retried?: boolean
  /** AbortSignal for fetch/XHR uploads (cancelling an artwork upload). */
  signal?: AbortSignal
  /** 0-100 upload progress for FormData bodies (XHR path). */
  onUploadProgress?: (percent: number) => void
}

export interface ApiClient {
  <T>(path: string, options?: ApiRequestOptions): Promise<T>
}

type ContextRunner = <T>(callback: () => T) => T | Promise<Awaited<T>>

const API_UNREACHABLE_MESSAGE = "We could not reach Printy's server. Please check that the API is running and try again."
const API_NON_JSON_ERROR_MESSAGE = "Printy's server returned an unexpected response. Please try again."
const SESSION_EXPIRED_MESSAGE = 'Your session expired. Sign in again to continue.'
const FORBIDDEN_MESSAGE = "That action is only available to buyer accounts. Your role does not have access."

/**
 * Coalesces concurrent 401-triggered refreshes into a single attempt. The API
 * rotates refresh tokens (`ROTATE_REFRESH_TOKENS = True`), so two parallel
 * retries using the same refresh token race and the second one is rejected,
 * which would log a user out on an ordinary access-token expiry.
 */
export function createSingleFlight<T>(run: () => Promise<T>): () => Promise<T> {
  let inFlight: Promise<T> | null = null
  return () => {
    if (!inFlight) {
      inFlight = run().finally(() => {
        inFlight = null
      })
    }
    return inFlight
  }
}

function isFailedToFetchMessage(message: unknown) {
  return typeof message === 'string' && message.toLowerCase().includes('failed to fetch')
}

const FIELD_LABELS: Record<string, string> = {
  paper_id: 'Paper',
  requested_paper_category: 'Paper',
  requested_gsm: 'Paper',
  quantity: 'Quantity',
  selected_manager_id: 'Manager',
  manager_id: 'Manager',
  finished_size: 'Finished size',
  width_mm: 'Finished width',
  height_mm: 'Finished height',
  roll_width_mm: 'Roll width',
  material_type: 'Material',
  markup_pct: 'Markup %',
}

function humanizeFieldName(field: string) {
  const explicit = FIELD_LABELS[field]
  if (explicit) return explicit
  const words = field.replace(/_id$/, '').replace(/_/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

function humanizeFieldMessage(field: string, message: string) {
  const normalized = message.trim()
  const label = humanizeFieldName(field)
  if (/^this field is required\.?$/i.test(normalized)) {
    return `${label} is required.`
  }
  // The server sometimes already names the field ("Phone number is …").
  if (normalized.toLowerCase().startsWith(label.toLowerCase())) {
    return normalized
  }
  return `${label}: ${normalized}`
}

const ERROR_DETAIL_PATTERN = /ErrorDetail\(string=(['"])((?:\\.|(?!\1).)*)\1/g

/**
 * QA BUG-029: some API messages are Python reprs of a ValidationError, e.g.
 * "{'phone_number': [ErrorDetail(string='Phone number is required.', code='invalid')]}".
 * Keep only the human sentences (and a leading "Label:" if there was one).
 */
export function cleanServerMessage(text: string): string {
  if (!text.includes('ErrorDetail(')) return text
  const sentences = [...text.matchAll(ERROR_DETAIL_PATTERN)]
    .map(match => (match[2] ?? '').replace(/\\(['"])/g, '$1').trim())
    .filter(Boolean)
  const unique = sentences.filter((sentence, index) => sentences.indexOf(sentence) === index)
  if (!unique.length) return 'Please check the details and try again.'
  const prefix = text.match(/^([A-Za-z][\w ]*):\s*[{[]/)?.[1]
  return `${prefix ? `${prefix}: ` : ''}${unique.join(' ')}`
}

export function getApiErrorDetail(error: unknown) {
  const stringifyErrorValue = (value: unknown): string | null => {
    if (typeof value === 'string' && value.trim()) {
      return cleanServerMessage(value.trim())
    }
    if (Array.isArray(value)) {
      const parts = value
        .map(item => stringifyErrorValue(item))
        .filter((item): item is string => Boolean(item))
      return parts.length ? parts.join(' ') : null
    }
    if (value && typeof value === 'object') {
      const payload = value as Record<string, unknown>
      const detail = stringifyErrorValue(payload.detail)
      if (detail) return detail
      const fieldErrors = stringifyErrorValue(payload.field_errors)
      if (fieldErrors) return fieldErrors
      const message = stringifyErrorValue(payload.message)
      if (message) return message
      const fieldMessages = Object.entries(payload)
        .filter(([key, nested]) => !(key === 'code' && typeof nested === 'string' && /^[A-Z][A-Z_]+$/.test(nested)))
        .map(([key, nested]) => {
          const nestedMessage = stringifyErrorValue(nested)
          return nestedMessage ? humanizeFieldMessage(key, nestedMessage) : null
        })
        .filter((item): item is string => Boolean(item))
      return fieldMessages.length ? fieldMessages.join(' ') : null
    }
    return null
  }

  const extractFieldError = (payload: Record<string, unknown> | undefined) => {
    if (!payload) {
      return null
    }
    for (const value of Object.values(payload)) {
      const message = stringifyErrorValue(value)
      if (message) {
        return message
      }
    }
    return null
  }

  if (error instanceof FetchError) {
    const data = error.data as unknown
    const contentType = String(error.response?.headers?.get('content-type') || '').toLowerCase()
    if (typeof data === 'string') {
      if (contentType.includes('application/json')) {
        try {
          const parsed = JSON.parse(data) as unknown
          const parsedMessage = stringifyErrorValue(parsed)
          if (parsedMessage) {
            return parsedMessage
          }
        } catch {
          // Fall through to the safe non-JSON handling below.
        }
      }
      if (import.meta.dev && data.trim()) {
        console.error('Unexpected API error response:', data)
      }
      return isFailedToFetchMessage(error.message) ? API_UNREACHABLE_MESSAGE : API_NON_JSON_ERROR_MESSAGE
    }
    const payload = data && typeof data === 'object' ? data as Record<string, unknown> : undefined
    const payloadMessage = stringifyErrorValue(payload)
    if (payloadMessage) {
      return payloadMessage
    }
    const fieldError = extractFieldError(payload)
    if (fieldError) {
      return fieldError
    }
    if (isFailedToFetchMessage(error.message)) {
      return API_UNREACHABLE_MESSAGE
    }
    return error.message
  }
  if (error && typeof error === 'object') {
    const errorData = (error as { data?: unknown }).data
    if (typeof errorData === 'string') {
      try {
        const parsed = JSON.parse(errorData) as unknown
        const parsedMessage = stringifyErrorValue(parsed)
        if (parsedMessage) {
          return parsedMessage
        }
      } catch {
        if (import.meta.dev && errorData.trim()) {
          console.error('Unexpected API error response:', errorData)
        }
        return API_NON_JSON_ERROR_MESSAGE
      }
    }
    const dataMessage = stringifyErrorValue(errorData)
    if (dataMessage) {
      return dataMessage
    }
const statusMessage = (error as { statusMessage?: unknown }).statusMessage
    const errorMessage = (error as { message?: unknown }).message
    const detail = statusMessage ?? errorMessage
    if (isFailedToFetchMessage(detail)) {
      return API_UNREACHABLE_MESSAGE
    }
    if (typeof detail === 'string' && detail) {
      return detail
    }
  }
  if (error instanceof Error) {
    if (isFailedToFetchMessage(error.message)) {
      return API_UNREACHABLE_MESSAGE
    }
    return error.message
  }
  return null
}

export function getApiErrorMessage(error: unknown, fallback = 'Printy could not complete this request.') {
  return getApiErrorDetail(error) || fallback
}
type ApiErrorPayload = Record<string, unknown>

function parseApiPayload(value: unknown): ApiErrorPayload | null {
  if (!value) return null
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value) as unknown
      return parsed && typeof parsed === 'object' ? parsed as ApiErrorPayload : null
    } catch {
      return null
    }
  }
  return typeof value === 'object' ? value as ApiErrorPayload : null
}

function firstString(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value.trim()
  if (Array.isArray(value)) return firstString(value[0])
  return null
}

export function getApiErrorPayload(error: unknown): ApiErrorPayload | null {
  if (error instanceof FetchError) {
    return parseApiPayload(error.data)
  }
  if (error && typeof error === 'object') {
    const payload = error as { data?: unknown }
    return parseApiPayload(payload.data) || parseApiPayload(error)
  }
  return null
}

export function getApiErrorCode(error: unknown): string | null {
  const payload = getApiErrorPayload(error)
  const code = firstString(payload?.code)
  const fieldCode = firstString((payload?.field_errors as ApiErrorPayload | undefined)?.code)
  return code && code !== 'VALIDATION_ERROR' ? code : fieldCode || code
}

/**
 * Law 9.2 — a buyer-only endpoint returns 403 when a manager or printer
 * reaches it (e.g. a stale screen or a role switch). The UI handles that
 * gracefully: this helper lets callers detect the forbidden response (by HTTP
 * status or by the normalized FORBIDDEN code) and show a clear message instead
 * of crashing.
 */
export function isForbiddenError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false
  }
  const statusCode = (error as { statusCode?: unknown }).statusCode
  if (statusCode === 403) {
    return true
  }
  const responseStatus = (error as { response?: { status?: unknown } }).response?.status
  if (responseStatus === 403) {
    return true
  }
  return getApiErrorCode(error) === 'FORBIDDEN'
}

export function getApiErrorField(error: unknown, field: string): string | null {
  const payload = getApiErrorPayload(error)
  return firstString(payload?.[field]) || firstString((payload?.field_errors as ApiErrorPayload | undefined)?.[field])
}

export function normalizeApiList<T>(payload: ApiListResponse<T> | T[] | null | undefined): T[] {
  if (Array.isArray(payload)) {
    return payload
  }
  if (Array.isArray(payload?.results)) {
    return payload.results
  }
  return []
}

function xhrUpload<T>(
  url: string,
  options: ApiRequestOptions,
  headers: Record<string, string>,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open(options.method || 'GET', url)
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value)
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || !event.total) return
      options.onUploadProgress?.(Math.round((event.loaded / event.total) * 100))
    }
    xhr.onload = () => {
      let data: unknown = {}
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : {}
      } catch { /* non-JSON body: error path below reads status only */ }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data as T)
      } else {
        reject(Object.assign(new Error('Upload failed'), { statusCode: xhr.status, data }))
      }
    }
    xhr.onerror = () => reject(Object.assign(new Error('Upload failed'), { statusCode: 0, data: undefined }))
    xhr.onabort = () => reject(Object.assign(new Error('Upload aborted'), { name: 'AbortError', statusCode: 0 }))
    if (options.signal) {
      if (options.signal.aborted) {
        xhr.abort()
        return
      }
      options.signal.addEventListener('abort', () => xhr.abort(), { once: true })
    }
    xhr.send(options.body as unknown as XMLHttpRequestBodyInit)
  })
}

async function apiRequest<T>(
  apiBase: string,
  path: string,
  options: ApiRequestOptions = {},
  token?: string | null,
  withContext?: ContextRunner,
) {
  try {
    if (options.auth !== false && !token) {
throw createError({
        statusCode: 401,
        message: SESSION_EXPIRED_MESSAGE,
      })
    }
    // The browser resolves a same-origin base like "/api" by itself, but the
    // server-side fetch needs an absolute URL. In dev the API base is relative
    // (Nitro proxies /api/** to Django), so anchor it to the incoming request.
    let resolvedApiBase = apiBase
    if (import.meta.server && apiBase.startsWith('/') && withContext) {
      const origin = await withContext(() => useRequestURL().origin)
      resolvedApiBase = resolveAbsoluteApiBase(apiBase, origin)
    }
    const activeRole = token && options.auth !== false && withContext
      ? await withContext(() => useAuthStore().activeRole)
      : null
    const requestHeaders: Record<string, string> = {
      ...(options.headers || {}),
      ...(token && options.auth !== false ? { Authorization: `Bearer ${token}` } : {}),
      ...(activeRole ? { 'X-Printy-Active-Role': activeRole } : {}),
    }
    if (options.onUploadProgress && typeof FormData !== 'undefined' && options.body instanceof FormData) {
      const queryString = options.query
        ? `?${new URLSearchParams(Object.entries(options.query).map(([k, v]) => [k, String(v)]))}`
        : ''
      const uploadUrl = `${resolvedApiBase.replace(/\/+$/, '')}${path.startsWith('/') ? '' : '/'}${path}${queryString}`
      return await xhrUpload<T>(uploadUrl, options, requestHeaders)
    }
    return await $fetch<T>(path, {
      baseURL: resolvedApiBase,
      method: options.method || 'GET',
      body: options.body as BodyInit | Record<string, any> | null | undefined,
      query: options.query,
      headers: {
        ...(options.headers || {}),
        ...(token && options.auth !== false ? { Authorization: `Bearer ${token}` } : {}),
        ...(activeRole ? { 'X-Printy-Active-Role': activeRole } : {}),
      },
    })
  } catch (error) {
    const statusCode = error instanceof FetchError
      ? error.response?.status || 500
      : typeof (error as { statusCode?: unknown })?.statusCode === 'number'
        ? Number((error as { statusCode: number }).statusCode)
        : 500

    if (statusCode === 401 && options.auth !== false && !options.skipAuthRefresh && !options._retried) {
      if (!withContext) {
        throw error
      }
const auth = await withContext(() => useAuthStore())

      try {
        // auth.refreshSession() is single-flight per store instance (per
        // request on SSR), so concurrent 401s still share one refresh.
        await auth.refreshSession()
        const nextToken = await withContext(() => readAuthCookie('printy_access_token'))
        return await apiRequest<T>(apiBase, path, {
          ...options,
          _retried: true,
          skipAuthRefresh: true,
        }, nextToken, withContext)
      } catch {
        const wasAuthenticated = Boolean(auth.user)
        // A failed refresh on the server is not proof that the browser's
        // refresh token is dead: a parallel request may have rotated it. Let
        // the browser decide on its next boot instead of emitting Set-Cookie
        // deletions that sign the user out everywhere.
        if (import.meta.client) {
          auth.clearSession()
          if (wasAuthenticated) {
            await withContext(() => navigateTo('/sign-in'))
          }
        }
        throw createError({
          statusCode: 401,
          message: SESSION_EXPIRED_MESSAGE,
        })
      }
    }

    if (statusCode === 403) {
      // Law 9.2 — buyer-only endpoints refuse managers/printers with a 403.
      // Normalize it into a clear, catchable error (code FORBIDDEN) so the UI
      // shows a friendly message instead of an unhandled failure.
      throw createError({
        statusCode: 403,
        message: getApiErrorMessage(error, FORBIDDEN_MESSAGE),
        data: { code: 'FORBIDDEN' },
      })
    }

throw createError({
      statusCode,
      message: getApiErrorMessage(error),
      data: error instanceof FetchError ? error.data : undefined,
    })
  }
}

export function createApiClient(apiBase: string): ApiClient {
  return async <T>(path: string, options: ApiRequestOptions = {}) => {
    const nuxtApp = useNuxtApp()
    const withContext: ContextRunner = (callback) => nuxtApp.runWithContext(callback)
    const token = await withContext(() => readAuthCookie('printy_access_token'))
    return apiRequest<T>(apiBase, path, options, token, withContext)
  }
}

export function createPublicApiClient(apiBase: string): ApiClient {
  return async <T>(path: string, options: ApiRequestOptions = {}) => {
    const nuxtApp = useNuxtApp()
    return apiRequest<T>(apiBase, path, options, null, callback => nuxtApp.runWithContext(callback))
  }
}

export function createPublicApiNoAuthClient(apiBase: string): ApiClient {
  return async <T>(path: string, options: ApiRequestOptions = {}) => {
    const nuxtApp = useNuxtApp()
    return apiRequest<T>(apiBase, path, { ...options, auth: false }, null, callback => nuxtApp.runWithContext(callback))
  }
}

export function useApi() {
  const nuxtApp = useNuxtApp()
  return {
    api: <T>(path: string, options?: ApiRequestOptions) => nuxtApp.runWithContext(() => (nuxtApp.$api as ApiClient)<T>(path, options)),
    publicApi: <T>(path: string, options?: ApiRequestOptions) => nuxtApp.runWithContext(() => (nuxtApp.$publicApi as ApiClient)<T>(path, options)),
  }
}


