<script setup lang="ts">
import { computed } from 'vue'

/**
 * A thin, determinate job progress strip: seven stage chips with the recorded
 * or estimated time above each one, one filled bar, then "Started …" /
 * "Remaining …" and the owner pill.
 *
 * The bar is driven by a real percentage (never an indeterminate spinner).
 * Callers pass the percentage they already trust; this component only clamps
 * it to 0–100 and exposes it to assistive tech through role="progressbar".
 */
export interface ProgressStage {
  key: string
  label: string
  /** Recorded time for a finished/current stage, or the budget for an upcoming one. */
  time?: string | null
  state?: 'done' | 'current' | 'upcoming'
}

const props = withDefaults(defineProps<{
  stages: ProgressStage[]
  /** 0–100. Required: the bar is always determinate. */
  progress: number
  startedLabel?: string
  remainingLabel?: string
  ariaLabel?: string
}>(), {
  startedLabel: '',
  remainingLabel: '',
  ariaLabel: 'Job progress',
})

const value = computed(() => {
  const number = Number(props.progress)
  if (!Number.isFinite(number)) return 0
  return Math.max(0, Math.min(100, Math.round(number)))
})

function stateOf(stage: ProgressStage, index: number): 'done' | 'current' | 'upcoming' {
  if (stage.state) return stage.state
  // Without explicit states, everything before the last stage is done.
  return index === props.stages.length - 1 ? 'current' : 'done'
}

function chipClass(stage: ProgressStage, index: number): string {
  const state = stateOf(stage, index)
  if (state === 'current') return 'border-role bg-role text-white'
  if (state === 'done') return 'border-delivered/30 bg-delivered-soft text-delivered'
  return 'border-line bg-paper-2 text-ink-2'
}
</script>

<template>
  <div data-testid="job-progress">
    <ol class="grid grid-cols-4 gap-x-1.5 gap-y-2 sm:grid-cols-7 sm:gap-x-1" aria-label="Job stages">
      <li
        v-for="(stage, index) in stages"
        :key="stage.key"
        class="flex min-w-0 flex-col items-center gap-1"
      >
        <span v-if="stage.time" class="flex min-h-[1.5rem] items-end justify-center whitespace-nowrap text-center text-[9px] font-semibold leading-none tabular-nums text-ink-3 sm:text-[10px]" data-testid="stage-time">{{ stage.time }}</span>
        <span class="flex min-h-[1.75rem] w-full items-center justify-center rounded-full border px-1 text-center text-[10px] font-bold leading-tight" :class="chipClass(stage, index)">
          {{ stage.label }}
        </span>
      </li>
    </ol>

    <div
      class="mt-3 h-1.5 overflow-hidden rounded-full bg-paper-3"
      role="progressbar"
      :aria-label="ariaLabel"
      :aria-valuenow="value"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuetext="`${value}% complete`"
      data-testid="job-progress-bar"
    >
      <div class="h-full rounded-full bg-accent transition-[width] duration-500 ease-out motion-reduce:transition-none" :style="{ width: `${value}%` }" />
    </div>

    <div v-if="startedLabel || remainingLabel" class="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-ink-2">
      <span data-testid="job-progress-started">{{ startedLabel }}</span>
      <span class="tabular-nums" data-testid="job-progress-remaining">{{ remainingLabel }}</span>
    </div>

    <div v-if="$slots.owner" class="mt-3">
      <slot name="owner" />
    </div>
  </div>
</template>
