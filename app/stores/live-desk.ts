import { defineStore } from 'pinia'
import { LIVE_DESK_HIGHLIGHT_MS, type LiveDeskRole } from '~/shared/live-desk'

/**
 * In-memory live desk state for one browser session. The cursor is never sent
 * to localStorage (1.5); it survives route changes because the Pinia store
 * lives with the tab's session.
 */
export const useLiveDeskStore = defineStore('liveDesk', {
  state: () => ({
    cursor: 0,
    etag: null as string | null,
    role: '' as LiveDeskRole | '',
    lastSuccessAt: 0,
    errorAttempt: 0,
    jobVersions: {} as Record<number, number>,
    quoteVersions: {} as Record<number, number>,
    highlightedJobs: [] as number[],
    highlightedQuotes: [] as number[],
    highlightTimer: null as ReturnType<typeof setTimeout> | null,
  }),
  getters: {
    jobVersion: (state) => (id: number | null | undefined) => id ? (state.jobVersions[id] ?? 0) : 0,
    quoteVersion: (state) => (id: number | null | undefined) => id ? (state.quoteVersions[id] ?? 0) : 0,
    isJobHighlighted: (state) => (id: number | null | undefined) => Boolean(id && state.highlightedJobs.includes(id)),
    isQuoteHighlighted: (state) => (id: number | null | undefined) => Boolean(id && state.highlightedQuotes.includes(id)),
  },
  actions: {
    markChanged(jobIds: number[], quoteIds: number[]) {
      const jobs = [...new Set(jobIds.filter(id => Number.isFinite(id) && id > 0))]
      const quotes = [...new Set(quoteIds.filter(id => Number.isFinite(id) && id > 0))]
      for (const id of jobs) this.jobVersions[id] = (this.jobVersions[id] ?? 0) + 1
      for (const id of quotes) this.quoteVersions[id] = (this.quoteVersions[id] ?? 0) + 1
      if (!jobs.length && !quotes.length) return
      this.highlightedJobs = jobs
      this.highlightedQuotes = quotes
      if (this.highlightTimer) clearTimeout(this.highlightTimer)
      if (import.meta.client || typeof window !== 'undefined') {
        this.highlightTimer = setTimeout(() => {
          this.highlightedJobs = []
          this.highlightedQuotes = []
          this.highlightTimer = null
        }, LIVE_DESK_HIGHLIGHT_MS)
      }
    },
    clearHighlights() {
      if (this.highlightTimer) clearTimeout(this.highlightTimer)
      this.highlightTimer = null
      this.highlightedJobs = []
      this.highlightedQuotes = []
    },
  },
})
