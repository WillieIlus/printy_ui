<script setup lang="ts">
import { computed } from 'vue'
import { ArrowUpRight } from 'lucide-vue-next'

const props = defineProps<{
  label: string
  value: string | number
  hint?: string
  to: string
}>()

const ariaLabel = computed(() => `Open ${props.label}${props.hint ? ` — ${props.hint}` : ''}`)
</script>

<template>
  <NuxtLink
    :to="to"
    :aria-label="ariaLabel"
    class="group relative block rounded-2xl border border-line bg-card p-4 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-role active:translate-y-0"
  >
    <div class="flex items-start justify-between gap-2">
      <p class="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink-3">{{ label }}</p>
      <ArrowUpRight class="h-3.5 w-3.5 shrink-0 text-ink-3 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true" />
    </div>
    <p class="mt-2 font-mono text-2xl font-semibold tabular-nums text-ink">{{ value }}</p>
    <p v-if="hint" class="mt-1 text-[11px] text-ink-3">{{ hint }}</p>
  </NuxtLink>
</template>
