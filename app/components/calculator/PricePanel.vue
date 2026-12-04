<script setup lang="ts">
import { computed } from 'vue'
import { useCalculatorStore } from '~/stores/calculator'
import { speedPriceOptions } from '~/shared/calculator-speed-pricing'
import { formatKSh } from '~/utils/money'

const store = useCalculatorStore()
const median = computed(() => {
  const value = store.preview?.market_range?.median
  const numeric = value === null || value === undefined || value === '' ? Number.NaN : Number(value)
  return Number.isFinite(numeric) ? numeric : null
})
const priceText = computed(() => median.value !== null ? formatKSh(median.value) : (store.preview?.display_price_text || ''))
const quantity = computed(() => Number(store.spec?.quantity) || 0)
const perPieceText = computed(() => median.value !== null && quantity.value > 1 ? `${formatKSh(median.value / quantity.value)} each` : '')
const speed = computed(() => store.spec?.speed_tier ?? 'standard')
const selectedSpeed = computed(() => speedPriceOptions(store.preview, store.previewSpec?.speed_tier ?? speed.value, store.config?.speed_tiers ?? []).find(option => option.key === speed.value))
const turnaroundText = computed(() => {
  const hours = selectedSpeed.value?.turnaroundHours
  const timing = typeof hours === 'number' && hours > 0 ? `Ready in about ${hours}h` : 'Timing confirmed with your quote'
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
      <p v-else-if="store.previewStatus === 'loading'" class="mt-2 text-lg font-semibold text-paper/70">Checking live prices…</p>
      <p v-else-if="store.previewError" class="mt-2 text-sm font-semibold text-red-soft">{{ store.previewError }}</p>
      <template v-else>
        <p aria-live="polite" class="mt-2 text-4xl font-bold tabular-nums tracking-tight">
          {{ priceText || '—' }}
          <span v-if="perPieceText" class="text-base font-semibold text-paper/70">· {{ perPieceText }}</span>
        </p>
        <p class="mt-2 text-xs text-paper/60" data-testid="price-speed">{{ turnaroundText }}</p>
      </template>
    </div>
  </div>
</template>
