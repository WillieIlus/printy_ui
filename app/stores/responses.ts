import { defineStore } from 'pinia'
import { useApi } from '~/composables/useApi'
import { API } from '~/shared/api-paths'
import { normalizeApiList } from '~/shared/api'
import type { ApiListResponse, ClientAcceptResult, ClientQuoteResponse, ClientReplyPayload } from '~/shared/types'

/**
 * Client-facing quote responses (offers sent back by print partners).
 *
 * Mirrors the old app's "responses" inbox: the client can accept, reject or
 * counter a received offer. Accepting settles the offer and opens a payment.
 */
export const useClientResponsesStore = defineStore('clientResponses', {
  state: () => ({
    items: [] as ClientQuoteResponse[],
    loading: false,
    actingId: null as number | null,
    error: '' as string,
  }),
  getters: {
    pending: (state) => state.items.filter((item) => ['sent', 'revised', 'modified'].includes(item.status)),
    needsAck: (state) => state.items.filter((item) => item.price_updated),
    needsDateAck: (state) => state.items.filter((item) => item.date_updated),
    hasResponses: (state) => state.items.length > 0,
  },
  actions: {
    upsert(updated: Partial<ClientQuoteResponse> & { id: number }) {
      const idx = this.items.findIndex((item) => item.id === updated.id)
      if (idx >= 0) {
        this.items[idx] = { ...this.items[idx]!, ...updated }
      }
    },
    async fetch() {
      const { api } = useApi()
      this.loading = true
      this.error = ''
      try {
        const payload = await api<ApiListResponse<ClientQuoteResponse> | ClientQuoteResponse[]>(API.client.responses)
        this.items = normalizeApiList(payload) as ClientQuoteResponse[]
      } catch {
        this.error = "We couldn't load your quote responses."
      } finally {
        this.loading = false
      }
    },
    /** Returns the server result, which carries the new `payment_id`. */
    async accept(response: Pick<ClientQuoteResponse, 'id'>) {
      const { api } = useApi()
      this.actingId = response.id
      try {
        const result = await api<ClientAcceptResult>(API.client.responseAccept(response.id), { method: 'POST' })
        this.upsert({ id: response.id, status: 'accepted', ...(result?.payment_id ? { payment: { id: result.payment_id, status: result.payment_status || 'pending', payer_phone: null } } : {}) })
        return result
      } finally {
        this.actingId = null
      }
    },
    async reject(response: ClientQuoteResponse, reason: string, message = '') {
      const { api } = useApi()
      this.actingId = response.id
      try {
        await api<{ status: string }>(API.client.responseReject(response.id), {
          method: 'POST',
          body: { reason, message },
        })
        this.upsert({ id: response.id, status: 'rejected' })
      } finally {
        this.actingId = null
      }
    },
    async acknowledge(response: ClientQuoteResponse) {
      const { api } = useApi()
      this.actingId = response.id
      try {
        await api<{ status: string }>(API.client.responseAcknowledge(response.id), { method: 'POST' })
        // Law 2.3: the acknowledgement lives on the request, so every offer
        // version for that request clears together instead of leaving a stale
        // "price updated" warning and a disabled Accept on the sibling card.
        const acknowledgedAt = new Date().toISOString()
        for (const item of this.items) {
          if (item.request_id === response.request_id) {
            item.price_updated = false
            item.price_acknowledged_at = acknowledgedAt
          }
        }
      } finally {
        this.actingId = null
      }
    },
    async acknowledgeDate(response: ClientQuoteResponse) {
      const { api } = useApi()
      this.actingId = response.id
      try {
        await api<{ status: string }>(API.client.responseAcknowledgeDate(response.id), { method: 'POST' })
        const acknowledgedAt = new Date().toISOString()
        for (const item of this.items) {
          if (item.request_id === response.request_id) {
            item.date_updated = false
            item.date_acknowledged_at = acknowledgedAt
          }
        }
      } finally {
        this.actingId = null
      }
    },
  async reply(response: ClientQuoteResponse, payload: ClientReplyPayload) {
      const { api } = useApi()
      this.actingId = response.id
      try {
        await api(API.client.responseReply(response.id), { method: 'POST', body: payload })
        this.upsert({ id: response.id, latest_message: payload.message })
      } finally {
        this.actingId = null
      }
    },
  },
})
