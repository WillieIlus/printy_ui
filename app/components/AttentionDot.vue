<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  /** Omit for a single-card dot; pass a count for the numbered pill. */
  count?: number | null
  /** Accessible label, announced as "Needs your action: <label>". */
  label?: string
  needsYou?: boolean
}>(), {
  count: null,
  label: '',
  needsYou: true,
})

const isCount = computed(() => props.count !== null && props.count !== undefined)
const numericCount = computed(() => {
  const value = Number(props.count)
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0
})
const visible = computed(() => props.needsYou && (!isCount.value || numericCount.value > 0))
const display = computed(() => numericCount.value > 9 ? '9+' : String(numericCount.value))
const ariaLabel = computed(() => props.label ? `Needs your action: ${props.label}` : 'Needs your action')
</script>

<template>
  <span
    v-if="visible"
    class="inline-flex shrink-0 items-center justify-center bg-red font-bold leading-none text-white"
    :class="isCount ? 'min-w-5 rounded-full px-1.5 py-0.5 text-[10px] tabular-nums' : 'h-2.5 w-2.5 rounded-full'"
    role="img"
    :aria-label="ariaLabel"
    :data-count="isCount ? display : undefined"
    data-testid="attention-dot"
  >{{ isCount ? display : '' }}</span>
</template>
