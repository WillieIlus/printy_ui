<script setup lang="ts">
import { computed } from 'vue'
import { ArrowUpRight } from 'lucide-vue-next'
import AttentionDot from '~/components/AttentionDot.vue'

const props = withDefaults(defineProps<{
  label: string
  value: string
  hint?: string
  amber?: boolean
  to?: string
  ariaLabel?: string
  /** Server attention count for this card; omit for no badge. */
  attentionCount?: number | null
  attentionLabel?: string
}>(), {
  hint: '',
  amber: false,
  to: '',
  ariaLabel: '',
  attentionCount: null,
  attentionLabel: '',
})

const shellClass = computed(() => [
  'relative block rounded-2xl border border-line bg-card p-4 shadow-card',
  props.amber && 'border-amber/40 bg-amber-soft/40',
])
const linkClass = computed(() => [
  ...shellClass.value,
  'group transition-all duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-role active:translate-y-0',
])
const hasAttention = computed(() => props.attentionCount !== null && props.attentionCount !== undefined)
</script>

<template>
  <NuxtLink
    v-if="to"
    :to="to"
    :aria-label="ariaLabel || `Open ${label}`"
    :class="linkClass"
  >
    <span class="pointer-events-none absolute right-3 top-3 flex items-center gap-1.5">
      <AttentionDot v-if="hasAttention" :count="attentionCount" :label="attentionLabel || label" />
      <ArrowUpRight
        class="h-4 w-4 text-ink-3 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
        aria-hidden="true"
      />
    </span>
    <p class="pr-5 text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">{{ label }}</p>
    <p class="mt-1 text-2xl font-bold tabular-nums tracking-tight" :class="amber && 'text-amber'">{{ value }}</p>
    <p v-if="hint" class="mt-0.5 text-xs text-ink-2">{{ hint }}</p>
  </NuxtLink>
  <div v-else :class="shellClass">
    <span v-if="hasAttention" class="pointer-events-none absolute right-3 top-3">
      <AttentionDot :count="attentionCount" :label="attentionLabel || label" />
    </span>
    <p class="pr-5 text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">{{ label }}</p>
    <p class="mt-1 text-2xl font-bold tabular-nums tracking-tight" :class="amber && 'text-amber'">{{ value }}</p>
    <p v-if="hint" class="mt-0.5 text-xs text-ink-2">{{ hint }}</p>
  </div>
</template>
