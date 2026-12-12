<script setup lang="ts">
import { computed } from 'vue'
import { AlertCircle, Check } from 'lucide-vue-next'
import type { StatusBadgeVariant } from '~/shared/next-step'

const props = withDefaults(defineProps<{
  variant: StatusBadgeVariant
  label?: string
  to?: string
  overdue?: boolean
}>(), {
  label: '',
  to: undefined,
  overdue: false,
})

const classes = computed(() => {
  const base = [
    'inline-flex shrink-0 items-center gap-2 rounded-full font-bold text-xs',
    props.to ? 'min-h-[44px] px-3' : 'min-h-6 px-2.5',
  ]
  if (props.variant === 'needs-you') {
    return [...base, 'bg-red text-white', props.overdue ? 'ring-2 ring-red/30' : '']
  }
  if (props.variant === 'waiting') {
    return [
      ...base,
      props.overdue
        ? 'bg-amber-soft text-ink ring-1 ring-amber/40'
        : 'bg-paper-2 text-ink-2 ring-1 ring-line',
    ]
  }
  if (props.variant === 'done') {
    return [...base, 'bg-delivered-soft text-delivered']
  }
  return [...base, 'bg-paper-2 text-ink-2 ring-1 ring-line']
})

const dotClass = computed(() =>
  props.overdue ? 'bg-amber' : 'bg-ink-3',
)
</script>

<template>
  <NuxtLink
    v-if="to"
    :to="to"
    :class="classes"
    data-testid="status-badge"
    :data-variant="variant"
  >
    <AlertCircle v-if="variant === 'needs-you'" class="h-4 w-4" aria-hidden="true" />
    <span v-if="variant === 'waiting'" class="h-2 w-2 rounded-full" :class="dotClass" aria-hidden="true" />
    <Check v-if="variant === 'done'" class="h-4 w-4" aria-hidden="true" />
    <span><slot>{{ label }}</slot></span>
  </NuxtLink>
  <span
    v-else
    :class="classes"
    data-testid="status-badge"
    :data-variant="variant"
  >
    <AlertCircle v-if="variant === 'needs-you'" class="h-4 w-4" aria-hidden="true" />
    <span v-if="variant === 'waiting'" class="h-2 w-2 rounded-full" :class="dotClass" aria-hidden="true" />
    <Check v-if="variant === 'done'" class="h-4 w-4" aria-hidden="true" />
    <span><slot>{{ label }}</slot></span>
  </span>
</template>
