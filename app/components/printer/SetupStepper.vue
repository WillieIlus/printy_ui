<script setup lang="ts">
import { computed } from 'vue'
import {
  activePhaseKey,
  deriveOnboardingPhases,
  type PrinterSetupStatus,
} from '~/shared/printer-onboarding'

const props = defineProps<{
  status?: PrinterSetupStatus | null
  hasShop: boolean
}>()

const phases = computed(() => deriveOnboardingPhases(props.status, props.hasShop))
const current = computed(() => activePhaseKey(phases.value))
</script>

<template>
  <ol class="mt-5 flex flex-wrap items-center gap-x-2 gap-y-2" aria-label="Setup progress">
    <li v-for="(phase, index) in phases" :key="phase.key" class="flex items-center gap-2">
      <span v-if="index > 0" aria-hidden="true" class="text-ink-3">→</span>
      <NuxtLink
        :to="phase.href"
        class="flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition"
        :class="phase.done
          ? 'border-delivered/40 bg-delivered-soft text-ink'
          : phase.key === current
            ? 'border-brand bg-brand/10 text-ink'
            : 'border-line bg-paper text-ink-2'"
        :aria-current="phase.key === current ? 'step' : undefined"
      >
        <span
          class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
          :class="phase.done
            ? 'bg-delivered text-white'
            : phase.key === current
              ? 'bg-brand text-white'
              : 'border border-line bg-card text-ink-3'"
          aria-hidden="true"
        >{{ phase.done ? '✓' : index + 1 }}</span>
        <span class="font-bold">{{ phase.label }}</span>
        <span v-if="phase.key === current && !phase.done" class="hidden text-xs text-ink-2 sm:inline">{{ phase.hint }}</span>
      </NuxtLink>
    </li>
  </ol>
</template>
