<script setup lang="ts">
withDefaults(defineProps<{
  label: string
  value: string
  hint?: string
  amber?: boolean
}>(), {
  hint: '',
  amber: false,
})
</script>

<template>
  <div class="rounded-2xl border border-line bg-card p-4 shadow-card" :class="amber && 'border-amber/40 bg-amber-soft/40'">
    <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">{{ label }}</p>
    <p class="mt-1 text-2xl font-bold tabular-nums tracking-tight" :class="amber && 'text-amber'">{{ value }}</p>
    <p v-if="hint" class="mt-0.5 text-xs text-ink-2">{{ hint }}</p>
  </div>
</template>
