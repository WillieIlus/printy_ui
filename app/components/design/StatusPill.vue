<script setup lang="ts">
import { Check, Clock, Gauge, TriangleAlert } from 'lucide-vue-next'

type PillKind = 'ontrack' | 'amber' | 'red' | 'delivered' | 'gray' | 'role'
type PillIcon = 'gauge' | 'clock' | 'warn' | 'check'

withDefaults(defineProps<{
  kind: PillKind
  icon?: PillIcon
}>(), {
  icon: undefined,
})

const styles: Record<PillKind, string> = {
  ontrack: 'bg-ontrack-soft text-ontrack',
  amber: 'bg-amber-soft text-amber',
  red: 'bg-red-soft text-red',
  delivered: 'bg-delivered-soft text-delivered',
  gray: 'bg-paper-3 text-ink-2',
  role: 'bg-role-soft text-role-deep',
}
const icons = { gauge: Gauge, clock: Clock, warn: TriangleAlert, check: Check }
</script>

<template>
  <span class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold" :class="styles[kind]">
    <component :is="icons[icon]" v-if="icon" class="h-3.5 w-3.5" aria-hidden="true" />
    <slot />
  </span>
</template>
