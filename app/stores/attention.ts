import { defineStore } from 'pinia'
import { useApi } from '~/composables/useApi'
import { API } from '~/shared/api-paths'
import type { AttentionCounts } from '~/shared/types'

function count(value: unknown): number {
  const numeric = Number(value)
  return Number.isFinite(numeric) && numeric > 0 ? Math.floor(numeric) : 0
}

function normalizeCounts(value: unknown): AttentionCounts | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const source = value as Record<string, unknown>
  if (source.total === undefined && source.jobs === undefined && source.quotes === undefined) return null
  return {
    total: count(source.total),
    jobs: count(source.jobs),
    quotes: count(source.quotes),
  }
}

/**
 * GET /me/attention/ for the viewer's active role. The server owns every
 * number; this store only fetches and exposes the {total, jobs, quotes} split
 * for nav badges and desk stat cards.
 */
export const useAttentionStore = defineStore('attention', {
  state: () => ({
    counts: null as AttentionCounts | null,
    loading: false,
    loaded: false,
    error: '' as string,
  }),
  getters: {
    total: (state) => state.counts?.total ?? 0,
    jobs: (state) => state.counts?.jobs ?? 0,
    quotes: (state) => state.counts?.quotes ?? 0,
  },
  actions: {
    applyServerTotal(value: unknown) {
      const total = count(value)
      this.counts = {
        total,
        jobs: this.counts?.jobs ?? 0,
        quotes: this.counts?.quotes ?? 0,
      }
    },
    async fetchCounts() {
      if (this.loading) return
      const { api } = useApi()
      this.loading = true
      this.error = ''
      try {
        const payload = await api<AttentionCounts>(API.me.attention)
        const normalized = normalizeCounts(payload)
        if (normalized) this.counts = normalized
        else if (!this.counts) this.counts = { total: 0, jobs: 0, quotes: 0 }
      } catch {
        if (!this.counts) this.counts = { total: 0, jobs: 0, quotes: 0 }
      } finally {
        this.loading = false
        this.loaded = true
      }
    },
    async ensureLoaded() {
      if (this.loaded) return
      await this.fetchCounts()
    },
  },
})
