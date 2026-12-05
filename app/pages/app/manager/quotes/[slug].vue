<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { BadgeCheck, Loader2 } from 'lucide-vue-next'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import DesignCard from '~/components/design/Card.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import DesignStatusPill from '~/components/design/StatusPill.vue'
import { useApi } from '~/composables/useApi'
import { getApiErrorMessage } from '~/shared/api'
import { API } from '~/shared/api-paths'
import type { CostLine, ManagerPricingShop, ManagerQuoteRow, QuoteRequestSummary } from '~/shared/types'
import { useManagerStore } from '~/stores/manager'
import { formatKSh } from '~/utils/money'
import { managerQuoteEditorState, orderSpeedOptions, speedSurchargeLabel } from '~/shared/quote-flow'

definePageMeta({ layout: 'manager', middleware: 'proto-role' })
useHead({ title: 'Quote' })

const route = useRoute()
const { api } = useApi()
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
const actionNote = ref('')
const sentNote = ref('')
const claimUrl = ref('')
const declineReason = ref('')
const showDecline = ref(false)
const artworkBusy = ref(false)
const artworkError = ref('')
const revising = ref(false)

interface SpeedOption {
  key: string
  label: string
  price: string | number
  turnaround_hours?: number | null
  ready_label?: string | null
  surcharge_percent?: number | null
  price_change_percent?: number | null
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
const requestDetail = ref<QuoteRequestSummary | null>(null)
const quoteTitle = computed(() => {
  const p = prefill.value
  const raw = p?.product_type || quote.value?.product || 'print job'
  const label = readable(raw)
  return p?.quantity ? `${p.quantity.toLocaleString('en-KE')} ${label}` : label
})
const shops = computed<ManagerPricingShop[]>(() => manager.pricingPreview?.eligible_shops ?? manager.shopOptions?.results ?? [])
const breakdown = computed(() => manager.pricingPreview?.breakdown ?? null)
const selectedShop = computed(() => shops.value.find(shop => shopKey(shop) === selectedShopId.value) ?? null)
const effectiveMarkupPct = computed(() => {
  const serverRate = Number(breakdown.value?.markup_pct)
  if (Number.isFinite(serverRate)) return serverRate
  const localRate = Number(markupPct.value)
  return Number.isFinite(localRate) ? localRate : 0
})

const editor = computed(() => managerQuoteEditorState(quote.value, { revising: revising.value, sending: sending.value }))
const quoteLocked = computed(() => editor.value.locked)
const showEditor = computed(() => !quoteLocked.value && (!editor.value.sent || revising.value))
const hasPreparedQuote = computed(() => Boolean(quote.value?.latest_response))
const canDecline = computed(() => {
  const row = quote.value
  if (!row) return false
  if (['rejected', 'closed', 'cancelled', 'accepted'].includes(String(row.raw_status || '').toLowerCase())) return false
  return !row.managed_job
})
const feeWaived = computed(() => Boolean(breakdown.value?.fee_waived ?? quote.value?.fee_waived))
const artwork = computed(() => quote.value?.artwork ?? null)
const artworkBlockMessage = computed(() => {
  const message = String(artwork.value?.payment_block_reason || '')
  if (/waiting for your manager/i.test(message)) return 'Approve this artwork before the client can pay.'
  if (/upload your artwork/i.test(message)) return 'Waiting for the client to upload artwork.'
  if (/changes to the artwork|asked for changes/i.test(message)) return 'You asked for changes. Waiting for the client.'
  return message
})
const deliveryAddress = computed(() => {
  const detail = requestDetail.value
  if (detail?.delivery?.address) return detail.delivery.address
  const snapshot = (quote.value?.request_snapshot ?? {}) as Record<string, unknown>
  const details = (snapshot.request_details ?? {}) as Record<string, unknown>
  const delivery = (snapshot.delivery ?? {}) as Record<string, unknown>
  return String(
    detail?.delivery_address
    || details.delivery_address
    || snapshot.delivery_address
    || delivery.address
    || '',
  ).trim()
})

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
      actionError.value = manager.error
      return
    }
    const priced = result.results?.find(shop => shop.eligible !== false)
    if (priced) {
      selectedShopId.value = shopKey(priced)
      openShopId.value = shopKey(priced)
    }
  } finally {
    optionsLoading.value = false
  }
}

async function calculate() {
  if (!id.value || !selectedShopId.value) return
  calculating.value = true
  actionError.value = ''
  try {
    const result = await manager.previewPricing(id.value, {
      specs: specsBody(),
      shop_id: selectedShopId.value,
      markup_pct: markupPct.value,
    })
    if (!result) actionError.value = manager.error
    else await loadSpeedOptions()
  } finally {
    calculating.value = false
  }
}

function speedClientPrice(option: SpeedOption): string {
  const production = Number(option.price)
  if (!Number.isFinite(production)) return '—'
  return formatKSh(Math.round(production * (1 + effectiveMarkupPct.value / 100)))
}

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
        product_category: prefill.value?.product_type || '',
      },
    })
    speedOptions.value = orderSpeedOptions(Array.isArray(payload.options) ? payload.options : [])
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
  if (!id.value || !selectedShopId.value || !manager.shopOptions?.pricing_snapshot) return
  preparing.value = true
  actionError.value = ''
  try {
    const result = await manager.prepare(id.value, {
      shop: selectedShopId.value,
      pricing_snapshot: manager.shopOptions.pricing_snapshot,
      markup_pct: markupPct.value,
    })
    if (!result) {
      actionError.value = manager.error
      return
    }
    actionNote.value = 'Quote prepared. You can send it to the client now.'
    await manager.fetchQuote(id.value)
    const numeric = Number(markupPct.value)
    if (Number.isFinite(numeric) && numeric >= 0) void manager.saveDefaultMarkup(numeric)
  } finally {
    preparing.value = false
  }
}

async function sendQuote() {
  if (!id.value || sending.value || quoteLocked.value) return
  if (!hasPreparedQuote.value) {
    actionError.value = 'Prepare the quote before sending it to the client.'
    return
  }
  sending.value = true
  actionError.value = ''
  try {
    const body: Record<string, string> = {}
    body.broker_margin_value = markupPct.value
    if (selectedSpeed.value) body.speed_tier = selectedSpeed.value
    if (prefill.value?.product_type) body.product_category = prefill.value.product_type
    if (!quote.value?.on_behalf_of_user_id) {
      if (quote.value?.client_name || quote.value?.customer_name) body.client_name = String(quote.value?.client_name || quote.value?.customer_name)
      if (quote.value?.client_phone) body.client_phone = String(quote.value.client_phone)
      if (quote.value?.client_email) body.client_email = String(quote.value.client_email)
    }
    const result = await manager.sendToClient(id.value, body)
    if (!result) {
      actionError.value = manager.error
      return
    }
    sentNote.value = result.offline_client
      ? 'Sent. A client record was created and a claim link is ready.'
      : 'Quote sent to the client.'
    claimUrl.value = result.offline_client && result.client_invite_token
      ? `${window.location.origin}/app/client-invite?token=${result.client_invite_token}`
      : ''
    revising.value = false
    await manager.fetchQuotes()
    await manager.fetchQuote(id.value)
  } finally {
    sending.value = false
  }
}

async function declineQuote() {
  if (!id.value || !declineReason.value.trim() || declining.value) return
  declining.value = true
  actionError.value = ''
  try {
    const result = await manager.declineQuote(id.value, declineReason.value.trim())
    if (!result) {
      actionError.value = manager.error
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
  artworkBusy.value = true
  artworkError.value = ''
  try {
    const payload = await api<Record<string, unknown>>(API.quoteRequests.artwork(id.value), {
      method: 'POST',
      body: { action, note: '' },
    })
    if (quote.value) quote.value.artwork = payload as unknown as ManagerQuoteRow['artwork']
  } catch (caught) {
    artworkError.value = getApiErrorMessage(caught, "We couldn't save that artwork review.")
  } finally {
    artworkBusy.value = false
  }
}

onMounted(async () => {
  if (!id.value) {
    loading.value = false
    actionError.value = 'That quote link is missing a valid id.'
    return
  }
  loading.value = true
  try {
    await manager.fetchQuotes()
    await manager.fetchProfile()
    markupPct.value = String(Number((manager.defaultMarkupRate * 100).toFixed(1)))
    const row = manager.quotes.find(item => item.id === id.value)
    if (row) manager.activeQuote = row
    const [, , detail] = await Promise.all([
      manager.fetchQuote(id.value),
      manager.fetchPrefill(id.value),
      api<QuoteRequestSummary>(API.quoteRequests.detail(id.value)).catch(() => null),
    ])
    requestDetail.value = detail
    await loadOptions()
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div>
    <NuxtLink to="/app/manager/quotes" class="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-[0.18em] text-ink-2 hover:text-role">← Back to quotes</NuxtLink>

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
          <BadgeCheck class="h-3.5 w-3.5" aria-hidden="true" /> 0% Printy fee: your own client
        </p>
        <div v-if="deliveryAddress" class="mt-4 rounded-xl border border-line bg-paper-2/50 p-3">
          <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Deliver to</p>
          <p class="mt-1 break-words text-sm">{{ deliveryAddress }}</p>
        </div>
        <div v-if="prefillRows.length" class="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          <div v-for="row in prefillRows" :key="row.label">
            <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">{{ row.label }}</p>
            <p class="mt-0.5 text-sm">{{ row.value }}</p>
          </div>
        </div>
        <p v-if="prefill?.client_notes" class="mt-4 rounded-xl bg-paper-2 px-3 py-2 text-sm text-ink-2">“{{ prefill.client_notes }}”</p>
      </DesignCard>

      <DesignAlert v-if="editor.sent && !editor.locked" kind="success">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span>{{ sentNote || 'This quote has been sent. Waiting on the client to accept.' }}</span>
          <DesignButton v-if="!revising" tone="outline" size="sm" @click="revising = true">Revise quote</DesignButton>
          <DesignButton v-else tone="ghost" size="sm" @click="revising = false">Cancel revision</DesignButton>
        </div>
      </DesignAlert>
      <DesignAlert v-if="editor.locked" kind="success">{{ editor.sentMessage }}</DesignAlert>
      <DesignAlert v-if="actionNote" kind="success">{{ actionNote }}</DesignAlert>
      <DesignAlert v-if="actionError" kind="error">{{ actionError }}</DesignAlert>

      <DesignCard v-if="artwork" class="p-5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <DesignSectionLabel>Artwork</DesignSectionLabel>
          <span class="rounded-full bg-paper-2 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-ink-2">
            {{ artwork.state === 'uploaded' ? 'File received' : artwork.state === 'with_manager' ? 'Client says you have it' : 'Not received yet' }}
          </span>
        </div>
        <div v-if="artwork.state === 'uploaded' && artwork.files.length" class="mt-3 flex flex-col gap-2">
          <a v-for="file in artwork.files" :key="file.id" :href="file.download_url" target="_blank" rel="noopener" class="flex items-center justify-between rounded-xl border border-line bg-paper-2 px-4 py-3 text-sm hover:border-role">
            <span class="truncate font-semibold">{{ file.name }}</span>
            <span class="text-xs font-bold uppercase tracking-wider text-role-deep">Download</span>
          </a>
        </div>
        <div v-if="artwork.state === 'uploaded'" class="mt-3 flex flex-wrap gap-2">
          <DesignButton v-if="!artwork.approved" tone="primary" size="sm" :disabled="artworkBusy" @click="reviewArtwork('approve')">{{ artworkBusy ? 'Saving…' : 'Approve artwork' }}</DesignButton>
          <DesignButton tone="outline" size="sm" :disabled="artworkBusy" @click="reviewArtwork('request_changes')">Request changes</DesignButton>
        </div>
        <p v-if="artwork.payment_block_reason" class="mt-3 rounded-xl border border-amber/40 bg-amber-soft p-3 text-sm text-ink">{{ artworkBlockMessage }}</p>
        <p v-else-if="artwork.approved" class="mt-3 rounded-xl border border-delivered/30 bg-mint p-3 text-sm text-brand-deep">Artwork approved. The client can pay.</p>
        <div v-if="artwork.state === 'with_manager'" class="mt-3 rounded-xl border border-line bg-paper-2 p-4">
          <p class="text-sm text-ink-2">The client says the artwork is already with you. Confirm it before payment; you can still quote now.</p>
          <div class="mt-3 flex flex-wrap gap-2">
            <DesignButton tone="primary" size="sm" :disabled="artworkBusy" @click="reviewArtwork('approve')">Confirm I have the artwork</DesignButton>
            <DesignButton tone="outline" size="sm" :disabled="artworkBusy" @click="reviewArtwork('request_changes')">I don't have it</DesignButton>
          </div>
          <p v-if="artworkError" class="mt-2 text-xs font-semibold text-red">{{ artworkError }}</p>
        </div>
        <p v-if="artwork.state === 'missing'" class="mt-3 text-sm text-ink-2">No artwork uploaded. You can quote now and the client can add the file before paying.</p>
      </DesignCard>

      <template v-if="showEditor">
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
          <p class="mt-1 text-sm text-ink-2">These timelines are sent with the quote. Your margin is applied to every price so the client can choose one.</p>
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
              <p class="mt-1 text-sm text-ink-2">{{ option.turnaround_hours ? `${option.turnaround_hours} hours` : option.ready_label }}</p>
              <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p class="text-xs text-ink-2">Printer {{ formatKSh(option.price) }}</p>
                <span class="rounded-full bg-paper-2 px-2 py-0.5 text-[11px] font-bold text-ink-2">{{ speedSurchargeLabel(option) }}</span>
              </div>
              <p class="mt-1 text-lg font-bold tabular-nums">{{ speedClientPrice(option) }}</p>
              <p class="text-[11px] text-ink-3">Client price at {{ effectiveMarkupPct }}% margin</p>
            </button>
          </div>
          <p v-else class="mt-3 text-sm text-ink-2">No speed tiers are available for this printer.</p>
        </DesignCard>

        <DesignCard class="p-5">
          <DesignSectionLabel>Margin and price</DesignSectionLabel>
          <div class="mt-4 flex flex-wrap items-center gap-3">
            <input v-model="markupPct" type="range" min="0" max="100" aria-label="Your margin" class="w-56">
            <span class="font-bold tabular-nums">{{ markupPct }}%</span>
            <DesignButton tone="outline" size="sm" :disabled="calculating || !selectedShopId" @click="calculate">{{ calculating ? 'Calculating…' : 'Calculate' }}</DesignButton>
          </div>
          <div v-if="breakdown" class="mt-4 grid gap-2 rounded-2xl border border-line bg-paper-2/40 p-4 text-sm sm:grid-cols-2">
            <p class="flex justify-between gap-3"><span class="text-ink-2">Production cost</span><span class="font-semibold tabular-nums">{{ breakdown.production_cost ? formatKSh(breakdown.production_cost) : '—' }}</span></p>
            <p class="flex justify-between gap-3"><span class="text-ink-2">Your margin</span><span class="font-semibold tabular-nums">{{ breakdown.markup_amount ? formatKSh(breakdown.markup_amount) : '—' }}</span></p>
            <p class="flex justify-between gap-3"><span class="text-ink-2">Printy fee</span><span class="font-semibold tabular-nums">{{ breakdown.platform_fee ? formatKSh(breakdown.platform_fee) : '—' }}</span></p>
            <p class="flex justify-between gap-3 font-bold"><span>Client total</span><span class="tabular-nums">{{ breakdown.client_total ? formatKSh(breakdown.client_total) : (breakdown.broker_client_price ? formatKSh(breakdown.broker_client_price) : '—') }}</span></p>
          </div>
          <div class="mt-4 flex flex-wrap gap-2">
            <DesignButton tone="primary" size="sm" :disabled="preparing || !selectedShopId || !manager.shopOptions?.pricing_snapshot" @click="prepareQuote">
              <Loader2 v-if="preparing" class="h-4 w-4 animate-spin" aria-hidden="true" />
              {{ preparing ? 'Preparing…' : 'Prepare quote' }}
            </DesignButton>
            <DesignButton tone="outline" size="sm" :disabled="sending" @click="sendQuote">{{ sending ? 'Sending…' : 'Send to client' }}</DesignButton>
            <DesignButton v-if="canDecline" tone="ghost" size="sm" @click="showDecline = !showDecline">Decline request</DesignButton>
          </div>
          <div v-if="showDecline" class="mt-3 flex flex-col gap-2 rounded-xl border border-line bg-paper-2 p-3">
            <input v-model="declineReason" placeholder="Reason for declining" class="h-10 rounded-lg border border-line bg-card px-3 text-sm outline-none focus:border-role">
            <div><DesignButton tone="danger" size="sm" :disabled="declining || !declineReason.trim()" @click="declineQuote">{{ declining ? 'Declining…' : 'Confirm decline' }}</DesignButton></div>
          </div>
          <p v-if="claimUrl" class="mt-3 text-sm">Client invite: <a :href="claimUrl" class="font-semibold text-role underline">{{ claimUrl }}</a></p>
        </DesignCard>
      </template>

      <DesignCard v-if="!showEditor" class="p-5">
        <DesignSectionLabel>{{ editor.locked ? 'Quote locked' : 'Next' }}</DesignSectionLabel>
        <p class="mt-2 text-sm text-ink-2">{{ editor.locked ? 'The client accepted this quote. It can no longer be revised.' : 'This quote is with the client. Revise it if the price or ready date changes.' }}</p>
        <div class="mt-3 flex flex-wrap gap-2">
          <DesignButton href="/app/manager/quotes" tone="outline" size="sm">Back to quote board</DesignButton>
        </div>
      </DesignCard>
    </div>
  </div>
</template>
