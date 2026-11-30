<script setup lang="ts">
import DesignStatusPill from '~/components/design/StatusPill.vue'

type PillKind = 'ontrack' | 'amber' | 'red' | 'delivered' | 'gray' | 'role'
type PillIcon = 'gauge' | 'clock' | 'warn' | 'check'

withDefaults(defineProps<{
  href: string
  title: string
  code: string
  counterpart: string
  subState: string
  pillKind: PillKind
  pillIcon: PillIcon
  pillLabel: string
  dueLabel: string
  amount: string
  needsAction?: boolean
  completed?: boolean
  late?: boolean
}>(), {
  needsAction: false,
  completed: false,
  late: false,
})
</script>

<template>
  <NuxtLink
    :to="href"
    :aria-label="`${title}, ${code}`"
    class="group block rounded-2xl border border-line bg-card p-4 shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:shadow-card focus-visible:outline-2"
    :class="[completed && 'opacity-70', needsAction && 'border-l-4 border-l-role bg-role-soft/40']"
  >
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="text-base tracking-tight" :class="[needsAction ? 'font-bold' : 'font-semibold', completed && 'text-ink-2']">{{ title }}</p>
        <p class="mt-0.5 text-sm text-ink-2">{{ counterpart }} · {{ subState }}</p>
      </div>
      <div class="text-right">
        <DesignStatusPill :kind="pillKind" :icon="pillIcon">{{ pillLabel }}</DesignStatusPill>
        <p class="mt-1 text-xs tabular-nums" :class="late ? 'font-bold text-red' : 'text-ink-2'">
          {{ dueLabel }}<template v-if="late"> · LATE</template>
        </p>
        <p class="mt-0.5 text-sm font-bold tabular-nums">{{ amount }}</p>
      </div>
    </div>
    <p class="mt-3 border-t border-line pt-2 text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2 tabular-nums">{{ code }}</p>
  </NuxtLink>
</template>
