<script setup lang="ts">
import { computed } from 'vue'
import type { JobTicketStage } from '~/shared/types'

const props = withDefaults(defineProps<{
  stages: JobTicketStage[]
  currentKey?: string
  isMine?: boolean
  stageIndex?: number
  nowMs?: number
  compact?: boolean
}>(), {
  currentKey: '',
  isMine: false,
  stageIndex: 1,
  nowMs: Date.now(),
  compact: false,
})

const current = computed(() => props.stages.find(stage => stage.state === 'current') || props.stages.find(stage => stage.key === props.currentKey))
const currentLabel = computed(() => current.value?.label || 'Quote')
const count = computed(() => props.stages.length || 7)

function tone(stage: JobTicketStage): 'done' | 'current' | 'upcoming' {
  if (stage.state === 'done') return 'done'
  if (stage.state === 'current') return 'current'
  return 'upcoming'
}

function chipClass(stage: JobTicketStage): string {
  if (tone(stage) === 'done') return 'border-delivered/30 bg-delivered-soft text-delivered'
  if (tone(stage) === 'current') return props.isMine ? 'border-red bg-red text-white' : 'border-delivered bg-delivered text-white'
  return 'border-line bg-paper-2 text-ink-3'
}

function segmentClass(stage: JobTicketStage): string {
  if (tone(stage) === 'done') return 'bg-delivered'
  if (tone(stage) === 'current') return props.isMine ? 'bg-red' : 'bg-delivered'
  return 'bg-paper-3'
}

function secondsFor(stage: JobTicketStage): number | null {
  if (stage.state === 'upcoming') return null
  if (stage.state === 'current' && stage.entered_at) {
    const entered = Date.parse(stage.entered_at)
    if (Number.isFinite(entered)) return Math.max(0, Math.floor((props.nowMs - entered) / 1000))
  }
  return typeof stage.duration_seconds === 'number' && Number.isFinite(stage.duration_seconds)
    ? Math.max(0, stage.duration_seconds)
    : null
}

function duration(stage: JobTicketStage): string {
  const seconds = secondsFor(stage)
  if (seconds === null) return ''
  if (seconds < 1) return 'just now'
  if (seconds < 60) return `${seconds} secs`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest ? `${hours} hr, ${rest} min` : `${hours} hr`
}
</script>

<template>
  <div data-testid="stage-strip">
    <!-- Desktop / wide column: all seven pills with real durations above them. -->
    <ol v-if="!compact" class="hidden grid-cols-7 gap-x-1 sm:grid" aria-label="Job stages">
      <li v-for="stage in stages" :key="stage.key" class="flex min-w-0 flex-col items-center gap-1">
        <span class="flex min-h-[1.5rem] items-end justify-center whitespace-nowrap text-center text-[10px] font-semibold leading-none tabular-nums text-ink-2 sm:text-xs" data-testid="stage-duration">
          {{ duration(stage) }}
        </span>
        <span class="relative flex min-h-[2rem] w-full items-center justify-center gap-1 rounded-full border px-2 text-center text-[11px] font-bold leading-tight sm:text-xs" :class="chipClass(stage)" :data-state="stage.state">
          <span v-if="stage.state === 'current'" class="h-1.5 w-1.5 shrink-0 rounded-full bg-white" aria-hidden="true" />
          {{ stage.label }}
          <span
            v-if="stage.state === 'current'"
            class="absolute -bottom-1 left-1/2 h-0 w-0 -translate-x-1/2 border-x-4 border-t-4 border-x-transparent"
            :class="isMine ? 'border-t-red' : 'border-t-delivered'"
            aria-hidden="true"
          />
        </span>
      </li>
    </ol>

    <!-- Narrow column / 390px: current stage, seven segments and the position. -->
    <div :class="compact ? '' : 'sm:hidden'" data-testid="stage-strip-mobile">
      <div class="flex items-center justify-between gap-2">
        <span class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold text-white" :class="isMine ? 'bg-red' : 'bg-delivered'" data-testid="current-stage-pill">
          <span class="h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" />
          {{ currentLabel }}
        </span>
        <span class="text-[11px] font-semibold tabular-nums text-ink-2" data-testid="stage-position">Stage {{ stageIndex }} of {{ count }}</span>
      </div>
      <div class="mt-2 flex gap-1" aria-hidden="true">
        <span
          v-for="stage in stages"
          :key="`seg-${stage.key}`"
          class="h-1.5 flex-1 rounded-full"
          :class="segmentClass(stage)"
        />
      </div>
    </div>
  </div>
</template>
