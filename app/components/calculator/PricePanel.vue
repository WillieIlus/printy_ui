<script setup lang="ts">
import { computed } from 'vue'
import { formatKShTotal } from '~/utils/money'
import { useCalculatorStore } from '~/stores/calculator'
import { PENDING_READY, speedPriceOptions } from '~/shared/calculator-speed-pricing'

const store = useCalculatorStore()
const speed = computed(() => store.spec?.speed_tier ?? 'standard')
const selectedSpeed = computed(() => speedPriceOptions(store.preview).find(option => option.key === speed.value))
// Legacy draft previews may carry only a server median, without a tier list.
const median = computed(() => !store.preview?.speed_options?.length && store.previewMedian != null && store.previewMedian > 0
  && (store.previewSpec?.speed_tier ?? 'standard') === speed.value ? formatKShTotal(store.previewMedian) : '')
const range = computed(() => (store.previewSpec?.speed_tier ?? 'standard') === speed.value ? store.preview?.display_price_text : '')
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
</script>

<template>
  <div class="relative overflow-hidden rounded-2xl bg-ink p-6 text-paper">
    <div class="dot-grid-light absolute inset-0 opacity-40" aria-hidden="true" />
    <div class="relative">
      <p class="text-xs font-bold uppercase tracking-[0.18em] text-paper">Estimated buyer price</p>
      <p v-if="store.quantityError" class="mt-2 text-sm font-semibold text-red-soft">{{ store.quantityError }}</p>
      <p v-else-if="store.configStatus === 'error' && !store.preview" class="mt-2 text-sm font-semibold text-red-soft">{{ store.configError || 'We could not load the calculator right now.' }}</p>
      <p v-else-if="store.previewStatus === 'loading'" class="mt-2 text-lg font-semibold text-paper/70">Checking live prices…</p>
      <p v-else-if="store.paperError" class="mt-2 text-sm font-semibold text-red-soft">{{ store.paperError }}</p>
      <p v-else-if="store.previewError" class="mt-2 text-sm font-semibold text-red-soft">{{ store.previewError }}</p>
      <div v-else-if="cannotPrice" data-testid="price-unavailable">
        <p aria-live="polite" class="mt-2 text-2xl font-bold tracking-tight">No instant price for this job</p>
        <p class="mt-2 text-sm text-paper/80">{{ cannotPriceReason }}</p>
        <p class="mt-1 text-xs text-paper/60">Request a quote and a verified manager will price it for you.</p>
      </div>
      <template v-else>
        <p aria-live="polite" class="mt-2 text-4xl font-bold tabular-nums tracking-tight">
          {{ selectedSpeed?.text || range || median || '—' }}
        </p>
        <p v-if="selectedSpeed?.text && range && range !== selectedSpeed.text" class="mt-1 text-sm">{{ range }}</p>
        <p class="mt-2 text-sm">{{ store.preview?.source_label || 'Estimate' }}. Your manager confirms the final price.</p>
        <p class="mt-2 text-xs text-paper/90" data-testid="price-speed">{{ selectedSpeed ? `${selectedSpeed.label} speed ·` : '' }} {{ selectedSpeed?.ready || PENDING_READY }}</p>
      </template>
    </div>
  </div>
</template>
