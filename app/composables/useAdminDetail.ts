import { onMounted, ref, watch } from 'vue'
import type { Ref } from 'vue'
import { useApi } from '~/composables/useApi'
import { getApiErrorMessage } from '~/shared/api'

export interface UseAdminDetailOptions {
  /** Returns the API path for the current route record. */
  path: () => string
  /** Reactive key (e.g. route param) that triggers a reload when it changes. */
  watchKey?: () => unknown
  immediate?: boolean
}

export function useAdminDetail<T = Record<string, any>>(options: UseAdminDetailOptions) {
  const { api } = useApi()
  const data = ref<T | null>(null) as Ref<T | null>
  const loading = ref(true)
  const refreshing = ref(false)
  const error = ref('')
  const notFound = ref(false)
  const forbidden = ref(false)
  const loaded = ref(false)
  let requestSeq = 0

  async function load(manual = false) {
    const seq = ++requestSeq
    if (loaded.value) {
      refreshing.value = true
    } else {
      loading.value = true
    }
    error.value = ''
    notFound.value = false
    forbidden.value = false
    try {
      const payload = await api<T>(options.path())
      if (seq !== requestSeq) return
      data.value = payload
      loaded.value = true
    } catch (err: unknown) {
      if (seq !== requestSeq) return
      const status = Number((err as { statusCode?: number })?.statusCode ?? 0)
      data.value = null
      loaded.value = true
      if (status === 404) {
        notFound.value = true
        error.value = 'We could not find that record.'
      } else if (status === 403) {
        forbidden.value = true
        error.value = 'Your account does not have permission to view this record.'
      } else if (status === 401) {
        forbidden.value = true
        error.value = 'Your session has expired. Sign in again to continue.'
      } else {
        error.value = getApiErrorMessage(err, "We couldn't load this record.")
      }
    } finally {
      if (seq === requestSeq) {
        loading.value = false
        refreshing.value = false
        if (manual) loaded.value = true
      }
    }
  }

  function refresh() {
    void load(true)
  }

  function retry() {
    void load(false)
  }

  if (options.watchKey) {
    watch(options.watchKey, () => {
      loaded.value = false
      data.value = null
      void load(false)
    })
  }

  onMounted(() => {
    if (options.immediate !== false) void load(false)
  })

  return { data, loading, refreshing, error, notFound, forbidden, loaded, load, refresh, retry }
}
