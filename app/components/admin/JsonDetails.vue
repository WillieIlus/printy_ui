<script setup lang="ts">
import { computed } from 'vue'
import { prettyJson } from '~/shared/admin'

const props = withDefaults(defineProps<{
  value: unknown
  summary?: string
}>(), { summary: 'View raw data' })

const text = computed(() => prettyJson(props.value))
const hasValue = computed(() => {
  const value = props.value
  if (value === null || value === undefined || value === '') return false
  if (typeof value === 'object' && !Array.isArray(value) && Object.keys(value as Record<string, unknown>).length === 0) return false
  if (Array.isArray(value) && value.length === 0) return false
  return true
})
</script>

<template>
  <details v-if="hasValue" class="rounded-xl border border-line bg-paper-2/35 px-3.5 py-2.5 text-xs">
    <summary class="cursor-pointer font-semibold text-ink-2 hover:text-ink">{{ summary }}</summary>
    <pre class="mt-2.5 max-h-80 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-ink-2">{{ text }}</pre>
  </details>
</template>
