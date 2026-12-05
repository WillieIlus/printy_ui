<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import DesignCard from '~/components/design/Card.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import SetupStepper from '~/components/printer/SetupStepper.vue'
import { useApi } from '~/composables/useApi'
import { useShopStore } from '~/stores/shop'
import { API } from '~/shared/api-paths'
import { getApiErrorMessage, getApiErrorPayload } from '~/shared/api'
import type { PrinterSetupStatus } from '~/shared/printer-onboarding'
import { RATE_CARD_VERSION_CONFLICT, hasPriceErrors, parsePrice, previewBody, priceErrors, saveBody } from '~/shared/rate-card'
import { getApiErrorCode } from '~/shared/api'

definePageMeta({ layout: 'printer', middleware: 'proto-role' })
useHead({ title: 'Price list' })

interface RatePaperRow {
  key: string
  label?: string
  gsm?: number | null
  size?: string
  supports_double_side?: boolean
  paper_base_price?: string | null
  active: boolean
  [field: string]: unknown
}

interface RateFinishingRow {
  key: string
  label?: string
  name?: string
  unit?: string
  pricing_mode?: string
  price?: string | null
  active: boolean
  [field: string]: unknown
}

interface MasterSettings {
  single_print?: string | null
  double_print?: string | null
  surcharge?: string | null
  surcharge_threshold_gsm?: number | null
  [field: string]: unknown
}

interface ShopDetails {
  shop_name?: string
  whatsapp_number?: string
  location_area?: string
  standard_turnaround_hours?: string | number | null
}

interface ExampleLine {
  key: string
  label: string
  detail?: string
  total?: string | number
  active?: boolean
}

interface ExampleQuote {
  title?: string
  status_text?: string
  line_items?: ExampleLine[]
  missing_fields?: string[]
  production_cost?: string | null
}

interface RateCardSetup {
  paper_rows?: RatePaperRow[]
  finishing_rows?: RateFinishingRow[]
  shop_details?: ShopDetails
  master_settings?: MasterSettings
  version?: string
  completed?: boolean
  is_confirmed?: boolean
  example_quote?: ExampleQuote
  summary?: { pricing_items_added?: number }
}

interface MissingStep {
  code?: string
  title?: string
  hint?: string
}

const { api } = useApi()
const shop = useShopStore()

const loading = ref(true)
const saving = ref(false)
const error = ref('')
const saved = ref('')
const missingSteps = ref<MissingStep[]>([])
const noShop = ref(false)
const wentLive = ref(false)
const setupStatus = ref<PrinterSetupStatus | null>(null)

const papers = ref<RatePaperRow[]>([])
const finishings = ref<RateFinishingRow[]>([])
const master = ref<MasterSettings>({ single_print: '', double_print: '', surcharge: '', surcharge_threshold_gsm: 250 })
const shopDetails = ref<ShopDetails>({})
const version = ref('0')
const confirmed = ref(false)
const exampleQuote = ref<ExampleQuote | null>(null)
const pricingItems = ref(0)

const turnaround = ref<number | null>(null)
const doubleTouched = ref(false)

const PREVIEW_DEBOUNCE_MS = 350

const TURNAROUND_OPTIONS = [
  { hours: 4, label: 'Same day', hint: 'within 4 hours' },
  { hours: 24, label: 'Next day', hint: 'within 24 hours' },
  { hours: 48, label: '2 days', hint: 'within 48 hours' },
  { hours: 72, label: '3 days', hint: 'within 72 hours' },
]

const singlePrint = computed(() => master.value.single_print ?? '')
const doublePrint = computed(() => master.value.double_print ?? '')
const surcharge = computed(() => master.value.surcharge ?? '')
const thresholdGsm = computed(() => Number(master.value.surcharge_threshold_gsm) || 250)

const activePapers = computed(() => papers.value.filter((row) => row.active))
const activeFinishings = computed(() => finishings.value.filter((row) => row.active))

const turnaroundOptions = computed(() => {
  const options = [...TURNAROUND_OPTIONS]
  const current = turnaround.value
  if (current && !options.some((option) => option.hours === current)) {
    options.push({ hours: current, label: `${current} hours`, hint: 'your standard' })
  }
  return options
})

const exampleLines = computed(() => (exampleQuote.value?.line_items ?? []).filter((line) => line.active !== false))

/** The all-in rate-card price for one side of one sheet: paper + print + heavy-stock extra. */
function num(raw: unknown): number {
  return Number(parsePrice(raw).value) || 0
}

function oneSideTotal(row: RatePaperRow): number {
  const paperCost = Number(row.paper_base_price) || 0
  const print = num(singlePrint.value)
  const heavy = (Number(row.gsm) || 0) >= thresholdGsm.value ? num(surcharge.value) : 0
  return paperCost + print + heavy
}

function bothSidesTotal(row: RatePaperRow): number | null {
  if (row.supports_double_side === false) return null
  const paperCost = Number(row.paper_base_price) || 0
  const both = num(doublePrint.value) || num(singlePrint.value) * 2
  const heavy = (Number(row.gsm) || 0) >= thresholdGsm.value ? num(surcharge.value) : 0
  return paperCost + both + heavy
}

function bothSidesLabel(row: RatePaperRow): string {
  if (!row.active) return '—'
  if (hasErrors.value) return '—'
  const total = bothSidesTotal(row)
  return total === null ? 'one side only' : money(total)
}

function money(value: number): string {
  return `KSh ${new Intl.NumberFormat('en-KE', { maximumFractionDigits: 2 }).format(value)}`
}

function applySetup(data: RateCardSetup) {
  applying = true
  papers.value = data.paper_rows ?? []
  finishings.value = data.finishing_rows ?? []
  shopDetails.value = data.shop_details ?? {}
  const settings = data.master_settings ?? {}
  master.value = {
    ...master.value,
    ...settings,
    single_print: settings.single_print ?? '',
    double_print: settings.double_print ?? '',
    surcharge: settings.surcharge ?? '',
  }
  if (!doubleTouched.value && !master.value.double_print && master.value.single_print) {
    master.value.double_print = String((Number(master.value.single_print) || 0) * 2)
  }
  const hours = Number(shopDetails.value.standard_turnaround_hours)
  turnaround.value = Number.isFinite(hours) && hours > 0 ? hours : null
  version.value = data.version ?? '0'
  confirmed.value = Boolean(data.is_confirmed)
  exampleQuote.value = data.example_quote ?? null
  pricingItems.value = data.summary?.pricing_items_added ?? 0
  previewStale.value = false
  void nextTick(() => { applying = false })
}

/* QA BUG-030: strict per-field errors instead of 1e3 → 1000, abc → 0, -5 accepted. */
const errors = computed(() => priceErrors(master.value, finishings.value as unknown as Record<string, unknown>[]))
const hasErrors = computed(() => hasPriceErrors(errors.value))

function validate(): string | null {
  if (errors.value.single_print) return errors.value.single_print
  if (hasErrors.value) return 'Fix the highlighted price before saving.'
  if (!activePapers.value.length) return 'Tick at least one paper you print on.'
  if (!turnaround.value) return 'Choose how long a standard job takes.'
  return null
}

function buildBody() {
  return saveBody(
    papers.value as unknown as Record<string, unknown>[],
    finishings.value as unknown as Record<string, unknown>[],
    master.value,
    shopDetails.value as Record<string, unknown>,
    turnaround.value,
    version.value,
  )
}

/* ── live "What a job will cost" (batch 3 item 3) ──────────────────────────
 * The example used to come only from the setup GET/PATCH, so it changed only
 * after Save. Every edit now asks the server preview (same resolver as save,
 * no side effects) for a fresh example. Stale responses are dropped. */
const previewing = ref(false)
const previewStale = ref(false)
const previewError = ref('')
let previewTimer: ReturnType<typeof setTimeout> | null = null
let previewSeq = 0
let applying = false

async function refreshPreview() {
  if (hasErrors.value) return
  const seq = ++previewSeq
  previewing.value = true
  previewError.value = ''
  try {
    const data = await api<RateCardSetup>(API.rateCard.publicPreview, {
      method: 'POST',
      body: previewBody(
        papers.value as unknown as Record<string, unknown>[],
        finishings.value as unknown as Record<string, unknown>[],
        master.value,
      ),
    })
    if (seq !== previewSeq) return
    if (data?.example_quote) exampleQuote.value = data.example_quote
    previewStale.value = false
  } catch (caught) {
    if (seq !== previewSeq) return
    previewError.value = getApiErrorMessage(caught, "We couldn't update the example. It will update when you save.")
  } finally {
    if (seq === previewSeq) previewing.value = false
  }
}

function schedulePreview() {
  if (previewTimer) clearTimeout(previewTimer)
  previewTimer = setTimeout(() => { void refreshPreview() }, PREVIEW_DEBOUNCE_MS)
}

watch([master, papers, finishings], () => {
  if (applying || loading.value) return
  // Any edit makes an earlier "saved" message stale (QA BUG-016).
  saved.value = ''
  previewStale.value = true
  if (hasErrors.value) {
    if (previewTimer) clearTimeout(previewTimer)
    return
  }
  schedulePreview()
}, { deep: true })

onBeforeUnmount(() => { if (previewTimer) clearTimeout(previewTimer) })

function setMaster(field: 'single_print' | 'double_print' | 'surcharge', event: Event) {
  master.value = { ...master.value, [field]: (event.target as HTMLInputElement).value }
  if (field === 'double_print') doubleTouched.value = true
}

function setFinishingPrice(row: RateFinishingRow, event: Event) {
  row.price = (event.target as HTMLInputElement).value
}

async function reloadAfterConflict() {
  try {
    const data = await api<RateCardSetup>(API.rateCard.setup)
    applySetup(data)
  } catch { /* the error below still tells the printer what happened */ }
  error.value = 'Your price list was changed somewhere else (another tab or device). We loaded the latest saved prices. Check them and save again.'
}

async function save() {
  error.value = ''
  saved.value = ''
  missingSteps.value = []
  const problem = validate()
  if (problem) {
    error.value = problem
    return
  }
  saving.value = true
  try {
    const data = await api<RateCardSetup>(API.rateCard.setup, {
      method: 'PATCH',
      body: buildBody(),
    })
    applySetup(data)
    saved.value = 'Your prices are saved.'
    if (!confirmed.value) {
      await goLive()
    }
  } catch (caught) {
    if (getApiErrorCode(caught) === RATE_CARD_VERSION_CONFLICT) await reloadAfterConflict()
    else error.value = getApiErrorMessage(caught, "We couldn't save your prices. Try again.")
  } finally {
    saving.value = false
  }
}

async function goLive() {
  try {
    // QA BUG-016: going live re-saves the card on the server and bumps its
    // version. Keep that version, or the next Save is a 409 conflict.
    const result = await api<{ completed?: boolean, version?: string }>(API.rateCard.complete, { method: 'POST', body: {} })
    if (result?.version) version.value = String(result.version)
    confirmed.value = true
    wentLive.value = true
    error.value = ''
    missingSteps.value = []
    await refreshSetupStatus()
  } catch (caught) {
    const payload = getApiErrorPayload(caught)
    const steps = payload?.missing_steps
    if (Array.isArray(steps)) missingSteps.value = steps as MissingStep[]
    error.value = getApiErrorMessage(caught, 'Your prices were saved, but going live failed. Try again.')
  }
}

// Keep the both-sides price in step with the one-side price until the user
// edits it themselves (the backend charges double the one-side price by default).
watch(singlePrint, (value) => {
  if (doubleTouched.value || applying) return
  const single = Number(parsePrice(value).value)
  master.value.double_print = Number.isFinite(single) && single > 0 ? String(single * 2) : ''
})

async function refreshSetupStatus() {
  const slug = shop.active?.slug
  if (!slug) return
  try {
    const status = await api<{ setup_status?: PrinterSetupStatus }>(API.rateCard.shopSetupStatus(slug))
    setupStatus.value = status.setup_status ?? null
  } catch {
    setupStatus.value = null
  }
}

onMounted(async () => {
  loading.value = true
  error.value = ''
  try {
    const [data] = await Promise.all([
      api<RateCardSetup>(`${API.rateCard.setup}?activate_defaults=1`),
      shop.fetchShops().catch(() => {}),
    ])
    applySetup(data)
    await refreshSetupStatus()
  } catch (caught) {
    const statusCode = (caught as { statusCode?: number } | null)?.statusCode
    if (statusCode === 404) {
      noShop.value = true
    } else {
      error.value = getApiErrorMessage(caught, "We couldn't load your price list.")
    }
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div>
    <DesignSectionLabel>Printer desk</DesignSectionLabel>
    <div class="mt-1 flex flex-wrap items-center gap-3">
      <h1 class="text-3xl font-bold tracking-tight md:text-4xl">Your price list</h1>
      <span
        v-if="confirmed"
        class="rounded-full border border-delivered/40 bg-delivered-soft px-3 py-1 text-xs font-bold text-ink"
      >● Live</span>
    </div>
    <p class="mt-2 max-w-2xl text-sm text-ink-2">
      These are the prices customers and managers see. Set them once — we do the maths on every quote.
    </p>

    <div v-if="loading" class="mt-6 h-64 animate-pulse rounded-3xl border border-line bg-card" />

    <div v-else-if="noShop" class="mt-6">
      <DesignCard class="p-6">
        <h2 class="text-xl font-bold tracking-tight">Create your shop first</h2>
        <p class="mt-2 max-w-xl text-sm text-ink-2">
          Your price list belongs to your shop. Open your shop (one minute), then come back here
          to set your prices.
        </p>
        <div class="mt-4">
          <DesignButton href="/app/printer/shop">Open my shop →</DesignButton>
        </div>
      </DesignCard>
    </div>

    <div v-else class="mt-6 flex flex-col gap-4 pb-24">
      <SetupStepper :status="setupStatus" :has-shop="true" />

      <DesignCard v-if="wentLive" class="border-delivered/50 bg-delivered-soft p-6">
        <h2 class="text-xl font-bold tracking-tight">You're live! 🎉</h2>
        <p class="mt-1 max-w-xl text-sm text-ink-2">
          Your price list is saved and confirmed — managers can now find and quote your shop.
          Come back anytime to change a price; it saves instantly.
        </p>
        <div class="mt-4 flex flex-wrap gap-2">
          <DesignButton href="/app/printer" size="sm">Go to my dashboard</DesignButton>
          <DesignButton href="/app/printer/shop" size="sm" tone="outline">Shop setup</DesignButton>
        </div>
      </DesignCard>

      <DesignAlert v-if="error" kind="error">{{ error }}</DesignAlert>
      <DesignAlert v-if="saved" kind="success">{{ saved }}</DesignAlert>
      <DesignAlert v-if="!confirmed && !wentLive" kind="warning">
        Your shop isn't visible to managers yet. When your prices look right, tap
        <strong>Save &amp; go live</strong> — it takes one click.
      </DesignAlert>

      <ul v-if="missingSteps.length" class="rounded-xl border border-amber/40 bg-amber-soft p-4 text-sm">
        <li v-for="step in missingSteps" :key="step.code || step.title" class="flex gap-2">
          <span aria-hidden="true">•</span>
          <span><strong>{{ step.title }}</strong> — {{ step.hint }}</span>
        </li>
      </ul>

      <!-- Shop identity (edit on the shop page) -->
      <p class="text-sm text-ink-2">
        <template v-if="shopDetails.shop_name">
          <strong class="text-ink">{{ shopDetails.shop_name }}</strong>
          <template v-if="shopDetails.location_area"> · {{ shopDetails.location_area }}</template>
          <template v-if="shopDetails.whatsapp_number"> · WhatsApp {{ shopDetails.whatsapp_number }}</template>
          ·
        </template>
        <NuxtLink to="/app/printer/shop" class="underline">Edit shop details</NuxtLink>
      </p>

      <!-- 1. Print prices -->
      <DesignCard class="p-6">
        <DesignSectionLabel>1 · Your print prices</DesignSectionLabel>
        <p class="mt-1 text-sm text-ink-2">What do you charge for printing? These apply to every paper below.</p>
        <div class="mt-4 grid gap-4 sm:grid-cols-3">
          <label class="block">
            <span class="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">One side — KSh</span>
            <input
              :value="master.single_print ?? ''"
              type="text" inputmode="decimal" autocomplete="off"
              data-testid="rate-single"
              class="w-full rounded-xl border bg-paper p-3 text-lg font-bold tabular-nums"
              :class="errors.single_print ? 'border-red' : 'border-line'"
              :aria-invalid="Boolean(errors.single_print)"
              placeholder="15"
              @input="setMaster('single_print', $event)"
            >
            <span v-if="errors.single_print" class="mt-1 block text-xs font-semibold text-red" role="alert">{{ errors.single_print }}</span>
            <span v-else class="mt-1 block text-xs text-ink-2">Charge to print one side of one sheet.</span>
          </label>
          <label class="block">
            <span class="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Both sides — KSh</span>
            <input
              :value="master.double_print ?? ''"
              type="text" inputmode="decimal" autocomplete="off"
              data-testid="rate-double"
              class="w-full rounded-xl border bg-paper p-3 text-lg font-bold tabular-nums"
              :class="errors.double_print ? 'border-red' : 'border-line'"
              :aria-invalid="Boolean(errors.double_print)"
              placeholder="30"
              @input="setMaster('double_print', $event)"
            >
            <span v-if="errors.double_print" class="mt-1 block text-xs font-semibold text-red" role="alert">{{ errors.double_print }}</span>
            <span v-else class="mt-1 block text-xs text-ink-2">We pre-fill double the one-side price.</span>
          </label>
          <label class="block">
            <span class="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Thick paper extra — KSh</span>
            <input
              :value="master.surcharge ?? ''"
              type="text" inputmode="decimal" autocomplete="off"
              data-testid="rate-surcharge"
              class="w-full rounded-xl border bg-paper p-3 text-lg font-bold tabular-nums"
              :class="errors.surcharge ? 'border-red' : 'border-line'"
              :aria-invalid="Boolean(errors.surcharge)"
              placeholder="10"
              @input="setMaster('surcharge', $event)"
            >
            <span v-if="errors.surcharge" class="mt-1 block text-xs font-semibold text-red" role="alert">{{ errors.surcharge }}</span>
            <span v-else class="mt-1 block text-xs text-ink-2">Added for paper from {{ thresholdGsm }}gsm up.</span>
          </label>
        </div>
        <p class="mt-3 text-xs text-ink-2">
          Pre-filled with typical prices — change them if yours are different. We add each
          paper's cost automatically, so customers always see the full price.
        </p>
      </DesignCard>

      <!-- 2. Papers -->
      <DesignCard class="p-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <DesignSectionLabel>2 · Papers you print on</DesignSectionLabel>
            <p class="mt-1 text-sm text-ink-2">Tick everything you offer. Untick anything you don't do.</p>
          </div>
          <div class="flex gap-2 text-xs font-semibold">
            <button type="button" class="rounded-lg border border-line px-3 py-1.5" @click="papers.forEach((row) => { row.active = true })">Tick all</button>
            <button type="button" class="rounded-lg border border-line px-3 py-1.5" @click="papers.forEach((row) => { row.active = false })">Clear</button>
          </div>
        </div>
        <div class="mt-4 overflow-x-auto">
          <table class="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr class="text-ink-2">
                <th class="p-2" />
                <th class="p-2">Paper</th>
                <th class="p-2 text-right">Customer pays · 1 side</th>
                <th class="p-2 text-right">· both sides</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in papers" :key="row.key" class="border-t border-line" :class="row.active ? '' : 'opacity-50'">
                <td class="p-2">
                  <input v-model="row.active" type="checkbox" class="h-4 w-4" :aria-label="`Offer ${row.label}`">
                </td>
                <td class="p-2">
                  <span class="font-bold">{{ row.label }}</span>
                  <span class="ml-2 text-xs text-ink-2">{{ row.gsm }}gsm · {{ row.size }}</span>
                </td>
                <td class="p-2 text-right font-bold tabular-nums">{{ row.active ? money(oneSideTotal(row)) : '—' }}</td>
                <td class="p-2 text-right tabular-nums">{{ bothSidesLabel(row) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="mt-3 text-xs text-ink-2">
          Prices update as you type above — paper cost + your print charge.
          (gsm = how thick the paper is: 80 is thin, 300 is card.)
        </p>
      </DesignCard>

      <!-- 3. Turnaround -->
      <DesignCard id="shop-profile" class="p-6 scroll-mt-24">
        <DesignSectionLabel>3 · How fast are you?</DesignSectionLabel>
        <p class="mt-1 text-sm text-ink-2">Pick your standard turnaround — managers filter by this.</p>
        <div class="mt-4 flex flex-wrap gap-2">
          <button
            v-for="option in turnaroundOptions"
            :key="option.hours"
            type="button"
            class="rounded-xl border px-4 py-3 text-left transition"
            :class="turnaround === option.hours ? 'border-role bg-role text-white' : 'border-line bg-paper hover:bg-paper-2'"
            @click="turnaround = option.hours"
          >
            <span class="block text-sm font-bold">{{ option.label }}</span>
            <span class="block text-xs" :class="turnaround === option.hours ? 'text-white/80' : 'text-ink-2'">{{ option.hint }}</span>
          </button>
        </div>
      </DesignCard>

      <!-- 4. Finishing (optional) -->
      <DesignCard class="p-6">
        <DesignSectionLabel>4 · Finishing (optional)</DesignSectionLabel>
        <p class="mt-1 text-sm text-ink-2">Lamination, cutting, binding… tick what you offer and set your price.</p>
        <details class="mt-3">
          <summary class="cursor-pointer rounded-xl border border-line px-4 py-3 text-sm font-bold select-none">
            {{ activeFinishings.length }} of {{ finishings.length }} finishing services ticked — manage
          </summary>
          <div class="mt-3 overflow-x-auto">
            <table class="w-full min-w-[520px] text-left text-sm">
              <thead>
                <tr class="text-ink-2">
                  <th class="p-2" />
                  <th class="p-2">Service</th>
                  <th class="p-2">Unit</th>
                  <th class="p-2">Your price (KSh)</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in finishings" :key="row.key" class="border-t border-line" :class="row.active ? '' : 'opacity-50'">
                  <td class="p-2">
                    <input v-model="row.active" type="checkbox" class="h-4 w-4" :aria-label="`Offer ${row.label || row.name}`">
                  </td>
                  <td class="p-2 font-bold">{{ row.label || row.name }}</td>
                  <td class="p-2 text-xs text-ink-2">per {{ row.unit || row.pricing_mode || 'job' }}</td>
                  <td class="p-2">
                    <input
                      :value="row.price ?? ''"
                      type="text" inputmode="decimal" autocomplete="off"
                      class="w-28 rounded-lg border bg-paper p-2 text-right font-bold tabular-nums"
                      :class="errors.finishing[row.key] ? 'border-red' : 'border-line'"
                      :aria-invalid="Boolean(errors.finishing[row.key])"
                      :aria-label="`Price for ${row.label || row.name}`"
                      @input="setFinishingPrice(row, $event)"
                    >
                    <span v-if="errors.finishing[row.key]" class="mt-1 block text-xs font-semibold text-red" role="alert">{{ errors.finishing[row.key] }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </details>
      </DesignCard>

      <!-- Review -->
      <DesignCard v-if="exampleQuote" class="p-6">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <DesignSectionLabel>What a job will cost</DesignSectionLabel>
          <span class="text-xs font-semibold text-ink-2" data-testid="example-status" aria-live="polite">
            {{ hasErrors ? 'Fix the highlighted price to update' : previewing || previewStale ? 'Updating…' : 'Up to date' }}
          </span>
        </div>
        <h2 class="mt-2 text-lg font-bold">{{ exampleQuote.title }}</h2>
        <p class="text-xs text-ink-2">{{ exampleQuote.status_text }}</p>
        <p v-if="previewError" class="mt-2 text-xs font-semibold text-red">{{ previewError }}</p>
        <ul class="mt-3 flex flex-col gap-2 text-sm" data-testid="example-lines" :class="previewing || previewStale || hasErrors ? 'opacity-60' : ''">
          <li v-for="line in exampleLines" :key="line.key" class="flex items-baseline justify-between gap-4 border-b border-line pb-2">
            <span>
              <strong>{{ line.label }}</strong>
              <span v-if="line.detail" class="block text-xs text-ink-2">{{ line.detail }}</span>
            </span>
            <span class="font-bold tabular-nums">KSh {{ Number(line.total || 0).toLocaleString('en-KE') }}</span>
          </li>
        </ul>
        <p v-if="exampleQuote.production_cost" class="mt-3 flex items-baseline justify-between gap-4 text-sm" data-testid="example-total">
          <strong>Total</strong>
          <span class="text-lg font-bold tabular-nums">KSh {{ Number(exampleQuote.production_cost || 0).toLocaleString('en-KE') }}</span>
        </p>
        <p v-if="exampleQuote.missing_fields?.length" class="mt-3 text-xs text-ink-2">
          Still needed: {{ exampleQuote.missing_fields.join(', ') }}
        </p>
        <p v-if="pricingItems" class="mt-3 text-xs text-ink-2">{{ pricingItems }} prices on your list.</p>
      </DesignCard>

      <!-- Action bar -->
      <div class="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/95 backdrop-blur">
        <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <p class="text-xs text-ink-2">
            <template v-if="confirmed">Your list is live — changes save instantly.</template>
            <template v-else>One button and your shop goes live — you can change prices anytime.</template>
          </p>
          <DesignButton :disabled="saving" @click="save">
            {{ saving ? 'Saving…' : confirmed ? 'Save changes' : 'Save & go live' }}
          </DesignButton>
        </div>
      </div>
    </div>
  </div>
</template>
