import { getCurrentInstance, onBeforeUnmount, onMounted, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { useApi } from '~/composables/useApi'
import { API } from '~/shared/api-paths'
import { isMutationInFlight } from '~/shared/mutation-activity'
import {
  LIVE_DESK_BULK_THRESHOLD,
  LIVE_DESK_INTERVAL_MS,
  headerEtag,
  liveDeskBackoffMs,
  normalizeChangesPayload,
  splitChangedTargets,
  type ChangedTargets,
  type LiveDeskRole,
  type RawApiResponseLike,
} from '~/shared/live-desk'
import type { ChangesPayload } from '~/shared/types'
import { useAttentionStore } from '~/stores/attention'
import { useCalculatorStore } from '~/stores/calculator'
import { useClientJobsStore } from '~/stores/client-jobs'
import { useClientResponsesStore } from '~/stores/responses'
import { useLiveDeskStore } from '~/stores/live-desk'
import { useManagerStore } from '~/stores/manager'
import { useNotificationsStore } from '~/stores/notifications'
import { usePrinterJobsStore } from '~/stores/printer-jobs'

export interface UseLiveDeskOptions {
  intervalMs?: number
  random?: () => number
  /** Test/platform hook; production also checks the global API mutation count. */
  isMutationRunning?: () => boolean
}

function statusFromError(error: unknown): number {
  if (!error || typeof error !== 'object') return 0
  const source = error as {
    statusCode?: unknown
    status?: unknown
    response?: { status?: unknown }
  }
  for (const value of [source.statusCode, source.response?.status, source.status]) {
    const numeric = Number(value)
    if (Number.isFinite(numeric) && numeric > 0) return numeric
  }
  return 0
}

function isRawResponse(value: unknown): value is RawApiResponseLike {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const source = value as Record<string, unknown>
  return typeof source.status === 'number' && ('data' in source || 'headers' in source || source.status === 304)
}

function storeMutationRunning(role: LiveDeskRole): boolean {
  try {
    if (role === 'manager') return Boolean(useManagerStore().saving)
    if (role === 'printer') {
      const printer = usePrinterJobsStore()
      return Boolean(printer.syncing || printer.busyIds.length)
    }
    if (role === 'buyer') {
      const jobs = useClientJobsStore()
      const responses = useClientResponsesStore()
      return jobs.actingId !== null || responses.actingId !== null
    }
  } catch {
    /* store not ready (teardown) */
  }
  return false
}

/**
 * One changes-feed scheduler per tab (1.5), mounted once by WorkspaceShell.
 * Polls GET /me/changes/?since=<cursor> every 20s with ETag/If-None-Match,
 * pauses while hidden, does one immediate poll on visibility/focus/online,
 * backs off exponentially with jitter on errors, serialises requests, and
 * skips ticks while an action mutation is running.
 */
export function useLiveDesk(roleInput: MaybeRefOrGetter<LiveDeskRole>, options: UseLiveDeskOptions = {}) {
  const liveDesk = useLiveDeskStore()
  const intervalMs = Math.max(1, Number(options.intervalMs) || LIVE_DESK_INTERVAL_MS)
  const random = options.random ?? Math.random

  let timer: ReturnType<typeof setTimeout> | null = null
  let stopped = true
  let started = false
  let polling = false
  let immediateQueued = false
  let errorAttempt = 0

  function currentRole(): LiveDeskRole {
    return toValue(roleInput)
  }

  function clearTimer() {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
  }

  function isHidden(): boolean {
    return typeof document !== 'undefined' && document.hidden
  }

  function mutationRunning(): boolean {
    if (options.isMutationRunning?.()) return true
    if (isMutationInFlight()) return true
    return storeMutationRunning(currentRole())
  }

  function schedule(delay: number) {
    clearTimer()
    if (stopped || !started) return
    if (isHidden()) return
    timer = setTimeout(() => {
      timer = null
      void pollNow()
    }, Math.max(0, Math.round(delay)))
  }

  function requestImmediatePoll() {
    if (stopped || !started || isHidden()) return
    if (polling) {
      immediateQueued = true
      return
    }
    clearTimer()
    schedule(0)
  }

  async function refreshChanged(role: LiveDeskRole, targets: ChangedTargets, changedCount: number) {
    const bulk = changedCount > LIVE_DESK_BULK_THRESHOLD
      || targets.jobIds.length > LIVE_DESK_BULK_THRESHOLD
      || targets.quoteIds.length > LIVE_DESK_BULK_THRESHOLD

    if (role === 'buyer') {
      const jobs = useClientJobsStore()
      const calculator = useCalculatorStore()
      if (bulk) {
        try { await jobs.refreshJobsInPlace() } catch { /* keep current rows */ }
        try { await calculator.refreshBuyerQuotesInPlace() } catch { /* keep current rows */ }
        return
      }
      for (const id of targets.jobIds) {
        try { await jobs.refreshJob(id) } catch { /* one failed row must not blank others */ }
      }
      if (targets.quoteIds.length) {
        try { await calculator.refreshBuyerQuotesInPlace() } catch { /* keep current rows */ }
      }
      return
    }

    if (role === 'manager') {
      const manager = useManagerStore()
      if (bulk) {
        try { await manager.refreshJobsInPlace() } catch { /* keep current rows */ }
        try { await manager.refreshQuotesInPlace() } catch { /* keep current rows */ }
        if (manager.calculatorQuotesLoaded) {
          try { await manager.refreshCalculatorQuotesInPlace() } catch { /* keep current rows */ }
        }
        return
      }
      for (const id of targets.jobIds) {
        try { await manager.refreshJob(id) } catch { /* one failed row must not blank others */ }
      }
      for (const id of targets.quoteIds) {
        try { await manager.refreshQuote(id) } catch { /* one failed row must not blank others */ }
      }
      if (targets.quoteIds.length && manager.calculatorQuotesLoaded) {
        try { await manager.refreshCalculatorQuotesInPlace() } catch { /* keep current rows */ }
      }
      return
    }

    if (targets.jobIds.length || targets.quoteIds.length) {
      const printer = usePrinterJobsStore()
      try { await printer.refreshInPlace() } catch { /* keep current rows */ }
    }
  }

  async function pollNow() {
    if (stopped || !started) return
    if (isHidden()) return
    if (polling) {
      immediateQueued = true
      return
    }
    const role = currentRole()
    if (mutationRunning()) {
      schedule(intervalMs)
      return
    }
    clearTimer()
    polling = true
    let delay = intervalMs
    let failed = false
    try {
      if (liveDesk.role !== role) {
        liveDesk.role = role
        liveDesk.etag = null
      }
      let responseStatus = 0
      let responseEtag: string | null = null
      const headers: Record<string, string> = {}
      if (liveDesk.etag) headers['If-None-Match'] = liveDesk.etag
      const { api } = useApi()
      let result: unknown
      try {
        result = await api<ChangesPayload | RawApiResponseLike>(API.me.changes, {
          method: 'GET',
          query: { since: liveDesk.cursor },
          ...(Object.keys(headers).length ? { headers } : {}),
          onResponse: (context) => {
            if (context.response?.status) responseStatus = Number(context.response.status)
            const etag = context.response?.headers?.get('etag')
            if (etag) responseEtag = etag
          },
        })
      } catch (error) {
        if (statusFromError(error) === 304) {
          if (responseEtag) liveDesk.etag = responseEtag
          errorAttempt = 0
          liveDesk.errorAttempt = 0
          return
        }
        throw error
      }

      let payload: unknown = result
      if (isRawResponse(result)) {
        responseStatus = Number(result.status)
        responseEtag = result.etag ?? headerEtag(result.headers) ?? responseEtag
        payload = result.data
      }
      if (responseStatus === 304) {
        if (responseEtag) liveDesk.etag = responseEtag
        errorAttempt = 0
        liveDesk.errorAttempt = 0
        return
      }
      if (responseEtag) liveDesk.etag = responseEtag
      const normalized = normalizeChangesPayload(payload)
      if (!normalized) {
        // Unexpected shape (e.g. a test double): no-op success, never wipe UI.
        errorAttempt = 0
        liveDesk.errorAttempt = 0
        return
      }

      const attention = useAttentionStore()
      const notifications = useNotificationsStore()
      const attentionChanged = attention.total !== normalized.attention_total
      attention.applyServerTotal(normalized.attention_total)
      notifications.setUnreadCount(normalized.unread_count)
      liveDesk.cursor = normalized.cursor
      liveDesk.lastSuccessAt = Date.now()
      errorAttempt = 0
      liveDesk.errorAttempt = 0

      const targets = splitChangedTargets(normalized.changed)
      const hasChanges = normalized.changed.length > 0 || targets.jobIds.length > 0 || targets.quoteIds.length > 0
      if (hasChanges) {
        liveDesk.markChanged(targets.jobIds, targets.quoteIds)
        await refreshChanged(role, targets, normalized.changed.length)
      }
      if (hasChanges || attentionChanged) {
        // The changes feed only carries attention_total; ask the server
        // authority for the jobs/quotes split used by nav + stat badges.
        await attention.fetchCounts()
      }
    } catch {
      failed = true
      errorAttempt += 1
      liveDesk.errorAttempt = errorAttempt
      delay = liveDeskBackoffMs(errorAttempt, random, intervalMs)
    } finally {
      polling = false
      if (!stopped) {
        if (immediateQueued && !failed) {
          immediateQueued = false
          schedule(0)
        } else {
          immediateQueued = false
          schedule(delay)
        }
      }
    }
  }

  function onVisibilityChange() {
    if (isHidden()) {
      clearTimer()
      return
    }
    requestImmediatePoll()
  }

  function onFocus() {
    if (!isHidden()) requestImmediatePoll()
  }

  function onOnline() {
    if (!isHidden()) requestImmediatePoll()
  }

  function start() {
    if (started) return
    started = true
    stopped = false
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibilityChange)
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', onFocus)
      window.addEventListener('online', onOnline)
    }
    // First scheduled poll after the 20s interval; visibility/focus/online
    // events trigger immediate polls as required.
    schedule(intervalMs)
  }

  function stop() {
    stopped = true
    started = false
    polling = false
    immediateQueued = false
    clearTimer()
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibilityChange)
    if (typeof window !== 'undefined') {
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('online', onOnline)
    }
  }

  watch(() => toValue(roleInput), () => {
    liveDesk.etag = null
    if (started && !stopped) requestImmediatePoll()
  })

  if (getCurrentInstance()) {
    onMounted(start)
    onBeforeUnmount(stop)
  }

  return { start, stop, pollNow, requestImmediatePoll, liveDesk }
}
