<script setup lang="ts">
import { computed } from 'vue'
import { ArrowUpRight } from 'lucide-vue-next'
import AttentionDot from '~/components/AttentionDot.vue'

const props = withDefaults(defineProps<{
  to?: string
  ariaLabel?: string
  /** Server attention count for this card; omit for no badge. */
  attentionCount?: number | null
  attentionLabel?: string
}>(), {
  to: '',
  ariaLabel: '',
  attentionCount: null,
  attentionLabel: '',
})

const hasAttention = computed(() => props.attentionCount !== null && props.attentionCount !== undefined)
</script>

<template>
  <NuxtLink
    v-if="to"
    :to="to"
    :aria-label="ariaLabel || undefined"
    class="group relative block rounded-2xl border border-line bg-card p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-role active:translate-y-0"
  >
    <span class="pointer-events-none absolute right-4 top-4 flex items-center gap-1.5">
      <AttentionDot v-if="hasAttention" :count="attentionCount" :label="attentionLabel || ariaLabel" />
      <ArrowUpRight
        class="h-4 w-4 text-ink-3 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
        aria-hidden="true"
      />
    </span>
    <slot />
  </NuxtLink>
  <div v-else class="relative rounded-2xl border border-line bg-card p-5 shadow-card">
    <span v-if="hasAttention" class="pointer-events-none absolute right-4 top-4">
      <AttentionDot :count="attentionCount" :label="attentionLabel || ariaLabel" />
    </span>
    <slot />
  </div>
</template>
