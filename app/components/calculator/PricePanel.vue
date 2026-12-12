<script setup lang="ts">
import { computed } from 'vue'
import { useCalculatorStore } from '~/stores/calculator'
import { ESTIMATE_NOTE, speedPriceOptions, usuallyReadyText } from '~/shared/calculator-speed-pricing'
import { formatKShPerPiece, formatKShTotal } from '~/utils/money'

const store = useCalculatorStore()
const median = computed(() => {
  const value = store.preview?.market_range?.median
  const numeric = value === null || value === undefined || value === '' ? Number.NaN : Number(value)
  return Number.isFinite(numeric) ? numeric : null
})
const priceText = computed(() => median.value !== null ? formatKShTotal(median.value) : (store.preview?.display_price_text || ''))
const quantity = computed(() => Number(store.spec?.quantity) || 0)
const perPieceText = computed(() => median.value !== null && quantity.value > 1 ? `${formatKShPerPiece(median.value / quantity.value)} each` : '')
const speed = computed(() => store.spec?.speed_tier ?? 'standard')
const selectedSpeed = computed(() => speedPriceOptions(store.preview, store.previewSpec?.speed_tier ?? speed.value, store.config?.speed_tiers ?? []).find(option => option.key === speed.value))
/**
 * QA BUG-010: when the server cannot price the job (can_calculate false) it
 * still sends display_price_text "KES 0.00". That is not a price: show why
 * and point to a quote instead.
 */
const cannotPrice = computed(() => Boolean(store.preview) && store.preview?.can_calculate === false)
const cannotPriceReason = computed(() => {
  const preview = store.preview as { summary?: unknown, missing_fields?: unknown } | null
  const missing = Array.isArray(preview?.missing_fields) ? preview!.missing_fields as string[] : []
  const product = store.config?.products?.find(item => item.key === store.spec?.product_type)
  // e.g. Large Format needs a material, but no printer lists one yet: asking
  // the visitor to "choose material" from an empty list is a dead end.
  const unpickable = missing.some(key => {
    const field = product?.fields?.find(item => item.key === key) as { options?: unknown[] } | undefined
    return Boolean(field) && Array.isArray(field!.options) && field!.options.length === 0
  })
  if (unpickable) return 'No printer on Printy lists prices for this yet.'
  const summary = String(preview?.summary ?? '').trim()
  return summary || 'This job needs a manager to price it.'
})
const turnaroundText = computed(() => {
  // QA BUG-033: working-hours turnaround from the speed tiers, as working days.
  const hours = store.tierTurnaroundHours[speed.value] ?? selectedSpeed.value?.turnaroundHours
  const ready = usuallyReadyText(hours)
  const timing = ready.startsWith('Usually') ? `${ready} · ${ESTIMATE_NOTE}` : ready
  // QA BUG-012: say which speed this price includes, so a paper change while
  // Fastest is selected is not mistaken for the Standard price.
  const label = selectedSpeed.value?.label
  return label ? `${label} speed · ${timing}` : timing
})
</script>

<template>
  <div class="relative overflow-hidden rounded-2xl bg-ink p-6 text-paper">
    <div class="dot-grid-light absolute inset-0 opacity-40" aria-hidden="true" />
    <div class="relative">
      <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-paper/60">Instant price</p>
      <p v-if="store.quantityError" class="mt-2 text-sm font-semibold text-red-soft">{{ store.quantityError }}</p>
      <p v-else-if="store.configStatus === 'error' && !store.preview" class="mt-2 text-sm font-semibold text-red-soft">{{ store.configError || 'We could not load the calculator right now.' }}</p>
      <p v-else-if="store.previewStatus === 'loading'" class="mt-2 text-lg font-semibold text-paper/70">Checking live pricesâ€¦</p>
      <p v-else-if="store.previewError" class="mt-2 text-sm font-semibold text-red-soft">{{ store.previewError }}</p>
      <div v-else-if="cannotPrice" data-testid="price-unavailable">
        <p aria-live="polite" class="mt-2 text-2xl font-bold tracking-tight">No instant price for this job</p>
        <p class="mt-2 text-sm text-paper/80">{{ cannotPriceReason }}</p>
        <p class="mt-1 text-xs text-paper/60">Request a quote and a verified manager will price it for you.</p>
      </div>
      <template v-else>
        <p aria-live="polite" class="mt-2 text-4xl font-bold tabular-nums tracking-tight">
          {{ priceText || '—' }}
          <span v-if="perPieceText" class="text-base font-semibold text-paper/70">· {{ perPieceText }}</span>
        </p>
        <p class="mt-2 text-xs text-paper/90" data-testid="price-speed">{{ turnaroundText }}</p>
      </template>
    </div>
  </div>
</template>
