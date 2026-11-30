<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

type Tone = 'primary' | 'charcoal' | 'outline' | 'ghost' | 'paper' | 'danger'
type Size = 'sm' | 'md' | 'lg'

const props = withDefaults(defineProps<{
  href?: RouteLocationRaw
  tone?: Tone
  size?: Size
  disabled?: boolean
  reason?: string
}>(), {
  tone: 'primary',
  size: 'md',
  disabled: false,
  reason: '',
})

defineOptions({ inheritAttrs: false })

const tones: Record<Tone, string> = {
  primary: 'bg-role text-white hover:bg-role-deep',
  charcoal: 'bg-ink text-paper hover:bg-ink-2',
  outline: 'border border-line-strong bg-card text-ink hover:bg-paper-2',
  ghost: 'text-ink hover:bg-paper-2',
  paper: 'bg-paper-2 text-ink',
  danger: 'bg-red-soft text-red border border-red/30',
}
const sizes: Record<Size, string> = {
  sm: 'h-9 px-4 text-[13px]',
  md: 'h-11 px-5 text-sm',
  lg: 'h-12 px-6 text-base',
}
const classes = computed(() => [
  'inline-flex items-center justify-center gap-2 rounded-[var(--radius-btn)] font-semibold tracking-tight transition-all duration-300 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:opacity-60',
  sizes[props.size],
  tones[props.tone],
])
</script>

<template>
  <span class="inline-flex flex-col gap-1">
    <NuxtLink v-if="href && !disabled" :to="href" :class="classes" v-bind="$attrs">
      <slot />
    </NuxtLink>
    <button v-else :class="classes" :disabled="disabled" :aria-disabled="disabled" v-bind="$attrs">
      <slot />
    </button>
    <span v-if="disabled && reason" class="text-xs text-ink-2">{{ reason }}</span>
  </span>
</template>
