<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { jobRelativeTime } from '~/shared/job-time'
import { formatMinutes, stampLabel } from '~/shared/job-progress'
import type { ViewerRole } from '~/shared/vocabulary'

export interface DetailStage {
  key: string
  label: string
  state?: string | null
  status?: string | null
  is_current?: boolean
  is_done?: boolean
  started_at?: string | null
  completed_at?: string | null
  /** Recorded time the stage took (server value, or derived from its own timestamps). */
  time_taken_minutes?: number | null
  /** The printer's time budget for this stage (printer_workflow). */
  budget_minutes?: number | null
}

const props = withDefaults(defineProps<{
  stages: DetailStage[]
  currentKey?: string
  completed?: boolean
  viewerRole: ViewerRole
  note?: string
  owner?: string
  activeTitle?: string
}>(), {
  currentKey: '',
  completed: false,
  note: '',
  owner: '',
  activeTitle: '',
})

const rail = ref<HTMLOListElement | null>(null)

const accent = computed(() => props.viewerRole === 'printer' ? 'blue' : props.viewerRole === 'manager' || props.viewerRole === 'admin' ? 'green' : 'orange')
const accentHex = computed(() => accent.value === 'blue' ? '#2563EB' : accent.value === 'green' ? '#0B7A52' : '#E44725')

const activeKey = computed(() => {
  if (props.completed) return ''
  const current = props.stages.find(stage => stage.key === props.currentKey)
  return current?.key
    || props.stages.find(stage => stage.is_current || ['current', 'active', 'in_progress', 'overdue'].includes(stage.state || stage.status || ''))?.key
    || ''
})

function stateOf(stage: DetailStage): 'done' | 'active' | 'upcoming' {
  if (stage.key === activeKey.value) return 'active'
  if (stage.is_done || ['done', 'complete', 'completed'].includes(stage.state || stage.status || '')) return 'done'
  return 'upcoming'
}

function timestamp(stage: DetailStage): string {
  const state = stateOf(stage)
  const value = state === 'done' ? stage.completed_at : state === 'active' ? stage.started_at : null
  const relative = value ? jobRelativeTime(value) : ''
  return relative ? `${state === 'done' ? 'Done' : 'Started'} ${relative}` : ''
}

/**
 * Batch 3 item 5/6: the recorded times for a stage, readable on every
 * screen size: "Started 4 Dec, 10:40 · Done 4 Dec, 10:55 · Took 15 min".
 */
function recorded(stage: DetailStage): string {
  const state = stateOf(stage)
  if (state === 'upcoming') return stage.budget_minutes ? `Budget ${formatMinutes(stage.budget_minutes)}` : ''
  const parts: string[] = []
  const started = stampLabel(stage.started_at)
  const done = state === 'done' ? stampLabel(stage.completed_at) : ''
  if (started) parts.push(`Started ${started}`)
  if (done) parts.push(`Done ${done}`)
  const taken = formatMinutes(stage.time_taken_minutes)
  if (taken) parts.push(state === 'done' ? `Took ${taken}` : `${taken} so far`)
  if (state === 'active' && stage.budget_minutes) parts.push(`budget ${formatMinutes(stage.budget_minutes)}`)
  return parts.join(' · ')
}

function stageOf(index: number): string {
  return `Stage ${index + 1} of ${props.stages.length}`
}

function nodeClass(state: string): string {
  const base = 'z-10 mt-6 grid size-9 shrink-0 place-items-center rounded-full'
  if (state === 'done') return `${base} border-2 border-ink bg-paper text-ink`
  if (state === 'active') return `${base} bg-ink text-paper ring-4 ${accent.value === 'blue' ? 'ring-production/30' : accent.value === 'green' ? 'ring-primary/30' : 'ring-accent/30'}`
  return `${base} border-2 border-dashed border-ink/25 bg-paper text-ink/30`
}

function cardClass(state: string): string {
  const base = 'rounded-2xl transition-[background-color,color,box-shadow] duration-300 ease-out motion-reduce:transition-none'
  if (state === 'active') return `${base} bg-ink px-6 py-5 text-paper shadow-[0_18px_40px_-18px_rgba(28,24,20,0.55)]`
  if (state === 'done') return `${base} bg-paper-200 px-5 py-4 text-ink/70`
  return `${base} border border-dashed border-ink/10 bg-paper-200/50 px-5 py-4 text-mute`
}

const dotClass = computed(() => accent.value === 'blue' ? 'bg-production-light' : accent.value === 'green' ? 'bg-success' : 'bg-accent')

watch(activeKey, async (key, old) => {
  if (!key || !old || key === old) return
  await nextTick()
  const row = rail.value?.querySelector<HTMLElement>('[aria-current="step"]')
  row?.scrollIntoView?.({ block: 'nearest', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
})
</script>

<template>
  <ol ref="rail" class="flex flex-col gap-4" aria-label="Job workflow" :style="{ '--workflow-accent': accentHex }">
    <li
      v-for="(stage, index) in stages"
      :key="stage.key"
      :aria-current="stateOf(stage) === 'active' ? 'step' : undefined"
      class="grid grid-cols-[2.75rem_minmax(0,1fr)] items-stretch gap-x-4 md:grid-cols-[7rem_2.75rem_minmax(0,1fr)] lg:gap-x-6"
    >
      <div class="hidden pt-8 text-right text-sm md:block" :class="stateOf(stage) === 'active' ? 'font-medium text-ink' : 'text-mute'">
        {{ timestamp(stage) }}
      </div>

      <div
        class="relative flex flex-col items-center self-stretch before:absolute before:inset-y-0 before:left-1/2 before:w-0.5 before:-translate-x-1/2"
        :class="stateOf(stage) === 'upcoming' ? 'before:bg-ink/20' : 'before:bg-ink'"
      >
        <span v-if="index === 0" aria-hidden="true" class="absolute inset-x-0 top-0 h-[42px] bg-paper" />
        <span v-if="index === stages.length - 1" aria-hidden="true" class="absolute inset-x-0 top-[42px] bottom-0 bg-paper" />
        <div :class="nodeClass(stateOf(stage))" aria-hidden="true">
          <svg v-if="stateOf(stage) === 'done'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="size-4">
            <path d="M20 6 9 17l-5-5" />
          </svg>
          <span v-else-if="stateOf(stage) === 'active'" class="size-2.5 animate-pulse rounded-full motion-reduce:animate-none" :class="dotClass" />
          <span v-else class="text-xs font-semibold">{{ index + 1 }}</span>
        </div>
      </div>

      <div :class="cardClass(stateOf(stage))">
        <div v-if="stateOf(stage) !== 'active'" class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <svg v-if="stateOf(stage) === 'done'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="size-5 shrink-0 text-ink" aria-hidden="true">
            <path d="M20 6 9 17l-5-5" />
          </svg>
          <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4 shrink-0" aria-hidden="true">
            <rect x="3" y="11" width="18" height="11" rx="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
          <span class="font-display font-semibold">{{ stage.label }}</span>
          <span class="text-sm" :class="stateOf(stage) === 'done' ? 'text-mute' : ''">{{ stageOf(index) }}</span>
          <span v-if="stateOf(stage) === 'done'" class="ml-auto text-right text-sm text-mute">Completed</span>
          <p v-if="recorded(stage)" class="w-full text-xs tabular-nums text-mute" data-testid="stage-recorded">{{ recorded(stage) }}</p>
        </div>

        <div v-else class="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] md:items-center md:gap-6">
          <div>
            <div class="flex items-center gap-3">
              <span class="grid size-9 shrink-0 place-items-center rounded-full bg-paper/10" :class="accent === 'blue' ? 'text-production-light' : accent === 'green' ? 'text-success' : 'text-accent'" aria-hidden="true">
                <span v-if="note === 'Action needed'" class="font-display text-base font-bold leading-none">!</span>
                <span v-else class="size-2 animate-pulse rounded-full motion-reduce:animate-none" :class="dotClass" />
              </span>
              <span class="rounded-full px-2.5 py-0.5 text-[11px] font-semibold" :class="note === 'Action needed' ? (accent === 'blue' ? 'bg-production text-paper' : accent === 'green' ? 'bg-primary text-paper' : 'bg-accent text-paper') : 'bg-paper/10 text-paper'">
                {{ note || 'In progress' }}
              </span>
            </div>
            <h3 class="mt-3 font-display text-xl font-bold">{{ activeTitle || stage.label }}</h3>
            <p class="mt-1 text-xs text-paper/60">{{ stageOf(index) }} · {{ stage.label }}</p>
            <p v-if="owner" class="mt-2 text-xs text-paper/70">{{ owner }}</p>
            <p v-if="recorded(stage)" class="mt-2 text-xs tabular-nums text-paper/80" data-testid="stage-recorded">{{ recorded(stage) }}</p>
          </div>

          <div class="min-w-0">
            <slot :stage="stage" />
          </div>
        </div>
      </div>
    </li>
  </ol>
</template>
