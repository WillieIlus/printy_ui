<script setup lang="ts">
import DesignSectionLabel from '~/components/design/SectionLabel.vue'

withDefaults(defineProps<{
  title: string
  eyebrow?: string
  description?: string
  count?: number | null
  countLabel?: string
  loading?: boolean
}>(), {
  eyebrow: 'Admin desk',
  description: '',
  count: null,
  countLabel: 'records',
  loading: false,
})
</script>

<template>
  <div class="flex flex-wrap items-end justify-between gap-4">
    <div class="min-w-0 flex-1">
      <DesignSectionLabel>{{ eyebrow }}</DesignSectionLabel>
      <div class="mt-2 flex flex-wrap items-center gap-2.5">
        <h1 class="text-2xl font-bold tracking-tight sm:text-3xl">{{ title }}</h1>
        <span
          v-if="count !== null && !loading"
          class="inline-flex items-center rounded-full border border-line bg-card px-2.5 py-1 font-mono text-[10.5px] font-semibold tabular-nums text-ink-2"
        >
          {{ count }} {{ count === 1 ? countLabel.replace(/s$/, '') : countLabel }}
        </span>
      </div>
      <p v-if="description" class="mt-2 max-w-2xl text-sm text-ink-2">{{ description }}</p>
    </div>
    <div v-if="$slots.actions" class="flex flex-wrap items-center gap-2">
      <slot name="actions" />
    </div>
  </div>
</template>
