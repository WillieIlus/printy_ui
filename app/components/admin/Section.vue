<script setup lang="ts">
withDefaults(defineProps<{
  title?: string
  eyebrow?: string
  description?: string
  id?: string
}>(), {
  title: '',
  eyebrow: '',
  description: '',
  id: undefined,
})
</script>

<template>
  <section :id="id" class="rounded-2xl border border-line bg-card p-4 shadow-card sm:p-5">
    <div v-if="title || eyebrow || $slots.actions" class="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0">
        <p v-if="eyebrow" class="font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-ink-3">{{ eyebrow }}</p>
        <h2 v-if="title" class="text-base font-bold tracking-tight text-ink sm:text-lg">{{ title }}</h2>
        <p v-if="description" class="mt-1 max-w-2xl text-xs text-ink-2">{{ description }}</p>
      </div>
      <div v-if="$slots.actions" class="flex flex-wrap items-center gap-2">
        <slot name="actions" />
      </div>
    </div>
    <slot />
  </section>
</template>
