<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { BadgeCheck, Loader2 } from 'lucide-vue-next'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import DesignCard from '~/components/design/Card.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import DesignStatusPill from '~/components/design/StatusPill.vue'
import LiveUpdatedNote from '~/components/LiveUpdatedNote.vue'
import { useLiveDetailRefresh } from '~/composables/useLiveDetailRefresh'
import { useApi } from '~/composables/useApi'
import { useToast } from '~/composables/useToast'
import { getApiErrorMessage } from '~/shared/api'
import { API } from '~/shared/api-paths'
import type { CostLine, ManagerPricingShop, ManagerQuoteRow } from '~/shared/types'
import { useAuthStore } from '~/stores/auth'
import { useManagerStore } from '~/stores/manager'
import { formatKSh, formatKShPerPiece, formatKShTotal } from '~/utils/money'
import { deliveryText, managerQuoteMath, managerSendGate, managerSendState, type DeliveryLike } from '~/shared/quote-flow'

definePageMeta({ layout: 'manager', middleware: 'proto-role' })
useHead({ title: 'Quote' })

const route = useRoute()
const { api, getMediaUrl } = useApi()
const auth = useAuthStore()
const toast = useToast()
const manager = useManagerStore()

const id = computed(() => {
  const raw = route.params.slug
  const value = Array.isArray(raw) ? raw[0] : raw
  return /^\d+$/.test(String(value ?? '')) ? Number(value) : null
})

const markupPct = ref('75')
const selectedShopId = ref<number | null>(null)
const openShopId = ref<number | null>(null)
const loading = ref(true)
const optionsLoading = ref(false)
const calculating = ref(false)
const preparing = ref(false)
const sending = ref(false)
const declining = ref(false)
const actionError = ref('')
const OPEN_QUOTE_ERROR = "We can't open this quote. Go back to Quotes and ask the client to send it again."

function friendlyQuoteError(message: string, fallback: string): string {
  if (!message || /FORBIDDEN|No QuoteRequest matches|matches the given query/i.test(message)) {
    return OPEN_QUOTE_ERROR
  }
  return message || fallback
}
const actionNote = ref('')
const sentNote = ref('')
const claimUrl = ref('')
const declineReason = ref('')
const showDecline = ref(false)
const offlineClientName = ref('')
const offlineClientPhone = ref('')
const offlineClientEmail = ref('')
const artworkBusy = ref(false)
const artworkError = ref('')
const artworkNote = ref('')
const artworkNotice = ref('')
/** Item 7: the sent quote is locked; Revise unlocks the prep form on purpose. */
const revising = ref(false)
/** Prepared for exactly this shop + margin (any change needs a new prepare). */
const preparedFor = ref('')
/** The shop + margin the current breakdown was calculated for. */
const pricedFor = ref('')
/** Deliver-to, read from the job once one exists (the quote row has none). */
const jobDelivery = ref('')

interface SpeedOption {
  key: string
  label: string
  ready_by?: string
  client_price?: string
  price: string
  turnaround_hours: number | null
  ready_label: string
  surcharge_percent?: number
  price_change_percent?: number
}

interface SpeedOptionsResponse {
  options?: SpeedOption[]
  options_detail?: unknown[]
}

const speedOptions = ref<SpeedOption[]>([])
const selectedSpeed = ref('')
const speedLoading = ref(false)
const speedError = ref('')

const quote = computed<ManagerQuoteRow | null>(() => manager.activeQuote)
const prefill = computed(() => manager.prefill)
const pendingVerification = computed(() => Boolean(manager.isUnverified))
const quoteTitle = computed(() => {
  const p = prefill.value
  const raw = p?.product_type || quote.value?.product || 'print job'
  const label = readable(raw)
  return p?.quantity ? `${p.quantity.toLocaleString('en-KE')} ${label}` : label
})
const shops = computed<ManagerPricingShop[]>(() => manager.pricingPreview?.eligible_shops ?? manager.shopOptions?.results ?? [])
const breakdown = computed(() => manager.pricingPreview?.breakdown ?? null)
const selectedShop = computed(() => shops.value.find(shop => shopKey(shop) === selectedShopId.value) ?? null)

// Decided by the manager's response, not the request status: a freshly
// submitted request arrives as status "sent" (= sent to the manager).
const sendState = computed(() => managerSendState(quote.value))
const showPrep = computed(() => !sendState.value.locked || revising.value)
const math = computed(() => managerQuoteMath(breakdown.value))
const calcKey = computed(() => `${selectedShopId.value ?? ''}|${markupPct.value}`)
const calculated = computed(() => Boolean(breakdown.value) && pricedFor.value === calcKey.value
  && !speedLoading.value && !speedError.value && (!selectedTerms.value || Boolean(selectedTerms.value.client_price && selectedTerms.value.ready_by)))
const prepared = computed(() => calculated.value && preparedFor.value === calcKey.value)
const sendGate = computed(() => managerSendGate({
  prepared: prepared.value,
  calculated: calculated.value,
  sending: sending.value,
  locked: sendState.value.locked && !revising.value,
}))
const isOfflineClient = computed(() => Boolean(quote.value && quote.value.client_has_account === false && !quote.value.on_behalf_of_user_id))
const offlineContactMissing = computed(() => isOfflineClient.value
  && !offlineClientName.value.trim() && !offlineClientPhone.value.trim() && !offlineClientEmail.value.trim())
const sendReason = computed(() => {
  if (speedError.value) return 'Could not load printer timelines. Check the printer and try again.'
  if (calculating.value || speedLoading.value) return 'Calculating the price…'
  if (offlineContactMissing.value) return "Add the client's name, phone, or email before sending."
  return sendGate.value.reason
})

function syncOfflineClient() {
  const row = quote.value
  if (!row || row.client_has_account !== false) return
  offlineClientName.value = String(row.client_name || row.customer_name || '')
  offlineClientPhone.value = String(row.client_phone || '')
  offlineClientEmail.value = String(row.client_email || '')
}
const sentResponse = computed(() => (quote.value?.latest_response ?? null) as null | {
  total?: number | string | null
  sent_at?: string | null
  status_label?: string | null
  revision_number?: number | null
  human_ready_text?: string | null
  speed?: { ready_label?: string; label?: string | null } | null
})
const canDecline = computed(() => {
  const row = quote.value
  if (!row) return false
  if (['rejected', 'closed', 'cancelled', 'accepted'].includes(String(row.raw_status || '').toLowerCase())) return false
  return !row.managed_job
})
const feeWaived = computed(() => Boolean(breakdown.value?.fee_waived ?? quote.value?.fee_waived))

const artwork = computed(() => quote.value?.artwork ?? null)
const openingArtworkId = ref<number | string | null>(null)

function artworkFileUrl(file: { download_url?: string | null }): string {
  const raw = file.download_url
  if (!raw || !/^(https?:\/\/|\/[^/])/.test(raw)) return ''
  return getMediaUrl(raw) ?? ''
}

async function openArtworkFile(file: { id: number | string; name?: string; download_url?: string | null }) {
  const url = artworkFileUrl(file)
  if (!url || openingArtworkId.value !== null) return
  openingArtworkId.value = file.id
  try {
    const target = new URL(url, window.location.origin)
    const apiOrigin = new URL(getMediaUrl('/api/') || '/api/', window.location.origin).origin
    if (target.origin !== apiOrigin && target.origin !== window.location.origin) throw new Error('Unknown file host')
    if (!target.pathname.startsWith('/api/')) throw new Error('Invalid file path')
    const path = target.pathname + target.search
    const load = () => fetch(path, { credentials: 'same-origin', redirect: 'error' })
    let response = await load()
    if (response.status === 401) {
      await auth.refreshSession()
      response = await load()
    }
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        toast.danger('You do not have permission to download that file.')
      } else {
        toast.danger('That file could not be downloaded. Try again.')
      }
      return
    }
    const blob = await response.blob()
    const objectUrl = URL.createObjectURL(blob)
    const opened = window.open(objectUrl, '_blank', 'noopener,noreferrer')
    if (!opened) {
      const link = document.createElement('a')
      link.href = objectUrl
      link.download = file.name || 'artwork'
      link.click()
    }
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
  } catch {
    toast.danger('That file could not be downloaded. Try again.')
  } finally {
    openingArtworkId.value = null
  }
}

function shopKey(shop: ManagerPricingShop): number {
  return Number(shop.shop_id ?? shop.id)
}

function shopQuote(shop: ManagerPricingShop): string {
  return shop.printer_quoted_price || shop.production_cost || '—'
}

function costLines(shop: ManagerPricingShop): CostLine[] {
  return Array.isArray(shop.cost_lines) ? shop.cost_lines : []
}

function lineLabel(line: CostLine): string {
  return line.label || line.component || 'Cost'
}

function lineAmount(line: CostLine): string {
  const value = line.total ?? line.total_kes ?? line.unit_price_kes ?? line.rate
  return value === null || value === undefined ? '—' : formatKSh(value as string | number)
}

const READABLE: Record<string, string> = {
  business_card: 'Business card',
  full_color: 'Full colour',
  full_colour: 'Full colour',
  color: 'Colour',
  colour: 'Colour',
  black_and_white: 'Black & white',
  greyscale: 'Greyscale',
  single_sided: 'Single-sided',
  double_sided: 'Double-sided',
  same_day: 'Same day',
  next_day: 'Next day',
  lamination: 'Lamination',
  cutting: 'Cutting',
  binding: 'Binding',
  stitching: 'Stitching',
  folding: 'Folding',
}

function readable(value: string): string {
  const key = String(value ?? '').trim().toLowerCase()
  if (!key) return ''
  if (READABLE[key]) return READABLE[key]
  return key.replace(/[_-]/g, ' ').replace(/\b\w/g, char => char.toUpperCase())
}

const prefillRows = computed(() => {
  const p = prefill.value
  if (!p) return []
  const size = p.size as Record<string, unknown>
  const rows: Array<{ label: string; value: string }> = []
  if (p.quantity) rows.push({ label: 'Quantity', value: String(p.quantity) })
  const sizeLabel = size.label || (size.width_mm && size.height_mm ? `${size.width_mm} × ${size.height_mm} mm` : '')
  if (sizeLabel) rows.push({ label: 'Size', value: String(sizeLabel) })
  if (p.paper?.gsm) rows.push({ label: 'Paper', value: `${p.paper.gsm}gsm ${readable(p.paper.type || '')}`.trim() })
  if (p.print?.sides) rows.push({ label: 'Sides', value: readable(p.print.sides) })
  if (p.print?.color_mode) rows.push({ label: 'Colour', value: readable(p.print.color_mode) })
  if (p.turnaround) rows.push({ label: 'Turnaround', value: readable(p.turnaround) })
  if (p.finishing?.length) rows.push({ label: 'Finishing', value: p.finishing.map(item => readable(item.type)).join(', ') })
  return rows
})

function specsBody() {
  const p = prefill.value
  const size = (p?.size ?? {}) as Record<string, unknown>
  return {
    quantity: p?.quantity,
    requested_gsm: p?.paper?.gsm ?? undefined,
    requested_paper_category: p?.paper?.type || undefined,
    print_sides: p?.print?.sides || undefined,
    color_mode: p?.print?.color_mode || undefined,
    width_mm: (size.width_mm as number) || undefined,
    height_mm: (size.height_mm as number) || undefined,
    finished_size: (size.label as string) || undefined,
  }
}

async function loadOptions() {
  if (!id.value) return
  optionsLoading.value = true
  actionError.value = ''
  try {
    const result = await manager.fetchShopOptions(id.value, specsBody())
    if (!result) {
      actionError.value = friendlyQuoteError(manager.error, 'We could not load this quote. Try again.')
      return
    }
    const priced = result.results?.find(shop => shop.eligible !== false)
    if (priced) {
      selectedShopId.value = shopKey(priced)
      openShopId.value = shopKey(priced)
      if (showPrep.value) await calculate()
    }
  } finally {
    optionsLoading.value = false
  }
}

async function calculate() {
  if (!id.value || !selectedShopId.value) return
  const key = calcKey.value
  calculating.value = true
  actionError.value = ''
  try {
    const result = await manager.previewPricing(id.value, {
      specs: specsBody(),
      shop_id: selectedShopId.value,
      markup_pct: markupPct.value,
    })
    if (!result) actionError.value = friendlyQuoteError(manager.error, 'We could not load this quote. Try again.')
    else {
      pricedFor.value = key
      await loadSpeedOptions()
    }
  } finally {
    calculating.value = false
  }
}

// The mini calculator re-prices by itself when the margin or printer changes.
let recalcTimer: ReturnType<typeof setTimeout> | null = null
watch(calcKey, () => {
  if (!showPrep.value || !selectedShopId.value) return
  if (recalcTimer) clearTimeout(recalcTimer)
  recalcTimer = setTimeout(() => { void calculate() }, 350)
})
onBeforeUnmount(() => { if (recalcTimer) clearTimeout(recalcTimer) })

const selectedTerms = computed(() => speedOptions.value.find(option => option.key === selectedSpeed.value))

async function loadSpeedOptions() {
  const shop = selectedShop.value
  const base = breakdown.value?.production_cost || shop?.production_cost
  if (!shop || !base) {
    speedOptions.value = []
    return
  }
  speedLoading.value = true
  speedError.value = ''
  try {
    const payload = await api<SpeedOptionsResponse>(API.pricing.speedOptions, {
      query: {
        shop: shopKey(shop),
        base_production_cost: base,
        markup_pct: markupPct.value,
        product_category: prefill.value?.product_type || '',
        ...(id.value ? { quote_request: id.value } : {}),
      },
    })
    speedOptions.value = Array.isArray(payload.options) ? payload.options : []
    if (!speedOptions.value.some(option => option.key === selectedSpeed.value)) {
      selectedSpeed.value = speedOptions.value[0]?.key || ''
    }
  } catch (caught) {
    speedError.value = getApiErrorMessage(caught, 'Could not load printer speed options.')
  } finally {
    speedLoading.value = false
  }
}

function chooseShop(shop: ManagerPricingShop) {
  if (shop.eligible === false) return
  selectedShopId.value = shopKey(shop)
  openShopId.value = openShopId.value === shopKey(shop) ? null : shopKey(shop)
  if (selectedSpeed.value || speedOptions.value.length) {
    selectedSpeed.value = ''
    speedOptions.value = []
  }
}

async function prepareQuote() {
  if (!id.value) return
  if (pendingVerification.value) {
    actionError.value = 'Your account is pending verification.'
    return
  }
  if (!selectedShopId.value || !manager.shopOptions?.pricing_snapshot) {
    actionError.value = 'Choose a printer and calculate the price before preparing the quote.'
    return
  }
  if (preparing.value) return
  const key = calcKey.value
  preparing.value = true
  actionError.value = ''
  try {
    const result = await manager.prepare(id.value, {
      shop: selectedShopId.value,
      pricing_snapshot: manager.shopOptions.pricing_snapshot,
      markup_pct: markupPct.value,
    })
    if (!result) {
      actionError.value = friendlyQuoteError(manager.error, 'We could not load this quote. Try again.')
      return
    }
    preparedFor.value = key
    actionNote.value = 'Quote prepared. Check the total, then send it to the client.'
    const numeric = Number(markupPct.value)
    if (Number.isFinite(numeric) && numeric >= 0) void manager.saveDefaultMarkup(numeric)
  } finally {
    preparing.value = false
  }
}

async function sendQuote() {
  // QA BUG-021 (UI side): one send per click; a sent quote is locked.
  if (!id.value || sending.value || !sendGate.value.allowed) return
  if (pendingVerification.value) {
    actionError.value = 'Your account is pending verification.'
    return
  }
  sending.value = true
  actionError.value = ''
  actionNote.value = ''
  const wasRevision = revising.value
  try {
    const body: Record<string, string> = {}
    body.broker_margin_value = markupPct.value
    if (selectedSpeed.value) body.speed_tier = selectedSpeed.value
    if (selectedTerms.value?.ready_by) body.expected_ready_by = selectedTerms.value.ready_by
    if (selectedTerms.value?.client_price) body.expected_client_price = selectedTerms.value.client_price
    if (prefill.value?.product_type) body.product_category = prefill.value.product_type
    if (isOfflineClient.value) {
      if (offlineClientName.value.trim()) body.client_name = offlineClientName.value.trim()
      if (offlineClientPhone.value.trim()) body.client_phone = offlineClientPhone.value.trim()
      if (offlineClientEmail.value.trim()) body.client_email = offlineClientEmail.value.trim()
    } else if (!quote.value?.on_behalf_of_user_id) {
      if (quote.value?.client_name || quote.value?.customer_name) body.client_name = String(quote.value?.client_name || quote.value?.customer_name)
      if (quote.value?.client_phone) body.client_phone = String(quote.value.client_phone)
      if (quote.value?.client_email) body.client_email = String(quote.value.client_email)
    }
    const result = await manager.sendToClient(id.value, body)
    if (!result) {
      const message = friendlyQuoteError(manager.error, 'We could not load this quote. Try again.')
      if (selectedTerms.value) await calculate()
      actionError.value = message
      return
    }
    sentNote.value = result.already_sent
      ? 'This quote was already sent. Nothing was sent twice.'
      : result.offline_client
        ? 'Sent. A client record was created and a claim link is ready.'
        : wasRevision
          ? 'Revised quote sent. The client must confirm the new price before accepting.'
          : 'Quote sent to the client.'
    claimUrl.value = result.offline_client && result.client_invite_token
      ? `${window.location.origin}/app/client-invite?token=${result.client_invite_token}`
      : ''
    revising.value = false
    preparedFor.value = ''
    try {
      await Promise.all([manager.fetchQuote(id.value), manager.fetchQuotes()])
    } catch {
      // The send already succeeded. A list refresh failure must not turn the
      // success message into a false "could not send" error.
    }
  } catch (error) {
    actionError.value = getApiErrorMessage(error, "We couldn't send the quote. Try again.")
  } finally {
    sending.value = false
  }
}

function startRevision() {
  if (!sendState.value.canRevise || pendingVerification.value) return
  revising.value = true
  sentNote.value = ''
  actionNote.value = ''
  preparedFor.value = ''
  if (selectedShopId.value) void calculate()
  else void loadOptions()
}

function cancelRevision() {
  revising.value = false
  preparedFor.value = ''
}

async function declineQuote() {
  if (!id.value || !declineReason.value.trim() || declining.value) return
  declining.value = true
  actionError.value = ''
  try {
    const result = await manager.declineQuote(id.value, declineReason.value.trim())
    if (!result) {
      actionError.value = friendlyQuoteError(manager.error, 'We could not load this quote. Try again.')
      return
    }
    showDecline.value = false
    actionNote.value = 'Request declined.'
    await manager.fetchQuote(id.value)
  } finally {
    declining.value = false
  }
}

async function reviewArtwork(action: 'approve' | 'request_changes' | 'manager_holds') {
  if (!id.value || artworkBusy.value) return
  if (pendingVerification.value) {
    artworkError.value = 'Your account is pending verification.'
    return
  }
  const note = artworkNote.value.trim()
  if (action === 'request_changes' && !note) {
    artworkError.value = 'Tell the client what to change.'
    return
  }
  artworkBusy.value = true
  artworkError.value = ''
  artworkNotice.value = ''
  try {
    // QA BUG-005: a real uploaded file is reviewed by version, so the client
    // can pay only for the file the manager actually approved.
    const latestFile = artwork.value?.state === 'uploaded' ? artwork.value.files?.[0] : null
    const payload = await api<Record<string, unknown>>(API.quoteRequests.artwork(id.value), {
      method: 'POST',
      body: { action, note, ...(latestFile && action !== 'manager_holds' ? { attachment_id: latestFile.id } : {}) },
    })
    if (quote.value) quote.value.artwork = payload as unknown as ManagerQuoteRow['artwork']
    artworkNote.value = ''
    artworkNotice.value = action === 'request_changes' ? 'Changes requested. The client has been asked for a new file.' : 'Artwork approved. The client can pay now.'
  } catch (caught) {
    artworkError.value = getApiErrorMessage(caught, "We couldn't save that artwork review.")
  } finally {
    artworkBusy.value = false
  }
}

async function loadJobDelivery() {
  const jobId = Number((quote.value?.managed_job as { id?: number } | null)?.id)
  if (!Number.isFinite(jobId) || jobId <= 0) return
  try {
    const detail = await api<{ canonical?: { delivery?: DeliveryLike | null } | null }>(API.partner.job(jobId))
    jobDelivery.value = deliveryText(detail?.canonical?.delivery)
  } catch {
    jobDelivery.value = ''
  }
}

async function loadQuote() {
  if (!id.value) {
    loading.value = false
    actionError.value = 'That quote link is missing a valid id.'
    return
  }
  loading.value = true
  actionError.value = ''
  // Never keep a previous quote's printer quotes or margin breakdown.
  manager.shopOptions = null
  manager.pricingPreview = null
  manager.error = ''
  try {
    await Promise.all([
      manager.fetchProfile(),
      manager.fetchQuote(id.value),
      manager.fetchPrefill(id.value),
    ])
    markupPct.value = String(manager.markupPercent)
    if (!manager.activeQuote) {
      actionError.value = OPEN_QUOTE_ERROR
      return
    }
    syncOfflineClient()
    void loadJobDelivery()
    await loadOptions()
  } catch (caught) {
    actionError.value = friendlyQuoteError(getApiErrorMessage(caught, ''), OPEN_QUOTE_ERROR)
  } finally {
    loading.value = false
  }
}

/** Silent live-desk refresh: re-read the quote card only; never blanks the page or resets the form. */
async function liveRefreshQuote() {
  if (!id.value) return
  await manager.fetchQuote(id.value)
  if (!manager.activeQuote) throw new Error('quote unavailable')
  void loadJobDelivery()
}

const { updatedJustNow } = useLiveDetailRefresh({
  kind: () => 'quote',
  id: () => id.value,
  refresh: liveRefreshQuote,
  paused: () => sending.value || preparing.value || declining.value || artworkBusy.value || optionsLoading.value || calculating.value,
})

onMounted(() => { void loadQuote() })
watch(id, (value, previous) => {
  if (value && value !== previous) void loadQuote()
})
</script>

<template>
  <div>
    <NuxtLink to="/app/manager/quotes" class="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-[0.18em] text-ink-2 hover:text-role">← Back to quotes</NuxtLink>
    <LiveUpdatedNote :show="updatedJustNow" />

    <div v-if="loading" class="mt-5 flex flex-col gap-3">
      <div class="h-28 animate-pulse rounded-3xl border border-line bg-card" />
      <div class="h-40 animate-pulse rounded-2xl border border-line bg-card" />
    </div>

    <DesignAlert v-else-if="!quote" kind="error" class="mt-5">{{ actionError || 'We could not open that quote.' }}</DesignAlert>

    <div v-else class="mt-5 flex flex-col gap-5">
      <DesignCard class="p-5">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0">
            <DesignSectionLabel>Quote prep</DesignSectionLabel>
            <h1 class="mt-1 text-2xl font-bold tracking-tight md:text-3xl">{{ quoteTitle }}</h1>
            <p class="mt-1 text-sm text-ink-2">
              {{ quote.client_name || quote.customer_name || 'Client' }} · {{ quote.code || quote.quote_request_reference || quote.reference }}
            </p>
          </div>
          <DesignStatusPill kind="role" icon="gauge">{{ quote.status_label || quote.status }}</DesignStatusPill>
        </div>
        <p v-if="feeWaived" class="mt-3 inline-flex items-center gap-1.5 rounded-full bg-mint px-3 py-1 text-xs font-bold text-brand-deep">
          <BadgeCheck class="h-3.5 w-3.5" aria-hidden="true" /> 0% Printy service fee: your own client
        </p>
        <div v-if="prefillRows.length" class="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          <div v-for="row in prefillRows" :key="row.label">
            <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">{{ row.label }}</p>
            <p class="mt-0.5 text-sm">{{ row.value }}</p>
          </div>
        </div>
        <p v-if="prefill?.client_notes" class="mt-4 rounded-xl bg-paper-2 px-3 py-2 text-sm text-ink-2">“{{ prefill.client_notes }}”</p>
        <div class="mt-4" data-testid="manager-deliver-to">
          <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Deliver to</p>
          <p class="mt-0.5 text-sm">{{ jobDelivery || 'Shown here once the client pays.' }}</p>
        </div>
        <div class="mt-4" data-testid="manager-client-info">
          <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Client</p>
          <p class="mt-0.5 text-sm font-semibold">{{ quote.client_name || quote.customer_name || 'Client' }}</p>
          <p v-if="quote.client_has_account" class="text-xs text-ink-2" data-testid="client-delivery-note">Printy account client — sending delivers this quote to their account and notifications.</p>
          <template v-else-if="isOfflineClient">
            <p class="mt-0.5 text-xs text-ink-2" data-testid="client-delivery-note">Your own client: enter the contact Printy should use to deliver this quote.</p>
            <div class="mt-3 grid gap-3 sm:grid-cols-3" data-testid="offline-client-fields">
              <label class="field text-xs">Client name
                <input v-model="offlineClientName" class="w-full" placeholder="e.g. Asha Mwangi" autocomplete="off">
              </label>
              <label class="field text-xs">Phone
                <input v-model="offlineClientPhone" class="w-full" type="tel" placeholder="07XX XXX XXX" autocomplete="off">
              </label>
              <label class="field text-xs">Email (optional)
                <input v-model="offlineClientEmail" class="w-full" type="email" placeholder="client@company.co.ke" autocomplete="off">
              </label>
            </div>
          </template>
          <p v-else-if="quote.client_email || quote.client_phone" class="text-xs text-ink-2">{{ [quote.client_phone, quote.client_email].filter(Boolean).join(' · ') }}</p>
        </div>
      </DesignCard>

      <DesignAlert v-if="sentNote" kind="success">{{ sentNote }}</DesignAlert>
      <DesignAlert v-if="actionNote" kind="success">{{ actionNote }}</DesignAlert>
      <DesignAlert v-if="actionError" kind="error">{{ actionError }}</DesignAlert>
      <DesignAlert v-if="pendingVerification" kind="warning" data-testid="quote-pending-verification">
        <p class="font-bold">Pending verification</p>
        <p class="mt-0.5">Your account is pending verification. You can review this quote, but you can't prepare, send, or resend quotes until Printy verifies you.</p>
      </DesignAlert>

      <DesignCard v-if="artwork" class="p-5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <DesignSectionLabel>Artwork</DesignSectionLabel>
          <span class="rounded-full bg-paper-2 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-ink-2">
            {{ artwork.state === 'uploaded' ? 'File received' : artwork.state === 'with_manager' ? 'Client says you have it' : 'Not received yet' }}
          </span>
        </div>
        <p v-if="artwork.approved" class="mt-3 rounded-xl border border-delivered/30 bg-delivered-soft px-3 py-2 text-sm font-semibold" data-testid="artwork-approved">Artwork approved{{ artwork.review?.file_name ? `: ${artwork.review.file_name}` : '' }}.</p>
        <p v-else-if="artwork.payment_block_reason && artwork.state !== 'missing'" class="mt-3 rounded-xl border border-amber/40 bg-amber-soft px-3 py-2 text-sm font-semibold" data-testid="artwork-waiting-on-you">
          {{ artwork.review?.state === 'changes_requested' ? 'You asked the client for changes. Waiting for a new file.' : 'The client cannot pay until you approve the artwork.' }}
        </p>
        <div v-if="artwork.state === 'uploaded' && artwork.files.length" class="mt-3 flex flex-col gap-2">
          <button v-for="(file, index) in artwork.files" :key="file.id" type="button" :disabled="openingArtworkId === file.id" class="flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-paper-2 px-4 py-3 text-left text-sm hover:border-role disabled:opacity-60" @click="openArtworkFile(file)">
            <span class="truncate font-semibold">{{ file.name }}<span v-if="index === 0 && artwork.files.length > 1" class="ml-2 text-xs font-normal text-ink-2">latest</span></span>
            <span class="text-xs font-bold uppercase tracking-wider text-role-deep">{{ openingArtworkId === file.id ? 'Opening…' : 'Download' }}</span>
          </button>
        </div>
        <p v-else-if="artwork.state === 'with_manager'" class="mt-3 text-sm text-ink-2">The client says the artwork is already with you. Confirm it before payment; you can still quote now.</p>
        <p v-else class="mt-3 text-sm text-ink-2">No artwork yet. The client adds it before accepting. If you already hold it, say so and the client can pay.</p>
        <div v-if="!artwork.approved" class="mt-3 flex flex-col gap-2 rounded-xl border border-line bg-paper-2 p-4" data-testid="artwork-review">
          <input v-model="artworkNote" placeholder="Note to the client (needed when asking for changes)" aria-label="Artwork note" class="h-10 rounded-lg border border-line bg-card px-3 text-sm outline-none focus:border-role">
          <div class="flex flex-wrap gap-2">
            <template v-if="artwork.state === 'uploaded'">
              <DesignButton tone="primary" size="sm" :disabled="artworkBusy || pendingVerification" :reason="pendingVerification ? 'Your account is pending verification.' : ''" data-testid="artwork-approve" @click="reviewArtwork('approve')">Approve latest file</DesignButton>
              <DesignButton tone="outline" size="sm" :disabled="artworkBusy || pendingVerification" data-testid="artwork-changes" @click="reviewArtwork('request_changes')">Ask for changes</DesignButton>
            </template>
            <template v-else-if="artwork.state === 'with_manager'">
              <DesignButton tone="primary" size="sm" :disabled="artworkBusy || pendingVerification" :reason="pendingVerification ? 'Your account is pending verification.' : ''" data-testid="artwork-approve" @click="reviewArtwork('approve')">Confirm I have the artwork</DesignButton>
              <DesignButton tone="outline" size="sm" :disabled="artworkBusy || pendingVerification" data-testid="artwork-changes" @click="reviewArtwork('request_changes')">I don't have it</DesignButton>
            </template>
            <DesignButton v-else tone="outline" size="sm" :disabled="artworkBusy || pendingVerification" data-testid="artwork-manager-holds" @click="reviewArtwork('manager_holds')">I already hold the artwork</DesignButton>
          </div>
        </div>
        <p v-if="artworkError" class="mt-2 text-xs font-semibold text-red">{{ artworkError }}</p>
        <p v-if="artworkNotice" class="mt-2 text-xs font-semibold text-delivered">{{ artworkNotice }}</p>
      </DesignCard>

      <template v-if="showPrep">
        <DesignAlert v-if="revising" kind="warning">Revising a sent quote. When you resend, the client sees “price updated” and must confirm the new price before accepting.</DesignAlert>
        <DesignCard class="p-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <DesignSectionLabel>Printer options</DesignSectionLabel>
            <DesignButton tone="outline" size="sm" :disabled="optionsLoading" @click="loadOptions">{{ optionsLoading ? 'Finding…' : 'Find printer options' }}</DesignButton>
          </div>
          <div v-if="shops.length" class="mt-4 flex flex-col gap-3">
            <button
              v-for="shop in shops"
              :key="shopKey(shop)"
              type="button"
              :disabled="shop.eligible === false"
              class="rounded-2xl border p-4 text-left transition-colors"
              :class="selectedShopId === shopKey(shop) ? 'border-role bg-role-soft/50' : shop.eligible === false ? 'border-line bg-paper-2/40 opacity-60' : 'border-line bg-card hover:bg-paper-2'"
              @click="chooseShop(shop)"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="font-bold">{{ shop.name }}</p>
                <p class="text-sm font-bold tabular-nums">{{ shopQuote(shop) }}</p>
              </div>
              <p class="mt-0.5 text-xs text-ink-2">{{ shop.location }}</p>
              <p v-if="shop.eligible === false" class="mt-1 text-xs font-semibold text-red">{{ shop.ineligible_reason || 'Not eligible for this job' }}</p>
              <div v-else-if="openShopId === shopKey(shop) && costLines(shop).length" class="mt-3 flex flex-col gap-1 border-t border-line pt-2 text-sm">
                <p v-for="(line, index) in costLines(shop)" :key="index" class="flex justify-between gap-3 text-ink-2">
                  <span>{{ lineLabel(line) }}</span>
                  <span class="tabular-nums">{{ lineAmount(line) }}</span>
                </p>
              </div>
            </button>
          </div>
          <p v-else class="mt-3 text-sm text-ink-2">Find printer options to see who can produce this job and at what cost.</p>
        </DesignCard>

        <DesignCard v-if="breakdown" class="p-5">
          <DesignSectionLabel>Printer timelines</DesignSectionLabel>
          <p class="mt-1 text-sm text-ink-2">These timelines are sent with the quote. Your earnings are added to every price so the client can choose one.</p>
          <p v-if="speedError" class="mt-3 text-sm text-red">{{ speedError }}</p>
          <p v-else-if="speedLoading" class="mt-3 text-sm text-ink-2">Loading speed options…</p>
          <div v-else-if="speedOptions.length" class="mt-4 grid gap-2 sm:grid-cols-3">
            <button
              v-for="option in speedOptions"
              :key="option.key"
              type="button"
              class="rounded-2xl border p-4 text-left"
              :class="selectedSpeed === option.key ? 'border-role bg-role-soft' : 'border-line bg-card'"
              @click="selectedSpeed = option.key"
            >
              <p class="font-bold">{{ option.label }}</p>
              <p class="mt-1 text-sm text-ink-2">{{ option.ready_label || 'Ready-by confirmed in your quote' }}</p>
              <p class="mt-2 text-xs text-ink-2">Printer's cost {{ formatKSh(option.price) }}</p>
              <p class="mt-1 text-lg font-bold tabular-nums">{{ option.client_price != null ? formatKShTotal(option.client_price) : '—' }}</p>
              <p class="text-[11px] text-ink-3">Client price includes your earnings ({{ markupPct }}%)</p>
            </button>
          </div>
          <p v-else class="mt-3 text-sm text-ink-2">No speed tiers are available for this printer.</p>
        </DesignCard>

        <DesignCard class="p-5">
          <DesignSectionLabel>Prepare quote</DesignSectionLabel>
          <p class="mt-1 text-sm text-ink-2">{{ selectedShop ? `Producing at ${selectedShop.name}.` : 'Pick a printer above.' }} Set your earnings; the price updates by itself.</p>
          <div class="mt-4 flex flex-wrap items-center gap-3">
            <label for="manager-margin" class="text-sm font-semibold">Your earnings</label>
            <input id="manager-margin" v-model="markupPct" type="range" :min="manager.profile?.markup_min_pct" :max="manager.profile?.markup_max_pct" step="0.01" class="w-56" data-testid="margin-slider">
            <input :value="markupPct" type="number" :min="manager.profile?.markup_min_pct" :max="manager.profile?.markup_max_pct" step="0.01" inputmode="numeric" @input="markupPct = ($event.target as HTMLInputElement).value" aria-label="Your earnings in percent" class="h-9 w-20 rounded-lg border border-line bg-card px-2 text-sm tabular-nums outline-none focus:border-role" data-testid="margin-input">
            <span class="text-sm font-bold">%</span>
            <span v-if="calculating" class="inline-flex items-center gap-1 text-xs text-ink-2"><Loader2 class="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> Updating…</span>
          </div>
          <dl v-if="breakdown" class="mt-4 grid gap-2 rounded-2xl border border-line bg-paper-2/40 p-4 text-sm" :class="!calculated && 'opacity-60'" data-testid="quote-math">
            <div v-if="!selectedTerms || selectedTerms.key === 'standard'" class="flex justify-between gap-3"><dt class="text-ink-2">Printer's cost</dt><dd class="font-semibold tabular-nums">{{ math.production != null ? formatKSh(math.production) : '—' }}</dd></div>
            <div v-if="!selectedTerms || selectedTerms.key === 'standard'" class="flex justify-between gap-3"><dt class="text-ink-2">Your earnings ({{ breakdown.markup_pct ?? markupPct }}%)</dt><dd class="font-semibold tabular-nums">{{ math.margin != null ? `+ ${formatKSh(math.margin)}` : '—' }}</dd></div>
            <div class="flex justify-between gap-3 border-t border-line pt-2 text-base font-bold"><dt>Client pays</dt><dd class="tabular-nums" data-testid="quote-total">{{ selectedTerms ? (selectedTerms.client_price != null ? formatKShTotal(selectedTerms.client_price) : '—') : (math.total != null ? formatKShTotal(math.total) : '—') }}</dd></div>
            <div v-if="math.perPiece != null && (!selectedTerms || selectedTerms.key === 'standard')" class="flex justify-between gap-3 text-xs text-ink-2"><dt>Per piece</dt><dd class="tabular-nums">{{ formatKShPerPiece(math.perPiece) }}</dd></div>
            <div v-if="!selectedTerms || selectedTerms.key === 'standard'" class="flex justify-between gap-3"><dt class="text-ink-2">Printy service fee {{ math.feeWaived ? '(waived: your client)' : '(from your earnings)' }}</dt><dd class="font-semibold tabular-nums">{{ math.printyFee != null ? `− ${formatKSh(math.printyFee)}` : '—' }}</dd></div>
            <div v-if="!selectedTerms || selectedTerms.key === 'standard'" class="flex justify-between gap-3 font-semibold text-role-deep"><dt>You keep</dt><dd class="tabular-nums" data-testid="quote-keep">{{ math.managerKeeps != null ? formatKSh(math.managerKeeps) : '—' }}</dd></div>
          </dl>
          <div class="mt-4 flex flex-wrap gap-2">
            <DesignButton tone="outline" size="sm" :disabled="pendingVerification || preparing || !calculated || prepared || !manager.shopOptions?.pricing_snapshot" data-testid="prepare-quote" @click="prepareQuote">
              <Loader2 v-if="preparing" class="h-4 w-4 animate-spin" aria-hidden="true" />
              {{ preparing ? 'Preparing…' : prepared ? 'Prepared' : 'Prepare quote' }}
            </DesignButton>
            <DesignButton tone="primary" size="sm" :disabled="pendingVerification || !sendGate.allowed || offlineContactMissing" data-testid="send-quote" @click="sendQuote">
              <Loader2 v-if="sending" class="h-4 w-4 animate-spin" aria-hidden="true" />
              {{ sending ? 'Sending…' : revising ? 'Resend to client' : 'Send to client' }}
            </DesignButton>
            <DesignButton v-if="revising" tone="ghost" size="sm" :disabled="sending" @click="cancelRevision">Cancel revision</DesignButton>
            <DesignButton v-if="canDecline && !revising" tone="ghost" size="sm" :disabled="pendingVerification" @click="showDecline = !showDecline">Decline request</DesignButton>
          </div>
          <p v-if="pendingVerification" class="mt-2 text-xs font-semibold text-ink-2" data-testid="send-reason">Your account is pending verification.</p>
          <p v-else-if="(!sendGate.allowed || offlineContactMissing) && !sending" class="mt-2 text-xs font-semibold text-ink-2" data-testid="send-reason">{{ sendReason }}</p>
          <p v-if="actionError" role="alert" class="mt-2 rounded-xl border border-red/30 bg-red-soft px-3 py-2 text-sm font-semibold text-red" data-testid="send-feedback">{{ actionError }}</p>
          <p v-else-if="sentNote" role="status" class="mt-2 rounded-xl border border-delivered/30 bg-delivered-soft px-3 py-2 text-sm font-semibold text-delivered" data-testid="send-feedback">{{ sentNote }}</p>
          <div v-if="showDecline" class="mt-3 flex flex-col gap-2 rounded-xl border border-line bg-paper-2 p-3">
            <input v-model="declineReason" placeholder="Reason for declining" class="h-10 rounded-lg border border-line bg-card px-3 text-sm outline-none focus:border-role">
            <div><DesignButton tone="danger" size="sm" :disabled="declining || !declineReason.trim()" @click="declineQuote">{{ declining ? 'Declining…' : 'Confirm decline' }}</DesignButton></div>
          </div>
          <p v-if="claimUrl" class="mt-3 text-sm">Client invite: <a :href="claimUrl" class="font-semibold text-role underline">{{ claimUrl }}</a></p>
        </DesignCard>
      </template>

      <DesignCard v-else class="p-5" data-testid="sent-quote">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <DesignSectionLabel>Sent quote · locked</DesignSectionLabel>
          <span class="rounded-full bg-paper-2 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-ink-2">{{ sentResponse?.status_label || 'Sent' }}{{ sentResponse?.revision_number && sentResponse.revision_number > 1 ? ` · revision ${sentResponse.revision_number}` : '' }}</span>
        </div>
        <dl class="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <div class="flex justify-between gap-3"><dt class="text-ink-2">Client pays</dt><dd class="font-bold tabular-nums" data-testid="sent-total">{{ sentResponse?.total != null ? formatKShTotal(sentResponse.total) : (quote.client_total ? formatKShTotal(quote.client_total) : '—') }}</dd></div>
          <div v-if="quote.production_cost" class="flex justify-between gap-3"><dt class="text-ink-2">Printer's cost</dt><dd class="tabular-nums">{{ formatKSh(quote.production_cost) }}</dd></div>
          <div v-if="quote.gross_margin" class="flex justify-between gap-3"><dt class="text-ink-2">Your earnings</dt><dd class="tabular-nums">{{ formatKSh(quote.gross_margin) }}{{ quote.margin_percent ? ` (${Math.round(Number(quote.margin_percent))}%)` : '' }}</dd></div>
          <div v-if="sentResponse?.sent_at" class="flex justify-between gap-3"><dt class="text-ink-2">Sent</dt><dd>{{ new Date(sentResponse.sent_at).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' }) }}</dd></div>
          <div v-if="sentResponse?.speed?.ready_label || sentResponse?.human_ready_text" class="flex justify-between gap-3"><dt class="text-ink-2">Timeline</dt><dd>{{ sentResponse?.speed?.ready_label || sentResponse?.human_ready_text }}</dd></div>
        </dl>
        <p class="mt-3 text-sm text-ink-2">{{ sendState.reason }}</p>
        <p v-if="pendingVerification" class="mt-2 text-xs font-semibold text-ink-2" data-testid="revise-pending-verification">Your account is pending verification.</p>
        <div class="mt-3 flex flex-wrap gap-2">
          <DesignButton v-if="sendState.canRevise" tone="primary" size="sm" :disabled="pendingVerification" data-testid="revise-quote" @click="startRevision">Revise and resend</DesignButton>
          <DesignButton href="/app/manager/quotes" tone="outline" size="sm">Back to quote board</DesignButton>
        </div>
      </DesignCard>
    </div>
  </div>
</template>
