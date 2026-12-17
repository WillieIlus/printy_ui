<script setup lang="ts">
import { ArrowUpRight } from 'lucide-vue-next'

withDefaults(defineProps<{
  to?: string
  ariaLabel?: string
}>(), {
  to: '',
  ariaLabel: '',
})
</script>

<template>
  <NuxtLink
    v-if="to"
    :to="to"
    :aria-label="ariaLabel || undefined"
    class="group relative block rounded-2xl border border-line bg-card p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-role active:translate-y-0"
  >
    <ArrowUpRight
      class="pointer-events-none absolute right-4 top-4 h-4 w-4 text-ink-3 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
      aria-hidden="true"
    />
    <slot />
  </NuxtLink>
  <div v-else class="rounded-2xl border border-line bg-card p-5 shadow-card">
    <slot />
  </div>
</template>
