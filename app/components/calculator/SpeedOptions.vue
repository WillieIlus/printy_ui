<script setup lang="ts">
import { computed } from 'vue'
import { useCalculatorStore } from '~/stores/calculator'
import { speedPriceOptions } from '~/shared/calculator-speed-pricing'

const store = useCalculatorStore()
const selected = computed(() => store.spec?.speed_tier ?? 'standard')
const options = computed(() => speedPriceOptions(store.preview, store.previewSpec?.speed_tier ?? selected.value, store.config?.speed_tiers ?? []))

function choose(key: string) {
  if (!store.spec) return
  store.setSpec({ ...store.spec, speed_tier: key, ...(key === 'standard' ? { urgency_type: 'standard' } : {}) })
}
</script>

<template>
  <div>
    <h3 class="text-xl font-bold tracking-tight">Same job. <span class="text-role">Pick how fast.</span></h3>
    <div v-if="options.length" class="mt-4 grid gap-3 sm:grid-cols-3">
      <button
        v-for="option in options"
        :key="option.key"
        type="button"
        :aria-pressed="selected === option.key"
        class="rounded-2xl border p-4 text-left transition-all duration-300 active:scale-[0.98]"
        :class="selected === option.key ? 'border-role bg-role-soft shadow-card' : 'border-line bg-card hover:bg-paper-2'"
        @click="choose(option.key)"
      >
        <p class="text-sm font-bold">{{ option.label }}</p>
        <p class="mt-1 text-xl font-bold tabular-nums">{{ option.text || '—' }}</p>
        <p class="mt-1 text-xs font-semibold">{{ option.turnaroundHours ? `Ready in about ${option.turnaroundHours}h` : 'Timing confirmed with your quote' }}</p>
        <p class="mt-2 text-[11px] text-ink-3">Estimate, not a guarantee</p>
      </button>
    </div>
    <p v-else class="mt-3 text-sm text-ink-2">Live speed options will appear when this job can be priced.</p>
    <p class="mt-3 text-xs text-ink-2">Price and date are locked once you accept and pay.</p>
  </div>
</template>
