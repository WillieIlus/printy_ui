<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  label: string
  name?: string
  tone?: 'mine' | 'waiting' | 'done'
}>(), {
  name: '',
  tone: 'waiting',
})

const initials = computed(() => {
  const words = String(props.name || props.label || '').replace(/^waiting (for|on) (the )?/i, '').split(/\s+/).filter(Boolean)
  return words.map(part => part.charAt(0)).slice(0, 2).join('').toUpperCase() || '•'
})

const shell = computed(() => props.tone === 'mine'
  ? 'border-red/30 bg-red-soft text-red'
  : props.tone === 'done'
    ? 'border-delivered/30 bg-delivered-soft text-delivered'
    : 'border-line bg-card text-ink')

const avatar = computed(() => props.tone === 'mine'
  ? 'bg-red text-white'
  : props.tone === 'done'
    ? 'bg-delivered text-white'
    : 'bg-paper-3 text-ink-2')
</script>

<template>
  <span class="inline-flex min-h-[44px] items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold" :class="shell" data-testid="owner-pill">
    <span class="flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold" :class="avatar" aria-hidden="true">{{ initials }}</span>
    <span>{{ label }}</span>
  </span>
</template>
