import { defineStore } from 'pinia'
import {
  buildClientSnapshot,
  buildDraftTitle,
} from '~/shared/quote-handoff'
import {
  isSpec,
  makeDefaultSpec,
  normalizeSpec,
  type CalculatorSpec,
} from '~/shared/calculator-spec'
import { buildPublicPreviewPayload } from '~/shared/calculator-spec'
import { isCalculatorProductAvailable, type CalculatorConfig, type CalculatorProductConfig } from '~/shared/calculator-config'
import { defaultPaperPatch, paperSelectionMissing } from '~/constants/design/calculator-tiers'
import { useApi } from '~/composables/useApi'
import { useAuthStore } from '~/stores/auth'
import { API } from '~/shared/api-paths'
import { safeTrim } from '~/shared/text'
import { checkQuantityInput } from '~/shared/quantity'
import { deliverySnapshot } from '~/shared/quote-flow'
import type {
  BuyerQuoteItem,
  CalculatorDraft,
  GuestArtworkUpload,
  QuoteRequestSummary,
  ServerCalculatorPreview,
} from '~/shared/types'

const STORAGE_KEY = 'printy_calculator'
const SESSION_KEY = 'printy_guest_session'
const PENDING_DRAFT_KEY = 'printy_pending_draft'
const PENDING_MANAGER_KEY = 'printy_pending_manager'
const PENDING_INTAKE_KEY = 'printy_pending_intake'

function productFor(config: CalculatorConfig | null, spec: CalculatorSpec | null): CalculatorProductConfig | null {
  if (!config || !spec?.product_type) return null
  return config.products.find(product => product.key === spec.product_type) ?? null
}

/** A restored or fresh spec always starts on a real paper, never a hidden default. */
function ensurePaperSelection(
  spec: CalculatorSpec,
  product: CalculatorProductConfig | null,
  config: CalculatorConfig | null,
): CalculatorSpec {
  if (!product || !paperSelectionMissing(product, spec)) return spec
  const patch = defaultPaperPatch(product, config)
  return patch ? { ...spec, ...patch } as CalculatorSpec : spec
}

export type PreviewStatus = 'idle' | 'loading' | 'ready' | 'error'

/** What the buyer adds to a quote request besides the spec. */
export interface QuoteRequestDetails {
  reorder?: { draftId: number; manager: PendingManagerSelection | null }
  deliveryAddress?: string | null
  artworkWithManager?: boolean
}
export type ConfigStatus = 'idle' | 'loading' | 'ready' | 'error'

interface PendingDraft {
  id: number
  reference: string
}

export interface PendingManagerSelection {
  /** Public manager UUID — the only identifier a signed-out buyer sees. */
  publicId: string
  name: string
  /** Present only when an authenticated surface resolved a numeric id. */
  id?: number
}

export interface PendingIntake {
  draftId: number
  managerPublicId: string
  managerName: string
}

export interface CalculatorArtworkRef {
  token: string
  filename: string
}

export interface PreviewState {
  preview: ServerCalculatorPreview | null
  previewStatus: PreviewStatus
  previewError: string
}

function draftBody(
  spec: CalculatorSpec,
  preview: ServerCalculatorPreview | null,
  config: CalculatorConfig | null,
  artwork?: CalculatorArtworkRef | null,
) {
  return {
    title: buildDraftTitle(spec, config),
    calculator_inputs_snapshot: spec,
    pricing_snapshot: buildClientSnapshot(spec, preview, config),
    ...(artwork?.token
      ? { artwork_token: artwork.token, artwork_filename: artwork.filename }
      : {}),
  }
}

/**
 * Public buy-side calculator store.
 *
 * Source of truth is the backend: products/sizes/papers/finishings come from
 * `GET /calculator/config/` and the price comes exclusively from
 * `POST /calculator/public-preview/` (median of matched production options).
 * No local pricing engine is consulted.
 */
/** A preview that has not answered by then is reported, not left spinning. */
export const PREVIEW_TIMEOUT_MS = 20_000
const PREVIEW_TIMEOUT_MESSAGE = 'Live prices are taking too long. Please try again.'
// Only the newest preview request may update the panel; earlier responses
// that land late are dropped.
let previewSequence = 0

export const useCalculatorStore = defineStore('calculator', {
  state: () => ({
    spec: null as CalculatorSpec | null,
    config: null as CalculatorConfig | null,
    configStatus: 'idle' as ConfigStatus,
    configError: '' as string,
    preview: null as ServerCalculatorPreview | null,
    /** The exact spec the current preview was priced for, so speed cards can
     *  rebase onto the standard tier even while a newer spec is debouncing. */
    previewSpec: null as CalculatorSpec | null,
    previewStatus: 'idle' as PreviewStatus,
    previewError: '' as string,
    /** Validation message for the quantity box; while set, no preview is requested. */
    quantityError: '' as string,
    /** Validation message for paper; while set, no price is shown. */
    paperError: '' as string,
    /** A saved draft the buyer reopened from "My quotes"; the next request
     *  updates and sends that draft instead of creating a second one. */
    editingDraftId: null as number | null,
    /** Live desk (1.5): the unified buyer quote feed lives in the store so
     *  silent per-change refreshes update the page in place. */
    buyerQuotes: [] as BuyerQuoteItem[],
  }),
  getters: {
    selectableProducts: state => (state.config?.products ?? []).filter(p => isCalculatorProductAvailable(p)),
    canPrice: (state): boolean => Boolean(state.preview?.can_calculate && state.preview.display_price_text),
    previewMedian: (state): number | null => {
      const median = state.preview?.market_range?.median
      if (median === null || median === undefined || median === '') {
        return null
      }
      const n = typeof median === 'number' ? median : Number(median)
      return Number.isFinite(n) ? n : null
    },
  },
  actions: {
    restore(): CalculatorSpec | null {
      if (!import.meta.client) {
        return this.spec
      }
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY)
        if (raw) {
          const parsed = JSON.parse(raw) as unknown
          if (isSpec(parsed)) {
            this.spec = parsed
          }
        }
      } catch {
        /* ignore malformed storage */
      }
      return this.spec
    },
    persist(spec: CalculatorSpec) {
      this.spec = spec
      if (import.meta.client) {
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(spec))
        } catch {
          /* storage unavailable — degrade gracefully */
        }
      }
    },
    setSpec(spec: CalculatorSpec) {
      this.persist(spec)
      if (!paperSelectionMissing(productFor(this.config, spec), spec)) this.paperError = ''
    },
    setQuantityError(message: string) {
      this.quantityError = message
      if (message) {
        // Never show a price for a quantity the buyer did not ask for.
        previewSequence += 1
        this.preview = null
        this.previewSpec = null
        this.previewStatus = 'idle'
        this.previewError = ''
      }
    },
    setPaperError(message: string) {
      this.paperError = message
      if (message) {
        previewSequence += 1
        this.preview = null
        this.previewSpec = null
        this.previewStatus = 'idle'
        this.previewError = ''
      }
    },
    clear() {
      this.spec = null
      this.preview = null
      this.previewSpec = null
      this.previewStatus = 'idle'
      this.previewError = ''
      this.quantityError = ''
      this.paperError = ''
      this.editingDraftId = null
      if (import.meta.client) {
        try {
          window.localStorage.removeItem(STORAGE_KEY)
        } catch {
          /* noop */
        }
      }
    },
    /**
     * Loads the calculator configuration (products, sizes, papers, finishings,
     * defaults) from the backend. The config is the single source of truth.
     */
    async loadConfig(force = false): Promise<void> {
      if (this.config && !force) {
        this.configStatus = 'ready'
        return
      }
      if (this.configStatus === 'loading') {
        return
      }
      this.configStatus = 'loading'
      this.configError = ''
      try {
        const { api } = useApi()
        const config = await api<CalculatorConfig>(API.calculator.config, { auth: false })
        this.config = config
        this.configStatus = 'ready'
        this.ensureAvailableProduct()
      } catch (error) {
        this.configStatus = 'error'
        this.configError = 'We could not load the calculator right now.'
        throw error
      }
    },
    /**
     * If the product already in the calculator is no longer offered (paused
     * or no printer can price it), move to the first priceable product rather
     * than leaving a dead product active. Historical quotes keep their data.
     */
    ensureAvailableProduct() {
      if (!this.config || !this.spec) return
      if (this.selectableProducts.some(p => p.key === this.spec?.product_type)) return
      const first = this.selectableProducts[0]
      if (first) this.setProduct(first.key)
      else this.clear()
    },
    /** Only new calculators use this list; saved quote snapshots retain the full config. */
    restoreSelection() {
      const restored = this.restore()
      if (this.selectableProducts.some(p => p.key === restored?.product_type)) {
        const product = productFor(this.config, restored)
        const repaired = restored ? ensurePaperSelection(restored, product, this.config) : restored
        if (repaired && repaired !== restored) this.persist(repaired)
        return
      }
      const first = this.selectableProducts[0]
      if (first) this.setProduct(first.key)
      else this.clear()
    },
    async reloadConfig(): Promise<void> {
      await this.loadConfig(true)
      if (!this.selectableProducts.some(p => p.key === this.spec?.product_type)) {
        this.restoreSelection()
      }
      await this.refreshPreview()
    },
    /** Starts a fresh spec for a product using the backend's default values. */
    setProduct(productKey: string, previous?: CalculatorSpec | null): void {
      if (!this.config) {
        return
      }
      const candidate = this.config.products.find((p) => p.key === productKey) ?? null
      if (!candidate || candidate.available === false || candidate.muted === true) {
        return
      }
      const product = candidate
      const next = ensurePaperSelection(makeDefaultSpec(product, this.config, previous), product, this.config)
      this.persist(next)
      this.quantityError = ''
      this.paperError = ''
      this.preview = null
      this.previewSpec = null
      this.previewStatus = 'idle'
      this.previewError = ''
    },
    /** Re-normalizes a restored/server snapshot against a product + config. */
    adoptSpec(raw: unknown, productKey: string, fallback?: CalculatorSpec | null): CalculatorSpec {
      const product = this.config ? this.config.products.find((p) => p.key === productKey) ?? null : null
      const next = normalizeSpec(raw, product, this.config, fallback)
      this.persist(next)
      return next
    },
    /**
     * Refreshes the server-verified estimate for the current spec. This is the
     * only price source — the median of matched production options.
     */
    async refreshPreview(spec?: CalculatorSpec): Promise<ServerCalculatorPreview | null> {
      const target = spec ?? this.spec
      const product = productFor(this.config, target)
      if (paperSelectionMissing(product, target)) {
        // No paper means no price: never let the server price an implicit stock.
        previewSequence += 1
        this.preview = null
        this.previewSpec = null
        this.previewStatus = 'idle'
        this.previewError = ''
        this.paperError = 'Choose paper to see a price.'
        return null
      }
      this.paperError = ''
      const payload = buildPublicPreviewPayload(target)
      if (!payload) {
        this.preview = null
        this.previewSpec = null
        this.previewStatus = 'idle'
        this.previewError = ''
        return null
      }
      const quantity = checkQuantityInput(target?.quantity)
      if (!quantity.ok) {
        // Covers a bad value restored from localStorage too, not only typing.
        this.setQuantityError(quantity.message)
        return null
      }
      if (this.quantityError && !spec) {
        // The box shows an invalid quantity; do not price the stale one
        // behind it. CalculatorFields clears the error on a valid entry.
        return null
      }
      const sequence = ++previewSequence
      this.previewStatus = 'loading'
      this.previewError = ''
      let timer: ReturnType<typeof setTimeout> | null = null
      try {
        const { api } = useApi()
        // Authenticate when a session exists: the same endpoint projects
        // production/markup detail for managers and printers, while buyers and
        // guests still receive the unchanged public shape. A visitor with no
        // restored session (including a stale token cookie) must opt out of
        // auth instead of failing the client-side "session expired" guard.
        const signedIn = useAuthStore().isAuthenticated
        const request = api<ServerCalculatorPreview>(API.calculator.publicPreview, {
          method: 'POST',
          ...(signedIn ? {} : { auth: false }),
          body: payload,
        })
        const timeout = new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(PREVIEW_TIMEOUT_MESSAGE)), PREVIEW_TIMEOUT_MS)
        })
        const preview = await Promise.race([request, timeout])
        if (sequence !== previewSequence) {
          return null
        }
        this.preview = preview
        this.previewSpec = target ? { ...target } : null
        this.previewStatus = 'ready'
        return preview
      } catch (error) {
        if (sequence !== previewSequence) {
          return null
        }
        this.preview = null
        this.previewSpec = null
        this.previewStatus = 'error'
        this.previewError = error instanceof Error && error.message === PREVIEW_TIMEOUT_MESSAGE
          ? PREVIEW_TIMEOUT_MESSAGE
          : 'We could not reach the pricing network right now. Please try again.'
        throw error
      } finally {
        if (timer) clearTimeout(timer)
      }
    },
    /**
     * Fetches a preview for an alternate quantity without touching the live
     * preview. Used only for display-only quantity-ladder unit prices.
     */
    async previewFor(spec: CalculatorSpec): Promise<ServerCalculatorPreview | null> {
      const payload = buildPublicPreviewPayload(spec)
      if (!payload) {
        return null
      }
      const { api } = useApi()
      const signedIn = useAuthStore().isAuthenticated
      return api<ServerCalculatorPreview>(API.calculator.publicPreview, {
        method: 'POST',
        ...(signedIn ? {} : { auth: false }),
        body: payload,
      })
    },
    guestSessionKey(): string {
      if (!import.meta.client) {
        return ''
      }
      try {
        const existing = window.localStorage.getItem(SESSION_KEY)
        if (existing) {
          return existing
        }
        const created = typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? `gs_${crypto.randomUUID()}`
          : `gs_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`
        window.localStorage.setItem(SESSION_KEY, created)
        return created
      } catch {
        return `gs_${Date.now().toString(36)}`
      }
    },
    pendingDraft(): PendingDraft | null {
      if (!import.meta.client) {
        return null
      }
      try {
        const raw = window.localStorage.getItem(PENDING_DRAFT_KEY)
        if (!raw) {
          return null
        }
        const parsed = JSON.parse(raw) as { id?: unknown; reference?: unknown }
        return typeof parsed.id === 'number' && typeof parsed.reference === 'string'
          ? { id: parsed.id, reference: parsed.reference }
          : null
      } catch {
        return null
      }
    },
    rememberDraft(draft: CalculatorDraft) {
      if (!import.meta.client) {
        return
      }
      try {
        window.localStorage.setItem(PENDING_DRAFT_KEY, JSON.stringify({ id: draft.id, reference: draft.draft_reference }))
      } catch {
        /* noop */
      }
    },
    forgetPendingDraft() {
      if (!import.meta.client) {
        return
      }
      try {
        window.localStorage.removeItem(PENDING_DRAFT_KEY)
      } catch {
        /* noop */
      }
    },
    /**
     * Remembers which Print Manager a signed-out visitor picked, so the choice
     * survives login/sign-up and can be applied once the guest draft is claimed
     * (law 4.10). Every storage access is guarded — a locked-down browser must
     * never break the calculator.
     */
    pendingManagerSelection(): PendingManagerSelection | null {
      if (!import.meta.client) {
        return null
      }
      try {
        const raw = window.localStorage.getItem(PENDING_MANAGER_KEY)
        if (!raw) {
          return null
        }
        const parsed = JSON.parse(raw) as { publicId?: unknown; id?: unknown; name?: unknown }
        const publicId = typeof parsed.publicId === 'string' ? parsed.publicId : ''
        const numericId = typeof parsed.id === 'number' ? parsed.id : undefined
        if (!publicId && numericId === undefined) {
          return null
        }
        return {
          publicId,
          id: numericId,
          name: typeof parsed.name === 'string' ? parsed.name : '',
        }
      } catch {
        return null
      }
    },
    rememberManagerSelection(selection: PendingManagerSelection) {
      if (!import.meta.client) {
        return
      }
      try {
        window.localStorage.setItem(PENDING_MANAGER_KEY, JSON.stringify(selection))
      } catch {
        /* noop */
      }
    },
    forgetPendingManagerSelection() {
      if (!import.meta.client) {
        return
      }
      try {
        window.localStorage.removeItem(PENDING_MANAGER_KEY)
      } catch {
        /* noop */
      }
    },
    pendingIntake(): PendingIntake | null {
      if (!import.meta.client) {
        return null
      }
      try {
        const raw = window.localStorage.getItem(PENDING_INTAKE_KEY)
        if (!raw) {
          return null
        }
        const parsed = JSON.parse(raw) as {
          draftId?: unknown
          managerPublicId?: unknown
          managerName?: unknown
        }
        if (typeof parsed.draftId !== 'number') {
          return null
        }
        return {
          draftId: parsed.draftId,
          managerPublicId:
            typeof parsed.managerPublicId === 'string' ? parsed.managerPublicId : '',
          managerName: typeof parsed.managerName === 'string' ? parsed.managerName : '',
        }
      } catch {
        return null
      }
    },
    rememberPendingIntake(intake: PendingIntake) {
      if (!import.meta.client) {
        return
      }
      try {
        window.localStorage.setItem(PENDING_INTAKE_KEY, JSON.stringify(intake))
      } catch {
        /* noop */
      }
    },
    forgetPendingIntake() {
      if (!import.meta.client) {
        return
      }
      try {
        window.localStorage.removeItem(PENDING_INTAKE_KEY)
      } catch {
        /* noop */
      }
    },
    /**
     * Saves the visitor's spec as a server-side guest draft so it survives the
     * public calculator → sign-up journey and can be claimed on register.
     */
    async saveGuestDraft(spec: CalculatorSpec, preview: ServerCalculatorPreview | null, artwork?: CalculatorArtworkRef | null): Promise<CalculatorDraft> {
      const { api } = useApi()
      const draft = await api<CalculatorDraft>(API.quoteDrafts.guest, {
        method: 'POST',
        auth: false,
        body: {
          session_key: this.guestSessionKey(),
          ...draftBody(spec, preview, this.config, artwork),
        },
      })
      this.rememberDraft(draft)
      return draft
    },
    /**
     * Creates (or claims this browser's guest draft by session key) a server
     * draft for the authenticated buyer without sending it to shops yet, so the
     * buyer can choose a Print Manager through the intake flow.
     */
    async createDraft(spec: CalculatorSpec, preview: ServerCalculatorPreview | null, artwork?: CalculatorArtworkRef | null): Promise<CalculatorDraft> {
      const { api } = useApi()
      const draft = await api<CalculatorDraft>(API.quoteDrafts.list, {
        method: 'POST',
        body: {
          session_key: this.guestSessionKey(),
          ...draftBody(spec, preview, this.config, artwork),
        },
      })
      this.rememberDraft(draft)
      return draft
    },
    /** Updates a draft the buyer reopened, so sending never leaves a twin behind. */
    async updateDraft(draftId: number | string, spec: CalculatorSpec, preview: ServerCalculatorPreview | null, artwork?: CalculatorArtworkRef | null): Promise<CalculatorDraft> {
      const { api } = useApi()
      const draft = await api<CalculatorDraft>(API.quoteDrafts.detail(draftId), {
        method: 'PATCH',
        body: draftBody(spec, preview, this.config, artwork),
      })
      if (!draft.source_job_id) this.rememberDraft(draft)
      return draft
    },
    /**
     * The buyer CTA: save the spec and immediately submit the quote request to
     * a manager. A manager the buyer picked before signing up is honoured; the
     * rest are routed through Printy's own manager instead of waiting forever
     * in an unsent draft.
     */
    async requestQuote(
      spec: CalculatorSpec,
      preview: ServerCalculatorPreview | null,
      artwork?: CalculatorArtworkRef | null,
      details: QuoteRequestDetails = {},
    ) {
      // Reorders belong to the current route only, not the next ordinary new quote.
      const draftId = details.reorder?.draftId ?? this.editingDraftId
      const draft = draftId
        ? await this.updateDraft(draftId, spec, preview, artwork)
        : await this.createDraft(spec, preview, artwork)
      if (!details.reorder) this.editingDraftId = draft.id
      const pickedManager = details.reorder ? details.reorder.manager : this.pendingManagerSelection()
      const hasPickedManager = Boolean(pickedManager && (pickedManager.publicId || pickedManager.id))
      const quoteRequests = await this.sendDraft(
        draft.id,
        {
          ...(hasPickedManager && pickedManager
            ? {
                selectedManagerId: pickedManager.id ?? null,
                selectedManagerPublicId: pickedManager.publicId || null,
                managerSelectionMode: 'client_selected' as const,
              }
            : {}),
          deliveryAddress: details.deliveryAddress,
        },
      )
      // QA BUG-023: "My manager already has the artwork" is a real artwork
      // state on the request, recorded right after it exists. Without it the
      // manager sees "Not received yet" and payment says "Upload your artwork".
      if (details.artworkWithManager && !artwork?.token) {
        const list = Array.isArray(quoteRequests) ? quoteRequests : []
        await Promise.all(list.map(item => (item?.id ? this.declareArtworkWithManager(item.id) : null)))
      }
      if (details.reorder) return { draft, quoteRequests }
      this.editingDraftId = null
      this.forgetPendingDraft()
      this.forgetPendingIntake()
      if (hasPickedManager) {
        this.forgetPendingManagerSelection()
      }
      return { draft, quoteRequests }
    },
    async createAndSendDraft(spec: CalculatorSpec, preview: ServerCalculatorPreview | null, artwork?: CalculatorArtworkRef | null) {
      const draft = await this.createDraft(spec, preview, artwork)
      const quoteRequests = await this.sendDraft(draft.id)
      return { draft, quoteRequests }
    },
    async sendDraft(
      draftId: number | string,
      options?: {
        selectedManagerId?: number | null
        selectedManagerPublicId?: string | null
        managerSelectionMode?: 'client_selected' | 'printy_auto'
        deliveryAddress?: string | null
      },
    ) {
      const { api } = useApi()
      const body: Record<string, unknown> = {}
      // QA BUG-013: the address travels in request_details_snapshot, which
      // send_calculator_draft_to_shops copies onto the quote request.
      const delivery = deliverySnapshot(safeTrim(options?.deliveryAddress))
      if (Object.keys(delivery).length) body.request_details_snapshot = delivery
      const publicId = safeTrim(options?.selectedManagerPublicId)
      const numericId = options?.selectedManagerId ?? null
      if (publicId) {
        body.selected_manager_public_id = publicId
        body.manager_selection_mode = 'client_selected'
      } else if (numericId) {
        body.selected_manager_id = numericId
        body.manager_selection_mode = 'client_selected'
      } else {
        // Never send `client_selected` without an actual manager id/public id:
        // the API rejects that with "manager_id is required for
        // client_selected mode". A stale or cleared selection must fall back
        // to Printy's own routing instead of trapping the buyer.
        body.manager_selection_mode = 'printy_auto'
      }
      return api<QuoteRequestSummary[]>(API.quoteDrafts.send(draftId), {
        method: 'POST',
        body,
      })
    },
    /** Record that the buyer's manager already holds the artwork. */
    async declareArtworkWithManager(requestId: number | string, message = '') {
      const { api } = useApi()
      return api(API.quoteRequests.artwork(requestId), {
        method: 'POST',
        body: { state: 'with_manager', message },
      })
    },
    async fetchBuyerQuotes() {
      const { api } = useApi()
      const items = await api<BuyerQuoteItem[]>(API.quoteDrafts.buyerQuotes, {
        method: 'GET',
      })
      this.buyerQuotes = Array.isArray(items) ? items : []
      return this.buyerQuotes
    },
    /** Live desk (1.5): update changed quote rows without blanking the list. */
    mergeBuyerQuotesInPlace(items: BuyerQuoteItem[]) {
      const keyOf = (item: BuyerQuoteItem): string => item.item_type === 'draft'
        ? `draft:${item.draft.id}`
        : `request:${item.quote_request.id}`
      const byKey = new Map(items.map(item => [keyOf(item), item]))
      for (let index = 0; index < this.buyerQuotes.length; index += 1) {
        const updated = byKey.get(keyOf(this.buyerQuotes[index]!))
        if (updated) this.buyerQuotes[index] = updated
      }
      for (const item of items) {
        if (!this.buyerQuotes.some(existing => keyOf(existing) === keyOf(item))) this.buyerQuotes.push(item)
      }
    },
    async refreshBuyerQuotesInPlace() {
      const { api } = useApi()
      const items = await api<BuyerQuoteItem[]>(API.quoteDrafts.buyerQuotes, { method: 'GET' })
      this.mergeBuyerQuotesInPlace(Array.isArray(items) ? items : [])
      return this.buyerQuotes
    },
    /**
     * Uploads artwork for a guest spec. The returned token is attached to the
     * draft/quote request so the print manager receives the production file.
     */
    async uploadGuestArtwork(
      file: File,
      onUploadProgress?: (percent: number) => void,
      signal?: AbortSignal,
    ): Promise<GuestArtworkUpload> {
      const { api } = useApi()
      const form = new FormData()
      form.append('file', file)
      form.append('session_key', this.guestSessionKey())
      return api<GuestArtworkUpload>(API.calculator.artworkUpload, {
        method: 'POST',
        auth: false,
        body: form,
        ...(onUploadProgress ? { onUploadProgress } : {}),
        ...(signal ? { signal } : {}),
      })
    },
    async fetchGuestArtwork(token: string): Promise<GuestArtworkUpload> {
      const { api } = useApi()
      return api<GuestArtworkUpload>(API.calculator.artworkDetail(token), { auth: false })
    },
  },
})
