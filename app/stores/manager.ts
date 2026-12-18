import { defineStore } from 'pinia'
import { uniquePartnerClients, upsertPartnerClient } from '~/utils/partner-clients'
import { useApi } from '~/composables/useApi'
import { API } from '~/shared/api-paths'
import { normalizeApiList, getApiErrorMessage } from '~/shared/api'
import { handoverErrorMessage } from '~/shared/handover'
import type {
  ArtworkWorkflow,
  CanonicalJobResult,
  JobOverrideRequest,
  JobOverrideResult,
  ManagerClientLinkResult,
  ManagerClientLinkStatus,
  ManagerClientRequestResult,
  ManagerDispatchResult,
  ManagerJobDetailPayload,
  ManagerJobRow,
  ManagerMarketRate,
  ManagerPricingShop,
  ManagerQuotePrefill,
  ManagerQuotePricingPreview,
  ManagerQuoteRow,
  ManagerPrepareResult,
  ManagerSendToClientResult,
  PartnerClientLookupResult,
  PartnerClientRow,
  PartnerProductionShopRow,
  PartnerProfileRecord,
  ServerListMeta,
} from '~/shared/types'
import { FUNNEL_EVENTS, trackFunnel } from '~/shared/funnel'

interface ShopOptionResult extends ManagerPricingShop {
  shop_id: number
}

interface ShopOptionsResponse {
  product_type?: string
  summary?: string
  missing_fields?: string[]
  results?: ShopOptionResult[]
  matched_count?: number
  results_count?: number
  pricing_snapshot?: Record<string, unknown> | null
  spec_snapshot?: Record<string, unknown> | null
}

/**
 * Print-manager (partner) quote-prep workspace.
 *
 * Managers broker a client's quote request to production shops, preview the
 * margin, then prepare and send the priced offer back to the client.
 */
export const useManagerStore = defineStore('manager', {
  state: () => ({
    quotes: [] as ManagerQuoteRow[],
    activeQuote: null as ManagerQuoteRow | null,
    prefill: null as ManagerQuotePrefill | null,
    shopOptions: null as ShopOptionsResponse | null,
    pricingPreview: null as ManagerQuotePricingPreview | null,
    marketRates: [] as ManagerMarketRate[],
    profile: null as PartnerProfileRecord | null,
    defaultMarkupRate: 0.75 as number,
    jobs: [] as ManagerJobRow[],
    activeJob: null as ManagerJobRow | null,
    activeJobSettlement: null as Record<string, unknown> | null,
    activeJobCanonical: null as CanonicalJobResult | null,
    overridePreview: null as JobOverrideResult | null,
    clients: [] as PartnerClientRow[],
    calculatorQuotes: [] as Array<Record<string, unknown>>,
    calculatorQuotesLoaded: false,
    calculatorQuotesLoading: false,
    calculatorQuotesError: '' as string,
    moneySummary: null as Record<string, unknown> | null,
    moneySummaryLoading: false,
    moneySummaryError: '' as string,
    editingCalculatorQuote: null as Record<string, unknown> | null,
    productionShops: [] as PartnerProductionShopRow[],
    loading: false,
    detailLoading: false,
    saving: false,
    error: '' as string,
  }),
  getters: {
    markupPercent: state => Number(state.profile?.default_markup_pct ?? (state.defaultMarkupRate * 100).toFixed(2)),
    /** True only once the server explicitly reports this manager as unverified. */
    isUnverified: (state) => {
      const profile = state.profile
      if (!profile) return false
      if (typeof profile.manager_verified === 'boolean') return !profile.manager_verified
      const status = String(profile.verification_status || '').toLowerCase()
      return status === 'pending' || status === 'rejected'
    },

    hasQuotes: (state) => state.quotes.length > 0,
    hasJobs: (state) => state.jobs.length > 0,
    eligibleShops: (state): ManagerPricingShop[] =>
      (state.pricingPreview?.eligible_shops ?? state.shopOptions?.results ?? []).filter(
        (shop) => shop.eligible !== false,
      ),
  },
  actions: {
    async fetchQuotes() {
      const { api } = useApi()
      this.loading = true
      this.error = ''
      try {
        const payload = await api<{ results?: ManagerQuoteRow[] } | ManagerQuoteRow[]>(API.partner.quotes)
        this.quotes = normalizeApiList(payload) as ManagerQuoteRow[]
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't load the quote workload.")
      } finally {
        this.loading = false
      }
    },
    /** Live desk (1.5): merge changed rows in place without a loading flip. */
    mergeQuotesInPlace(rows: ManagerQuoteRow[]) {
      const byId = new Map(rows.map(row => [row.id, row]))
      for (let index = 0; index < this.quotes.length; index += 1) {
        const updated = byId.get(this.quotes[index]!.id)
        if (updated) this.quotes[index] = updated
      }
      for (const row of rows) {
        if (!this.quotes.some(item => item.id === row.id)) this.quotes.push(row)
      }
    },
    mergeJobsInPlace(rows: ManagerJobRow[]) {
      const byId = new Map(rows.map(row => [row.id, row]))
      for (let index = 0; index < this.jobs.length; index += 1) {
        const updated = byId.get(this.jobs[index]!.id)
        if (updated) this.jobs[index] = updated
      }
      for (const row of rows) {
        if (!this.jobs.some(item => item.id === row.id)) this.jobs.push(row)
      }
    },
    async refreshQuotesInPlace() {
      const { api } = useApi()
      const payload = await api<{ results?: ManagerQuoteRow[] } | ManagerQuoteRow[]>(API.partner.quotes)
      this.mergeQuotesInPlace(normalizeApiList(payload) as ManagerQuoteRow[])
    },
    async refreshQuote(id: number) {
      const { api } = useApi()
      const payload = await api<{ quote?: ManagerQuoteRow } | ManagerQuoteRow>(API.partner.quote(id))
      const row = (payload && !Array.isArray(payload) && 'quote' in payload ? payload.quote : payload) as ManagerQuoteRow | null
      if (!row || typeof row !== 'object' || typeof row.id !== 'number') return null
      const index = this.quotes.findIndex(item => item.id === row.id)
      if (index >= 0) this.quotes[index] = row
      else this.quotes.push(row)
      return row
    },
    async refreshJob(id: number) {
      const { api } = useApi()
      const payload = await api<{ job?: ManagerJobRow } | ManagerJobRow>(API.partner.job(id))
      const row = (payload && !Array.isArray(payload) && 'job' in payload ? payload.job : payload) as ManagerJobRow | null
      if (!row || typeof row !== 'object' || typeof row.id !== 'number') return null
      const index = this.jobs.findIndex(job => job.id === row.id)
      if (index >= 0) this.jobs[index] = row
      else this.jobs.push(row)
      return row
    },
    async refreshJobsInPlace() {
      const { api } = useApi()
      const payload = await api<{ results?: ManagerJobRow[] } | ManagerJobRow[]>(API.partner.jobs)
      this.mergeJobsInPlace(normalizeApiList(payload) as ManagerJobRow[])
    },
    async fetchQuote(id: number) {
      const { api } = useApi()
      this.detailLoading = true
      this.error = ''
      try {
        const payload = await api<{ quote?: ManagerQuoteRow } | ManagerQuoteRow>(API.partner.quote(id))
        const row = (payload && !Array.isArray(payload) && 'quote' in payload ? payload.quote : payload) as ManagerQuoteRow
        this.activeQuote = row ?? null
        this.markReadLocally('quotes', id, this.activeQuote)
        return this.activeQuote
      } catch (error) {
        this.activeQuote = null
        this.error = getApiErrorMessage(error, "We couldn't load that quote.")
        return null
      } finally {
        this.detailLoading = false
      }
    },
    /* law 7.11 — opening a row fetches its detail, which marks it read for this
       viewer on the backend. Mirror that cleared state onto the list row so the
       unread marker disappears without losing the row's group or attention flag. */
    markReadLocally(collection: 'quotes' | 'jobs', id: number, source: ServerListMeta | null) {
      const list = collection === 'quotes' ? this.quotes : this.jobs
      const row = list.find((item) => item.id === id)
      if (!row) return
      row.unread = source?.unread ?? false
      row.viewer_read_at = source?.viewer_read_at ?? row.viewer_read_at ?? null
    },
    /** Touch/tap a card: clear the badge now and let the detail endpoint persist the read state. */
    async markRead(collection: 'quotes' | 'jobs', id: number) {
      this.markReadLocally(collection, id, { unread: false })
      try {
        const { api } = useApi()
        await api(collection === 'quotes' ? API.partner.quote(id) : API.partner.job(id))
      } catch {
        /* Read tracking is best-effort; the list remains usable offline. */
      }
    },
    async fetchPrefill(id: number) {
      const { api } = useApi()
      this.error = ''
      try {
        this.prefill = await api<ManagerQuotePrefill>(API.partner.prefill(id))
        return this.prefill
      } catch (error) {
        this.prefill = null
        this.error = getApiErrorMessage(error, "We couldn't load the request details.")
        return null
      }
    },
    async fetchShopOptions(id: number, body: Record<string, unknown> = {}) {
      const { api } = useApi()
      this.saving = true
      this.error = ''
      try {
        this.shopOptions = await api<ShopOptionsResponse>(API.partner.shopOptions(id), {
          method: 'POST',
          body,
        })
        return this.shopOptions
      } catch (error) {
        this.shopOptions = null
        this.error = getApiErrorMessage(error, "We couldn't fetch production options.")
        return null
      } finally {
        this.saving = false
      }
    },
    async previewPricing(id: number, body: Record<string, unknown>) {
      const { api } = useApi()
      this.saving = true
      this.error = ''
      try {
        this.pricingPreview = await api<ManagerQuotePricingPreview>(API.partner.previewPricing(id), {
          method: 'POST',
          body,
        })
        return this.pricingPreview
      } catch (error) {
        this.pricingPreview = null
        this.error = getApiErrorMessage(error, "We couldn't calculate the margin.")
        return null
      } finally {
        this.saving = false
      }
    },
    async prepare(id: number, body: { shop: number; pricing_snapshot: Record<string, unknown>; markup_pct: number | string }) {
      const { api } = useApi()
      this.saving = true
      this.error = ''
      try {
        const result = await api<ManagerPrepareResult>(API.partner.prepare(id), { method: 'POST', body })
        return result
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't prepare the quote.")
        return null
      } finally {
        this.saving = false
      }
    },
    /** Law 45-48: price in the calculator, add the client, send one quote. */
    async createCalculatorQuote(body: Record<string, unknown>) {
      const { api } = useApi()
      this.saving = true
      this.error = ''
      try {
        const result = await api<Record<string, unknown>>(API.partner.calculatorQuotes, {
          method: 'POST',
          body,
        })
        trackFunnel(FUNNEL_EVENTS.QUOTE_SENT, { quote_id: Number(result?.id || 0) })
        return result
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't send that quote.")
        throw error
      } finally {
        this.saving = false
      }
    },
    /** Law 45-48: the manager's own calculator quotes, newest first. */
    async fetchCalculatorQuotes() {
      const { api } = useApi()
      this.calculatorQuotesLoading = true
      this.calculatorQuotesError = ''
      try {
        const payload = await api<{ results?: Array<Record<string, unknown>> }>(API.partner.calculatorQuotes)
        this.calculatorQuotes = normalizeApiList(payload) as Array<Record<string, unknown>>
        this.calculatorQuotesLoaded = true
        return this.calculatorQuotes
      } catch (error) {
        this.calculatorQuotesError = getApiErrorMessage(error, "We couldn't load your calculator quotes.")
        return []
      } finally {
        this.calculatorQuotesLoading = false
      }
    },
    /** Live desk (1.5): silent calculator-quote list merge preserving scroll. */
    mergeCalculatorQuotesInPlace(rows: Array<Record<string, unknown>>) {
      const idOf = (row: Record<string, unknown>) => Number(row.id)
      const byId = new Map(rows.filter(row => Number.isFinite(idOf(row))).map(row => [idOf(row), row]))
      for (let index = 0; index < this.calculatorQuotes.length; index += 1) {
        const updated = byId.get(idOf(this.calculatorQuotes[index]!))
        if (updated) this.calculatorQuotes[index] = updated
      }
      for (const row of rows) {
        const id = idOf(row)
        if (!Number.isFinite(id) || !this.calculatorQuotes.some(item => idOf(item) === id)) this.calculatorQuotes.push(row)
      }
    },
    async refreshCalculatorQuotesInPlace() {
      const { api } = useApi()
      const payload = await api<{ results?: Array<Record<string, unknown>> }>(API.partner.calculatorQuotes)
      this.mergeCalculatorQuotesInPlace(normalizeApiList(payload) as Array<Record<string, unknown>>)
      this.calculatorQuotesLoaded = true
    },
    /** Law 49-51: earnings totals for the signed-in manager (range 7d/30d/all). */
    async fetchMoneySummary(range = '30d') {
      const { api } = useApi()
      this.moneySummaryLoading = true
      this.moneySummaryError = ''
      try {
        this.moneySummary = await api<Record<string, unknown>>(API.partner.moneySummary, {
          query: { range },
        })
        return this.moneySummary
      } catch (error) {
        this.moneySummaryError = getApiErrorMessage(error, "We couldn't load your earnings.")
        return null
      } finally {
        this.moneySummaryLoading = false
      }
    },
    /** Live calculator money preview (single server fee function). */
    async fetchMoneyPreview(body: Record<string, unknown>) {
      const { api } = useApi()
      return await api<Record<string, unknown>>(API.partner.moneyPreview, { method: 'POST', body })
    },
    /** Send-to-client sheet: the speed card price, printer cost and ready-by for one speed. */
    async fetchSpeedOption(body: Record<string, unknown>) {
      const { api } = useApi()
      return await api<Record<string, unknown>>(API.partner.calculatorSpeedOption, { method: 'POST', body })
    },
    /** Manager-only printer pricing for a calculator spec (production matches). */
    async fetchProductionMatches(body: Record<string, unknown>) {
      const { api } = useApi()
      return await api<Record<string, unknown>>(API.partner.productionMatches, { method: 'POST', body })
    },
    async resendCalculatorQuote(id: number) {
      const { api } = useApi()
      return await api<Record<string, unknown>>(API.partner.calculatorQuoteResend(id), { method: 'POST', body: {} })
    },
    async reviseCalculatorQuote(id: number, body: Record<string, unknown>) {
      const { api } = useApi()
      this.saving = true
      this.error = ''
      try {
        return await api<Record<string, unknown>>(API.partner.calculatorQuoteRevise(id), { method: 'POST', body })
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't create the new version.")
        throw error
      } finally {
        this.saving = false
      }
    },
    async sendToClient(id: number, body: Record<string, unknown> = {}) {
      const { api } = useApi()
      this.saving = true
      this.error = ''
      try {
        const result = await api<ManagerSendToClientResult>(API.partner.sendToClient(id), {
          method: 'POST',
          body,
        })
        const row = this.quotes.find((quote) => quote.id === id)
        if (row) row.status = 'sent'
        trackFunnel(FUNNEL_EVENTS.QUOTE_SENT, { quote_id: id })
        return result
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't send the quote to the client.")
        return null
      } finally {
        this.saving = false
      }
    },
    /** Ask the server whether a phone is already a Printy client (law 8). The
     *  answer is deliberately thin — status only — so the send step can label an
     *  existing client and stop offering to claim them. */
    async lookupPartnerClient(phone: string) {
      const { api } = useApi()
      this.error = ''
      const trimmed = String(phone || '').trim()
      if (!trimmed) return null
      try {
        return await api<PartnerClientLookupResult>(API.partner.clientLookup, {
          query: { phone: trimmed },
        })
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't check that phone number.")
        return null
      }
    },
    async attachClient(id: number, body: Record<string, unknown>) {
      const { api } = useApi()
      this.saving = true
      this.error = ''
      try {
        return await api(API.partner.attachClient(id), { method: 'POST', body })
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't attach the offline client.")
        return null
      } finally {
        this.saving = false
      }
    },
    /* law 10.5 — add a client inside request creation. A manager enters the
       client's name and phone and confirms the client permits contact; the
       request is recorded as originated by the manager. */
    async createClientRequest(body: {
      name: string
      phone: string
      contact_permitted: boolean
      email?: string
      company?: string
      notes?: string
      delivery_preference?: string
      details?: Record<string, unknown>
    }) {
      const { api } = useApi()
      this.saving = true
      this.error = ''
      try {
        return await api<ManagerClientRequestResult>(API.clientPortal.managerCreateRequest, {
          method: 'POST',
          body,
        })
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't create that client's request.")
        return null
      } finally {
        this.saving = false
      }
    },
    /* law 10.6 — create (or replace) the signed single-job link and deliver it.
       Calling this again is the manager's "resend". */
    async createClientLink(id: number) {
      const { api } = useApi()
      this.saving = true
      this.error = ''
      try {
        return await api<ManagerClientLinkResult>(API.clientPortal.managerLink(id), { method: 'POST', body: {} })
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't create the client link.")
        return null
      } finally {
        this.saving = false
      }
    },
    /* law 10.6 — read the current link's status (sent/viewed/expired/revoked)
       from backend fields; nothing is derived client-side. */
    async fetchClientLinkStatus(id: number) {
      const { api } = useApi()
      try {
        return await api<ManagerClientLinkStatus>(API.clientPortal.managerLink(id))
      } catch {
        return null
      }
    },
    async revokeClientLink(linkId: number) {
      const { api } = useApi()
      this.saving = true
      this.error = ''
      try {
        return await api<{ detail: string; link_id: number; revoked_at: string }>(
          API.clientPortal.managerRevokeLink(linkId),
          { method: 'POST', body: {} },
        )
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't revoke the client link.")
        return null
      } finally {
        this.saving = false
      }
    },
    async fetchMarketRates() {
      const { api } = useApi()
      this.error = ''
      try {
        const payload = await api<{ results?: ManagerMarketRate[]; default_markup_rate?: string | number | null } | ManagerMarketRate[]>(API.partner.marketRates)
        this.marketRates = normalizeApiList(payload) as ManagerMarketRate[]
        const rate = payload && !Array.isArray(payload) ? Number(payload.default_markup_rate) : NaN
        if (!this.profile && Number.isFinite(rate) && rate > 0) {
          this.defaultMarkupRate = rate
        }
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't load market rates.")
      }
    },
    async fetchProfile() {
      const { api } = useApi()
      this.error = ''
      try {
        const payload = await api<PartnerProfileRecord>(API.partner.profile)
        this.profile = payload ?? null
        const rate = Number(payload?.default_markup_rate)
        // A stored 0 means "no usable default"; the minimum allowed markup is
        // 5%, so keep the workspace default instead of pricing at zero.
        if (Number.isFinite(rate) && rate > 0) {
          this.defaultMarkupRate = rate
        }
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't load your manager profile.")
      }
    },
    async saveDefaultMarkup(rate: number) {
      const { api } = useApi()
      this.saving = true
      this.error = ''
      try {
        const payload = await api<PartnerProfileRecord>(API.partner.profile, {
          method: 'PATCH',
          body: { default_markup_rate: (Number(rate) / 100).toFixed(4) },
        })
        const saved = Number(payload?.default_markup_rate)
        if (Number.isFinite(saved)) {
          this.profile = payload
          this.defaultMarkupRate = saved
        }
        return payload
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't save your default markup.")
        return null
      } finally {
        this.saving = false
      }
    },
    async fetchJobs() {
      const { api } = useApi()
      this.loading = true
      this.error = ''
      try {
        const payload = await api<{ results?: ManagerJobRow[] } | ManagerJobRow[]>(API.partner.jobs)
        this.jobs = normalizeApiList(payload) as ManagerJobRow[]
        return this.jobs
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't load jobs in progress.")
        return []
      } finally {
        this.loading = false
      }
    },
    async fetchJob(id: number) {
      const { api } = useApi()
      this.detailLoading = true
      this.error = ''
      try {
        const payload = await api<ManagerJobDetailPayload | ManagerJobRow>(API.partner.job(id))
        const row = (payload && !Array.isArray(payload) && 'job' in payload ? payload.job : payload) as ManagerJobRow
        this.activeJob = row ?? null
        this.activeJobSettlement = (payload as ManagerJobDetailPayload).settlement ?? null
        this.activeJobCanonical = (payload as ManagerJobDetailPayload).canonical ?? null
        this.markReadLocally('jobs', id, this.activeJob)
        return this.activeJob
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't load that job.")
        return null
      } finally {
        this.detailLoading = false
      }
    },
    async declineQuote(id: number, reason: string) {
      const { api } = useApi()
      this.saving = true
      this.error = ''
      try {
        const result = await api<{ status: string; reason: string }>(API.partner.declineQuote(id), {
          method: 'POST',
          body: { reason },
        })
        const row = this.quotes.find((quote) => quote.id === id)
        if (row) row.raw_status = result.status
        if (this.activeQuote?.id === id) this.activeQuote.raw_status = result.status
        return result
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't decline that request.")
        return null
      } finally {
        this.saving = false
      }
    },
    async dispatchJob(id: number, shopId?: number | null) {
      const { api } = useApi()
      this.saving = true
      this.error = ''
      try {
        const result = await api<ManagerDispatchResult>(API.partner.dispatch(id), {
          method: 'POST',
          body: shopId ? { shop_id: shopId } : {},
        })
        const row = this.jobs.find((job) => job.id === id)
        if (row && result?.dispatched) {
          row.dispatched_at = result.dispatched_at ?? null
          row.assignment_status = result.assignment_status ?? row.assignment_status
          row.assigned_shop_id = Number(result.shop_id ?? row.assigned_shop_id ?? 0) || null
          row.assigned_shop_name = result.shop_name ?? row.assigned_shop_name
        }
        return result
      } catch (error) {
        this.error = getApiErrorMessage(error as Error, "We couldn't dispatch that job.")
        return null
      } finally {
        this.saving = false
      }
    },
    /** QA BUG-006: dispatch needs the handover code that goes with the parcel. */
    async markDelivered(id: number, handoverCode: string, note = '') {
      const { api } = useApi()
      this.saving = true
      this.error = ''
      try {
        const result = await api<Record<string, unknown>>(API.managedJobs.markDelivered(id), {
          method: 'POST',
          body: { handover_code: handoverCode, note },
        })
        const row = this.jobs.find((job) => job.id === id)
        if (row) row.status = String(result?.status ?? 'delivered')
        if (this.activeJob?.id === id) this.activeJob.status = row?.status ?? 'delivered'
        return result
      } catch (error) {
        this.error = handoverErrorMessage(error, "We couldn't mark that job dispatched.")
        return null
      } finally {
        this.saving = false
      }
    },
    async artworkWorkflow(
      id: number,
      action: 'manager_accept' | 'manager_holds' | 'manager_decline',
      body: { note?: string; reason?: string } = {},
    ) {
      const { api } = useApi()
      this.saving = true
      this.error = ''
      try {
        const payload = await api<{ artwork_workflow: ArtworkWorkflow }>(
          API.managedJobs.artworkWorkflow(id),
          { method: 'POST', body: { action, ...body } },
        )
        const row = this.jobs.find((job) => job.id === id)
        if (row && payload?.artwork_workflow) row.artwork_workflow = payload.artwork_workflow
        if (this.activeJob?.id === id && payload?.artwork_workflow) {
          this.activeJob.artwork_workflow = payload.artwork_workflow
        }
        return true
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't update the artwork status.")
        return false
      } finally {
        this.saving = false
      }
    },
    async requestArtworkConfirmation(id: number, note = '') {
      const { api } = useApi()
      this.saving = true
      this.error = ''
      try {
        const payload = await api<{ artwork_confirmation: ManagerJobRow['artwork_confirmation'] }>(
          API.managedJobs.artworkConfirmationRequest(id),
          { method: 'POST', body: { note } },
        )
        const row = this.jobs.find((job) => job.id === id)
        if (row && payload?.artwork_confirmation) row.artwork_confirmation = payload.artwork_confirmation
        if (this.activeJob?.id === id && payload?.artwork_confirmation) {
          this.activeJob.artwork_confirmation = payload.artwork_confirmation
        }
        return true
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't request the client's artwork approval.")
        return false
      } finally {
        this.saving = false
      }
    },
    async previewJobOverride(id: number, body: JobOverrideRequest) {
      const { api } = useApi()
      this.saving = true
      this.error = ''
      try {
        this.overridePreview = await api<JobOverrideResult>(API.partner.jobOverridePreview(id), {
          method: 'POST',
          body,
        })
        return this.overridePreview
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't preview that adjustment.")
        return null
      } finally {
        this.saving = false
      }
    },
    async saveJobOverride(id: number, body: JobOverrideRequest) {
      const { api } = useApi()
      this.saving = true
      this.error = ''
      try {
        const result = await api<JobOverrideResult>(API.partner.jobOverride(id), { method: 'POST', body })
        if (result?.manager) {
          this.activeJobCanonical = result.manager
        }
        return result
      } catch (error) {
        this.error = getApiErrorMessage(error as Error, "We couldn't save that adjustment.")
        return null
      } finally {
        this.saving = false
      }
    },
    async fetchClients(search = '') {
      const { api } = useApi()
      this.loading = true
      this.error = ''
      try {
        const payload = await api<{ results?: PartnerClientRow[] } | PartnerClientRow[]>(API.partner.clients, {
          query: search ? { search } : undefined,
        })
        this.clients = uniquePartnerClients(normalizeApiList(payload) as PartnerClientRow[])
        return this.clients
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't load your clients.")
        return []
      } finally {
        this.loading = false
      }
    },
    async createClient(body: { name: string; phone?: string; email?: string; company?: string }) {
      const { api } = useApi()
      this.saving = true
      this.error = ''
      try {
        const created = await api<PartnerClientRow>(API.partner.clients, { method: 'POST', body })
        this.clients = upsertPartnerClient(this.clients, created)
        return created
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't create that client.")
        return null
      } finally {
        this.saving = false
      }
    },
    async fetchProductionShops() {
      const { api } = useApi()
      this.loading = true
      this.error = ''
      try {
        const payload = await api<{ results?: PartnerProductionShopRow[] } | PartnerProductionShopRow[]>(API.partner.productionShops)
        this.productionShops = normalizeApiList(payload) as PartnerProductionShopRow[]
        return this.productionShops
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't load production shops.")
        return []
      } finally {
        this.loading = false
      }
    },
  },
})
