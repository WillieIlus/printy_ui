import { onBeforeUnmount, ref, watch } from 'vue'
import { isEditableElement } from '~/shared/live-desk'
import { useLiveDeskStore } from '~/stores/live-desk'

export interface LiveDetailRefreshOptions {
  kind: () => 'job' | 'quote'
  id: () => number | null
  /** Silent re-fetch; must not blank the page or flip the page loading state. */
  refresh: () => Promise<void> | void
  /** Optional busy-state guard (forms/actions in progress). */
  paused?: () => boolean
  noteMs?: number
}

/**
 * Detail-page half of the live desk (1.5). When the changes poller marks the
 * page's job/quote id changed, silently re-fetch its card and show a small
 * "Updated just now" note. Never applies while the user is typing in a form:
 * the refresh waits for focusout (or the pause condition to clear).
 */
export function useLiveDetailRefresh(options: LiveDetailRefreshOptions) {
  const liveDesk = useLiveDeskStore()
  const updatedJustNow = ref(false)
  let noteTimer: ReturnType<typeof setTimeout> | null = null
  let pending = false
  let disposed = false

  function isTyping(): boolean {
    if (typeof document === 'undefined') return false
    return isEditableElement(document.activeElement)
  }

  function note() {
    updatedJustNow.value = true
    if (noteTimer) clearTimeout(noteTimer)
    noteTimer = setTimeout(() => {
      updatedJustNow.value = false
      noteTimer = null
    }, options.noteMs ?? 4000)
  }

  async function apply() {
    if (disposed) return
    if (!options.id() || options.paused?.() || isTyping()) {
      pending = true
      return
    }
    pending = false
    try {
      await options.refresh()
      if (!disposed) note()
    } catch {
      /* live refresh is best-effort: keep current content on failure */
    }
  }

  function onFocusOut() {
    if (pending) void apply()
  }

  watch(() => {
    const id = options.id()
    if (!id) return 0
    return options.kind() === 'quote' ? liveDesk.quoteVersion(id) : liveDesk.jobVersion(id)
  }, (value, previous) => {
    if (value && value !== previous) void apply()
  })

  watch(() => Boolean(options.paused?.()), (paused) => {
    if (!paused && pending) void apply()
  })

  if (typeof document !== 'undefined') document.addEventListener('focusout', onFocusOut)
  onBeforeUnmount(() => {
    disposed = true
    if (noteTimer) clearTimeout(noteTimer)
    if (typeof document !== 'undefined') document.removeEventListener('focusout', onFocusOut)
  })

  return { updatedJustNow, applyPending: apply, isTyping }
}
