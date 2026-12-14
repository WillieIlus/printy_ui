<script setup lang="ts">
import { computed } from 'vue'
import JobDetailTimeline from '~/components/design/job/JobDetailTimeline.vue'
import type { JobTicketProjection } from '~/shared/types'
import type { ViewerRole } from '~/shared/vocabulary'

const props = withDefaults(defineProps<{
  ticket: JobTicketProjection
  viewerRole: ViewerRole
  title?: string
  code?: string
  counterpart?: string
  amount?: string
  dueLabel?: string
  detailHref?: string
  openLabel?: string
}>(), {
  title: '',
  code: '',
  counterpart: '',
  amount: '',
  dueLabel: '',
  detailHref: '',
  openLabel: 'Open full job',
})

const stages = computed(() => props.ticket.stages.map((stage) => {
  let taken: number | null = typeof stage.duration_seconds === 'number' ? Math.floor(stage.duration_seconds / 60) : null
  if (stage.state === 'current' && stage.entered_at) {
    const entered = Date.parse(stage.entered_at)
    if (Number.isFinite(entered)) taken = Math.max(0, Math.floor((Date.now() - entered) / 60000))
  }
  return {
    key: stage.key,
    label: stage.label,
    state: stage.state,
    status: stage.state,
    is_current: stage.state === 'current',
    is_done: stage.state === 'done',
    started_at: stage.entered_at,
    completed_at: stage.exited_at,
    time_taken_minutes: taken,
  }
}))
</script>

<template>
  <div class="mt-4 border-t border-dashed border-line-strong pt-4" data-testid="ticket-detail">
    <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-2">
      <p v-if="counterpart"><span class="font-semibold text-ink">{{ counterpart }}</span><span v-if="dueLabel"> · {{ dueLabel }}</span></p>
      <p v-if="amount" class="font-bold tabular-nums text-ink">{{ amount }}</p>
    </div>
    <JobDetailTimeline
      class="mt-4"
      :stages="stages"
      :current-key="ticket.current_stage_key"
      :completed="ticket.overdue_level === 'done'"
      :viewer-role="viewerRole"
    />
    <slot name="detail" />
    <NuxtLink
      v-if="detailHref"
      :to="detailHref"
      class="mt-4 inline-flex min-h-[44px] items-center rounded-full border border-line px-4 text-xs font-bold hover:bg-paper-2"
    >
      {{ openLabel }} <span aria-hidden="true" class="ml-1">→</span>
    </NuxtLink>
    <p v-else-if="code" class="mt-3 text-xs font-semibold tabular-nums tracking-wide text-ink-2">{{ code }}</p>
  </div>
</template>
