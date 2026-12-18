<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { JOB_STAGES } from '~/shared/job-status'
import { jobRelativeTime } from '~/shared/job-time'
import { formatMinutes } from '~/shared/job-progress'
import { useJobClock } from '~/composables/useJobClock'
import StageStrip from '~/components/job/StageStrip.vue'
import OwnerPill from '~/components/job/OwnerPill.vue'
import TicketDetail from '~/components/job/TicketDetail.vue'
import StatusBadge from '~/components/StatusBadge.vue'
import AttentionDot from '~/components/AttentionDot.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import { attentionLabel as attentionText, showsAttention } from '~/shared/attention'
import type { AttentionProjection, JobTicketProjection } from '~/shared/types'
import type { ViewerRole } from '~/shared/vocabulary'

const props = withDefaults(defineProps<{
  ticket?: JobTicketProjection | null
  title: string
  code: string
  spec?: string
  href?: string
  counterpart?: string
  amount?: string
  dueLabel?: string
  viewerRole: ViewerRole
  compact?: boolean
  example?: boolean
  completed?: boolean
  status?: string
  attention?: AttentionProjection | null
  highlight?: boolean
  /** Make the whole card navigate to href; interactive controls keep their own action. */
  wholeCardLink?: boolean
  fallbackOwnerLabel?: string
  fallbackActionLabel?: string
  fallbackStageKey?: string
  titleTestId?: string
  titleClass?: string
  exampleStartedLabel?: string
  exampleRemainingLabel?: string
  examplePercent?: number
  unread?: boolean | null
}>(), {
  ticket: null,
  unread: false,
  spec: '',
  href: '',
  counterpart: '',
  amount: '',
  dueLabel: '',
  compact: false,
  example: false,
  completed: false,
  status: '',
  attention: null,
  highlight: false,
  wholeCardLink: false,
  fallbackOwnerLabel: '',
  fallbackActionLabel: '',
  fallbackStageKey: '',
  titleTestId: 'ticket-title',
  titleClass: 'font-bold',
  exampleStartedLabel: 'Started 2 hours ago',
  exampleRemainingLabel: 'Remaining 30 min',
  examplePercent: 80,
})

const emit = defineEmits<{ (event: 'read'): void }>()

const expanded = ref(false)
const touched = ref(false)
const clock = useJobClock()
const showUnread = computed(() => Boolean(props.unread) && !touched.value && !expanded.value)

watch(() => props.unread, (value, previous) => {
  if (value && !previous) touched.value = false
})

function markTouched() {
  if (touched.value) return
  touched.value = true
  emit('read')
}

function toggleExpanded() {
  markTouched()
  expanded.value = !expanded.value
}

function onCardClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null
  if (target?.closest('a, button, summary, input, select, textarea, label, [data-testid="ticket-detail"]')) return
  if (props.wholeCardLink && props.href) {
    markTouched()
    void navigateTo(props.href)
    return
  }
  toggleExpanded()
}

const FALLBACK_STAGES = JOB_STAGES.map((stage, index) => ({
  key: stage.key,
  label: stage.label,
  state: props.fallbackStageKey
    ? stage.key === props.fallbackStageKey ? 'current' : index < JOB_STAGES.findIndex(item => item.key === props.fallbackStageKey) ? 'done' : 'upcoming'
    : index === 0 ? 'current' : 'upcoming',
  entered_at: null,
  exited_at: null,
  duration_seconds: null,
}))

const attentionView = computed<AttentionProjection | null>(() => props.attention ?? props.ticket?.attention ?? null)

const view = computed<JobTicketProjection>(() => props.ticket ?? {
  stage_count: 7,
  current_stage_key: props.fallbackStageKey || 'quote',
  stage_index: Math.max(1, JOB_STAGES.findIndex(stage => stage.key === (props.fallbackStageKey || 'quote')) + 1),
  stages: FALLBACK_STAGES,
  started_at: null,
  due_at: null,
  server_now: null,
  progress: { mode: 'stage', percent: 0, elapsed_seconds: null, remaining_seconds: null, overdue_seconds: 0, paused: false },
  owner: { role: 'manager', label: props.fallbackOwnerLabel || 'Manager', is_mine: Boolean(attentionView.value?.needs_you) },
  next_action: { label: props.fallbackActionLabel || props.fallbackOwnerLabel || 'No action needed', target: null },
  waiting_since: null,
  overdue_level: props.completed ? 'done' : 'on_track',
})

const isDone = computed(() => props.completed || view.value.overdue_level === 'done')
const isMine = computed(() => !isDone.value && Boolean(view.value.owner.is_mine))
const showAttention = computed(() => showsAttention(attentionView.value, {
  completed: props.completed,
  status: props.status,
  overdueLevel: view.value.overdue_level,
  example: props.example,
}))
const primaryAttentionLabel = computed(() => showAttention.value ? attentionText(attentionView.value) : '')
const percent = computed(() => {
  if (props.example) return Math.max(0, Math.min(100, Math.round(props.examplePercent)))
  const ticket = view.value
  if (isDone.value) return 100
  if (ticket.progress.mode === 'time' && ticket.started_at && ticket.due_at) {
    const started = Date.parse(ticket.started_at)
    const due = Date.parse(ticket.due_at)
    if (Number.isFinite(started) && Number.isFinite(due) && due > started) {
      return Math.max(0, Math.min(100, Math.round(((clock.value - started) / (due - started)) * 100)))
    }
  }
  const server = Number(ticket.progress.percent)
  return Number.isFinite(server) ? Math.max(0, Math.min(100, Math.round(server))) : 0
})

const startedLabel = computed(() => {
  if (props.example) return props.exampleStartedLabel
  const started = view.value.started_at
  if (!started) return ''
  return `Started ${jobRelativeTime(started, clock.value)}`
})

const remainingLabel = computed(() => {
  if (props.example) return props.exampleRemainingLabel
  if (isDone.value) return 'Completed'
  const due = view.value.due_at
  if (!due) return ''
  const dueMs = Date.parse(due)
  if (!Number.isFinite(dueMs)) return ''
  const minutes = Math.round((dueMs - clock.value) / 60000)
  if (view.value.overdue_level === 'overdue' || minutes < 0) {
    return `Late by ${formatMinutes(Math.abs(minutes)) || '0 min'}`
  }
  return `Remaining ${formatMinutes(minutes) || '0 min'}`
})

const ownerLabel = computed(() => {
  if (isDone.value) return 'Completed'
  if (isMine.value) return 'Waiting for you'
  const role = String(view.value.owner.role || 'manager')
  const label = String(view.value.owner.label || '').trim()
  if (props.viewerRole === 'buyer') {
    if (role === 'manager' || role === 'printer') return 'Waiting on your manager'
    if (role === 'buyer') return 'Waiting on the buyer'
    return 'Waiting on Printy'
  }
  if (props.viewerRole === 'manager') {
    if (role === 'buyer') return 'Waiting on the client'
    if (role === 'printer') return 'Waiting on the printer'
    return label || 'Waiting'
  }
  if (props.viewerRole === 'printer') {
    if (role === 'manager') return 'Waiting on the manager'
    if (role === 'buyer') return 'Waiting on the client'
    return label || 'Waiting'
  }
  return label || 'Waiting'
})

const ownerName = computed(() => {
  const role = String(view.value.owner.role || 'manager')
  if (role === 'buyer') return 'Buyer'
  if (role === 'printer') return 'Printer'
  if (role === 'none') return 'Printy'
  return 'Manager'
})

const badgeVariant = computed<'needs-you' | 'waiting' | 'done'>(() => isDone.value ? 'done' : isMine.value ? 'needs-you' : 'waiting')
const badgeLabel = computed(() => {
  if (isDone.value) return 'Completed'
  if (isMine.value) return `Needs you · ${view.value.next_action.label || 'Open'}`.replace(' · No action needed', '')
  return ownerLabel.value
})
const badgeTarget = computed(() => {
  const target = view.value.next_action.target
  return isMine.value && typeof target === 'string' && target.startsWith('/') && !target.includes('//') ? target : undefined
})

const detailId = computed(() => `ticket-detail-${props.code || props.title}`.replace(/[^a-zA-Z0-9_-]/g, '-'))
</script>

<template>
  <article
    class="relative cursor-pointer rounded-[28px] border border-line bg-card shadow-card transition-colors hover:border-line-strong"
    :class="[compact ? 'p-4' : 'p-5 sm:p-6', highlight && 'live-desk-highlight']"
    data-testid="job-ticket"
    :data-unread="showUnread ? 'true' : undefined"
    :data-live-highlighted="highlight ? 'true' : undefined"
    :data-whole-card-link="wholeCardLink && href ? 'true' : undefined"
    @click="onCardClick"
  >
    <span class="pointer-events-none absolute left-4 top-4 text-ink-3" aria-hidden="true"><span class="reg-mark" /></span>
    <span class="pointer-events-none absolute bottom-4 right-20 text-ink-3 opacity-40" aria-hidden="true"><span class="reg-mark" /></span>

    <div class="flex items-start justify-between gap-3 pt-5">
      <div class="min-w-0 flex-1">
        <DesignSectionLabel>Job ticket</DesignSectionLabel>
        <p v-if="code" class="mt-1 font-mono text-xs font-bold tabular-nums tracking-wide text-ink-2" data-testid="ticket-code">{{ code }}</p>
        <NuxtLink
          v-if="href"
          :to="href"
          class="mt-1 block break-words text-2xl tracking-tight underline-offset-2 hover:underline"
          :class="[titleClass, completed && 'opacity-60 grayscale']"
          :aria-label="`${title}, ${code}${showAttention ? ', needs your action' : ''}${completed ? ', completed' : ''}${showUnread ? ', unread' : ''}`"
          :data-completed="completed ? 'true' : undefined"
          :data-needs-action="showAttention ? 'true' : undefined"
          :data-testid="titleTestId"
          @click="markTouched"
        >{{ title }}</NuxtLink>
        <p v-else class="mt-1 break-words text-2xl tracking-tight" :class="titleClass" :data-testid="titleTestId">{{ title }}</p>
        <p v-if="primaryAttentionLabel" class="mt-1 text-sm font-bold text-red" data-testid="ticket-attention-label">{{ primaryAttentionLabel }}</p>
        <p v-if="spec" class="mt-1 text-xs text-ink-2" data-testid="ticket-spec">{{ spec }}</p>
      </div>
      <div class="flex shrink-0 flex-col items-end gap-2">
        <AttentionDot v-if="showAttention" :label="primaryAttentionLabel" />
        <span
          v-if="showUnread"
          class="inline-flex items-center gap-1 rounded-full bg-red px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-white"
          data-testid="ticket-unread"
        >
          <span class="h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" />
          New
        </span>
        <span v-if="example" class="stamp self-start text-ink-2" data-testid="ticket-example">Example job</span>
      </div>
    </div>

    <div class="mt-4">
      <StageStrip
        :stages="view.stages"
        :current-key="view.current_stage_key"
        :is-mine="isMine"
        :stage-index="view.stage_index"
        :now-ms="clock"
        :compact="compact"
      />
    </div>

    <div
      class="mt-4 h-2 overflow-hidden rounded-full bg-paper-3"
      role="progressbar"
      aria-label="Job progress"
      :aria-valuenow="percent"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuetext="`${percent}% complete`"
      data-testid="ticket-progress"
    >
      <div
        class="h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none"
        :class="isMine ? 'bg-red' : 'bg-delivered'"
        :style="{ width: `${percent}%` }"
      />
    </div>

    <div class="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-ink-2 sm:text-[13px]">
      <span data-testid="ticket-started">{{ startedLabel }}</span>
      <span class="tabular-nums" :class="view.overdue_level === 'overdue' ? 'font-bold text-red' : ''" data-testid="ticket-remaining">{{ remainingLabel }}</span>
    </div>

    <div class="mt-3 flex flex-wrap items-center gap-2">
      <StatusBadge
        v-if="isMine"
        :variant="badgeVariant"
        :label="badgeLabel"
        :to="badgeTarget"
        :overdue="view.overdue_level === 'overdue'"
      />
      <OwnerPill :label="ownerLabel" :name="ownerName" :tone="isDone ? 'done' : isMine ? 'mine' : 'waiting'" />
    </div>

    <button
      type="button"
      class="absolute bottom-4 right-4 grid size-11 place-items-center rounded-full border border-line bg-card text-ink shadow-card transition hover:bg-paper-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-role motion-reduce:transition-none"
      :aria-expanded="expanded"
      :aria-controls="detailId"
      :aria-label="expanded ? 'Hide job details' : 'Show job details'"
      data-testid="ticket-expand"
      @click.stop="toggleExpanded"
    >
      <span class="text-xl font-bold leading-none" aria-hidden="true">{{ expanded ? '−' : '+' }}</span>
    </button>

    <div v-show="expanded" :id="detailId">
      <TicketDetail
        :ticket="view"
        :viewer-role="viewerRole"
        :title="title"
        :code="code"
        :counterpart="counterpart"
        :amount="amount"
        :due-label="dueLabel"
        :detail-href="href"
      >
        <template #detail><slot name="detail" /></template>
      </TicketDetail>
    </div>
  </article>
</template>
