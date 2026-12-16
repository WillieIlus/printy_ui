import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import type { Ref } from 'vue'
import { useApi } from '~/composables/useApi'
import { getApiErrorMessage } from '~/shared/api'
import { ADMIN_LIST_PAGE_SIZE, firstQueryValue, positiveIntQuery, queryStringOf } from '~/shared/admin'

export interface AdminListResponse<T> {
  count: number
  results: T[]
  page?: number
  page_size?: number
  total_pages?: number
  next?: string | null
  previous?: string | null
  [key: string]: unknown
}

export interface UseAdminListOptions {
  /** API path for the list endpoint. */
  path: string
  /** Query-string keys that are filters (in addition to search/page/page_size). */
  filterKeys?: string[]
  /** Fallback filter values used when the URL does not carry the key. */
  defaultFilters?: Record<string, string>
  /** Values applied when the user clears every filter (defaults to empty strings). */
  clearValues?: Record<string, string>
  defaultPageSize?: number
  /** Optional hook to map frontend state to backend query params. */
  mapParams?: (params: Record<string, string>) => Record<string, unknown>
  immediate?: boolean
}

export function normalizeListResponse<T>(payload: AdminListResponse<T> | T[] | null | undefined, pageSize: number): AdminListResponse<T> {
  if (Array.isArray(payload)) {
    const results = payload
    return {
      count: results.length,
      results,
      page: 1,
      page_size: pageSize,
      total_pages: Math.max(1, Math.ceil(results.length / pageSize)),
      next: null,
      previous: null,
    }
  }
  const results = Array.isArray(payload?.results) ? payload!.results : []
  const count = typeof payload?.count === 'number' ? payload.count : results.length
  const totalPages = typeof payload?.total_pages === 'number'
    ? payload.total_pages
    : Math.max(1, Math.ceil(count / pageSize))
  return {
    count,
    results,
    page: payload?.page,
    page_size: payload?.page_size,
    total_pages: totalPages,
    next: payload?.next ?? null,
    previous: payload?.previous ?? null,
    ...(payload || {}),
  }
}

export function useAdminList<T = Record<string, any>>(options: UseAdminListOptions) {
  const route = useRoute()
  const router = useRouter()
  const { api } = useApi()
  const listPath = route.path
  const filterKeys = options.filterKeys ?? []
  const defaultPageSize = options.defaultPageSize ?? ADMIN_LIST_PAGE_SIZE
  const defaultFilters = options.defaultFilters ?? {}
  const clearValues = options.clearValues ?? {}

  const items = ref<T[]>([]) as Ref<T[]>
  const count = ref(0)
  const totalPages = ref(0)
  const page = ref(1)
  const pageSize = ref(defaultPageSize)
  const search = ref('')
  const searchInput = ref('')
  const filters = reactive<Record<string, string>>({})
  for (const key of filterKeys) filters[key] = defaultFilters[key] ?? ''

  const loading = ref(true)
  const refreshing = ref(false)
  const hasLoaded = ref(false)
  const error = ref('')
  const forbidden = ref(false)
  const notFound = ref(false)
  const extra = ref<Record<string, unknown>>({})

  let requestSeq = 0
  let searchTimer: ReturnType<typeof setTimeout> | null = null

  function applyRouteToState() {
    const q = route.query
    search.value = firstQueryValue(q.search)
    searchInput.value = search.value
    page.value = positiveIntQuery(q.page, 1)
    const size = positiveIntQuery(q.page_size, defaultPageSize)
    pageSize.value = Math.min(100, Math.max(1, size))
    for (const key of filterKeys) {
      const fromQuery = firstQueryValue(q[key])
      filters[key] = fromQuery || defaultFilters[key] || ''
    }
  }

  function buildQuery(overrides: Record<string, string> = {}): Record<string, string> {
    const mergedSearch = overrides.search ?? search.value
    const mergedPage = overrides.page ?? String(page.value)
    const mergedPageSize = overrides.page_size ?? String(pageSize.value)
    const query: Record<string, string> = {}
    if (mergedSearch.trim()) query.search = mergedSearch.trim()
    if (Number(mergedPage) > 1) query.page = String(mergedPage)
    if (Number(mergedPageSize) !== defaultPageSize) query.page_size = String(mergedPageSize)
    for (const key of filterKeys) {
      const value = overrides[key] ?? filters[key] ?? ''
      if (value) query[key] = value
    }
    // Preserve any extra query params that are not managed here (e.g. `back`).
    for (const [key, raw] of Object.entries(route.query)) {
      if (key in query || key === 'page' || key === 'page_size' || key === 'search' || filterKeys.includes(key)) continue
      const value = queryStringOf(raw)
      if (value) query[key] = value
    }
    return query
  }

  async function navigateWith(overrides: Record<string, string> = {}) {
    await router.replace({ path: listPath, query: buildQuery(overrides) })
  }

  function buildApiParams(): Record<string, unknown> {
    const params: Record<string, string> = {
      page: String(page.value),
      page_size: String(pageSize.value),
    }
    if (search.value.trim()) params.search = search.value.trim()
    for (const key of filterKeys) {
      const value = filters[key]
      if (value) params[key] = value
    }
    return options.mapParams ? options.mapParams(params) : params
  }

  async function fetchList(manual = false) {
    const seq = ++requestSeq
    if (!hasLoaded.value) {
      loading.value = true
    } else {
      refreshing.value = true
    }
    error.value = ''
    forbidden.value = false
    notFound.value = false
    try {
      const payload = await api<AdminListResponse<T> | T[]>(options.path, { query: buildApiParams() })
      if (seq !== requestSeq) return
      const normalized = normalizeListResponse<T>(payload, pageSize.value)
      if (
        typeof normalized.count === 'number'
        && normalized.count > 0
        && page.value > Math.max(1, normalized.total_pages || 1)
      ) {
        // The current page disappeared (e.g. after a filter change elsewhere).
        await navigateWith({ page: '1' })
        return
      }
      items.value = normalized.results
      count.value = normalized.count
      totalPages.value = Math.max(1, normalized.total_pages || 1)
      extra.value = normalized as Record<string, unknown>
      hasLoaded.value = true
    } catch (err: unknown) {
      if (seq !== requestSeq) return
      const status = Number((err as { statusCode?: number })?.statusCode ?? 0)
      if (status === 404 && page.value > 1) {
        await navigateWith({ page: '1' })
        return
      }
      items.value = []
      count.value = 0
      totalPages.value = 0
      hasLoaded.value = true
      if (status === 403) {
        forbidden.value = true
        error.value = 'Your account does not have permission to view these records.'
      } else if (status === 401) {
        forbidden.value = true
        error.value = 'Your session has expired. Sign in again to continue.'
      } else if (status === 404) {
        notFound.value = true
        error.value = 'These records could not be found.'
      } else {
        error.value = getApiErrorMessage(err, "We couldn't load these records.")
      }
    } finally {
      if (seq === requestSeq) {
        loading.value = false
        refreshing.value = false
        if (manual) hasLoaded.value = true
      }
    }
  }

  function setFilter(key: string, value: string) {
    filters[key] = value
    void navigateWith({ [key]: value, page: '1' })
  }

  function setPage(nextPage: number) {
    const clamped = Math.max(1, Math.min(Math.max(1, totalPages.value || 1), Math.trunc(nextPage)))
    if (clamped === page.value) return
    void navigateWith({ page: String(clamped) })
  }

  function setPageSize(nextSize: number) {
    const size = Math.min(100, Math.max(1, Math.trunc(nextSize) || defaultPageSize))
    if (size === pageSize.value) return
    void navigateWith({ page_size: String(size), page: '1' })
  }

  function submitSearch() {
    if (searchTimer) {
      clearTimeout(searchTimer)
      searchTimer = null
    }
    const next = searchInput.value.trim()
    if (next === search.value.trim()) return
    search.value = next
    void navigateWith({ search: next, page: '1' })
  }

  function clearSearch() {
    searchInput.value = ''
    submitSearch()
  }

  function clearAllFilters() {
    if (searchTimer) {
      clearTimeout(searchTimer)
      searchTimer = null
    }
    search.value = ''
    searchInput.value = ''
    const overrides: Record<string, string> = { search: '', page: '1' }
    for (const key of filterKeys) {
      const cleared = clearValues[key] ?? ''
      filters[key] = cleared
      overrides[key] = cleared
    }
    void navigateWith(overrides)
  }

  function applyFilters() {
    void navigateWith({ page: '1' })
  }

  function retry() {
    void fetchList(true)
  }

  function refresh() {
    void fetchList(true)
  }

  watch(searchInput, (value) => {
    if (searchTimer) clearTimeout(searchTimer)
    searchTimer = setTimeout(() => {
      searchTimer = null
      const next = value.trim()
      if (next === search.value.trim()) return
      search.value = next
      void navigateWith({ search: next, page: '1' })
    }, 350)
  })

  watch(
    () => route.fullPath,
    () => {
      if (route.path !== listPath) return
      applyRouteToState()
      void fetchList()
    },
  )

  onMounted(() => {
    applyRouteToState()
    if (options.immediate !== false) void fetchList()
  })

  onBeforeUnmount(() => {
    if (searchTimer) clearTimeout(searchTimer)
    requestSeq += 1
  })

  const hasActiveFilters = computed(() => {
    if (searchInput.value.trim() || search.value.trim()) return true
    return filterKeys.some((key) => (filters[key] || '') !== (clearValues[key] ?? ''))
  })

  const activeFilterCount = computed(() => {
    let total = search.value.trim() ? 1 : 0
    for (const key of filterKeys) {
      const value = filters[key] || ''
      if (value && value !== (clearValues[key] ?? '')) total += 1
    }
    return total
  })

  return {
    items,
    count,
    totalPages,
    page,
    pageSize,
    search,
    searchInput,
    filters,
    loading,
    refreshing,
    hasLoaded,
    error,
    forbidden,
    notFound,
    extra,
    hasActiveFilters,
    activeFilterCount,
    fetchList,
    refresh,
    retry,
    setFilter,
    setPage,
    setPageSize,
    submitSearch,
    clearSearch,
    clearAllFilters,
    applyFilters,
    navigateWith,
  }
}
