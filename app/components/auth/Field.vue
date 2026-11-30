<script setup lang="ts">
defineProps<{
  label: string
  helper?: string
  error?: string
}>()
</script>

<template>
  <label class="block">
    <span class="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">{{ label }}</span>
    <slot />
    <span v-if="helper && !error" class="mt-1 block text-xs text-ink-2">{{ helper }}</span>
    <span v-if="error" role="alert" class="mt-1 block text-xs font-semibold text-red">{{ error }}</span>
  </label>
</template>
