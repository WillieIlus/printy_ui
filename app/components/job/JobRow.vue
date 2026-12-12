<script setup lang="ts">
import type { NextStep } from '~/shared/types'
import NextStepLine from '~/components/job/NextStepLine.vue'

withDefaults(defineProps<{
  href: string
  title: string
  code: string
  counterpart: string
  subState: string
  pillKind?: string
  pillIcon?: string
  pillLabel: string
  dueLabel: string
  amount: string
  needsAction?: boolean
  completed?: boolean
  late?: boolean
  nextStep?: NextStep | null
}>(), {
  needsAction: false,
  completed: false,
  late: false,
})
</script>

<template>
  <NuxtLink
    :to="href"
    :aria-label="`${title}, ${code}${needsAction ? ', needs your action' : ''}${completed ? ', completed' : ''}`"
    class="block rounded-2xl border border-line bg-card p-4 shadow-card transition hover:-translate-y-0.5"
    :class="[completed && 'opacity-60 grayscale', needsAction && 'border-l-4 border-l-role bg-role-soft']"
    :data-needs-action="needsAction ? 'true' : undefined"
    :data-completed="completed ? 'true' : undefined"
  >
    <div class="flex flex-wrap justify-between gap-2">
      <div class="min-w-0 flex-1">
        <!-- Batch 3 item 4: only rows that need the viewer are bold. -->
        <h2 class="break-words" :class="needsAction ? 'font-extrabold' : completed ? 'font-normal' : 'font-medium'" data-testid="job-row-title">{{ title }}</h2>
        <!-- Batch 4 item 1: status comes from the server projection; the owner/next step line reads next_step. -->
        <p class="mt-1 text-sm text-ink-2"><span>{{ counterpart }}</span> · <span data-testid="job-status">{{ subState }}</span></p>
        <NextStepLine v-if="nextStep !== undefined" :next-step="nextStep" :completed="completed" />
        <p v-else class="mt-1 text-xs" :class="needsAction ? 'font-bold text-ink' : 'text-ink-2'" data-testid="job-owner">{{ pillLabel }}</p>
      </div>
      <div class="text-right text-sm">
        <p :class="late ? 'font-bold text-red' : ''">{{ dueLabel }}</p>
        <p class="mt-1 font-bold tabular-nums">{{ amount }}</p>
      </div>
    </div>
    <div class="ticket-divider my-3" />
    <!-- Batch 4 item 4: every card ends with the one job code (law 10.1). -->
    <p class="flex flex-wrap items-center justify-between gap-2 text-xs">
      <span class="font-semibold tabular-nums tracking-wide" data-testid="job-code">{{ code }}</span>
      <span class="text-ink-2">Open job →</span>
    </p>
  </NuxtLink>
</template>
