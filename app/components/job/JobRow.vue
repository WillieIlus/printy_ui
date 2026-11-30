<script setup lang="ts">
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
    class="block rounded-2xl border border-line bg-card p-4 shadow-card transition hover:-translate-y-0.5"
    :class="[completed && 'opacity-60', needsAction && 'border-l-4 border-l-role bg-role-soft']"
  >
    <div class="flex flex-wrap justify-between gap-2">
      <div class="min-w-0">
        <h2 class="font-bold">{{ title }}</h2>
        <p class="mt-1 text-sm text-ink-2">{{ counterpart }} · {{ subState }}</p>
        <p class="mt-1 text-xs text-ink-2">{{ pillLabel }}</p>
      </div>
      <div class="text-right text-sm">
        <p :class="late ? 'font-bold text-red' : ''">{{ dueLabel }}</p>
        <p class="mt-1 font-bold tabular-nums">{{ amount }}</p>
      </div>
    </div>
    <div class="ticket-divider my-3" />
    <p class="text-xs font-semibold tabular-nums">{{ code }}</p>
  </NuxtLink>
</template>
