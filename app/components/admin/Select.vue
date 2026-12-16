<script setup lang="ts">
import type { AdminSelectOption } from '~/shared/admin'

withDefaults(defineProps<{
  modelValue?: string
  options: AdminSelectOption[]
  label?: string
  ariaLabel?: string
  disabled?: boolean
}>(), {
  modelValue: '',
  label: '',
  ariaLabel: '',
  disabled: false,
})

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

function onChange(event: Event) {
  emit('update:modelValue', (event.target as HTMLSelectElement).value)
}
</script>

<template>
  <label class="flex min-w-0 flex-col gap-1">
    <span v-if="label" class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">{{ label }}</span>
    <select
      :value="modelValue ?? ''"
      :disabled="disabled"
      :aria-label="ariaLabel || label || undefined"
      class="h-10 w-full min-w-0 rounded-xl border border-line bg-card px-3 text-[13px] font-medium text-ink disabled:cursor-not-allowed disabled:opacity-60"
      @change="onChange"
    >
      <option v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</option>
    </select>
  </label>
</template>
