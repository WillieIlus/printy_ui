<script setup lang="ts">
import { computed } from 'vue'
import { useCalculatorStore } from '~/stores/calculator'
import { ESTIMATE_NOTE, speedPriceOptions, usuallyReadyText } from '~/shared/calculator-speed-pricing'

const store = useCalculatorStore()
const selected = computed(() => store.spec?.speed_tier ?? 'standard')
const options = computed(() => speedPriceOptions(store.preview, store.previewSpec?.speed_tier ?? selected.value, store.config?.speed_tiers ?? []))

/** QA BUG-033: working-hours turnaround per tier, shown as working days. */
function readyText(option: { key: string, turnaroundHours: number | null }): string {
  return usuallyReadyText(store.tierTurnaroundHours[option.key] ?? option.turnaroundHours)
}

/**
 * QA BUG-012: speed is carried by `speed_tier` alone. `urgency_type` is kept at
 * 'standard' for every tier (the server prices speed from the tier; non-standard
 * urgency values only blank the preview), so switching Fastest → Standard always
 * returns to the base price.
 */
function choose(key: string) {
  if (!store.spec) return
  store.setSpec({ ...store.spec, speed_tier: key, urgency_type: 'standard' })
}
</script>

<template>
  <div>
    <h3 id="calculator-speed-heading" class="text-xl font-bold tracking-tight">Same job. <span class="text-role">Pick how fast.</span></h3>
    <div v-if="options.length" role="group" aria-labelledby="calculator-speed-heading" class="mt-4 grid gap-3 sm:grid-cols-3" data-testid="speed-options">
      <button
        v-for="option in options"
        :key="option.key"
        type="button"
        :data-speed="option.key"
        :aria-label="`Speed: ${option.label}${option.text ? `, ${option.text}` : ''}`"
        :aria-pressed="selected === option.key"
        class="rounded-2xl border p-4 text-left transition-all duration-300 active:scale-[0.98]"
        :class="selected === option.key ? 'border-role bg-role-soft shadow-card' : 'border-line bg-card hover:bg-paper-2'"
        @click="choose(option.key)"
      >
        <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-3">Speed</p>
        <p class="text-sm font-bold">{{ option.label }}</p>
        <p class="mt-1 text-xl font-bold tabular-nums">{{ option.text || '—' }}</p>
        <p class="mt-1 text-xs font-semibold" :data-testid="`speed-ready-${option.key}`">{{ readyText(option) }}</p>
        <p class="mt-2 text-[11px] text-ink-3">{{ ESTIMATE_NOTE.charAt(0).toUpperCase() + ESTIMATE_NOTE.slice(1) }}</p>
      </button>
    </div>
    <p v-else class="mt-3 text-sm text-ink-2">Live speed options will appear when this job can be priced.</p>
    <p class="mt-3 text-xs text-ink-2">Price and date are locked once you accept and pay.</p>
  </div>
</template>
