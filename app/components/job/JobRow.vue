<script setup lang="ts">
import { computed } from 'vue'
import { showsAttention } from '~/shared/attention'
import type { AttentionProjection, JobTicketProjection, NextStep } from '~/shared/types'
import type { ViewerRole } from '~/shared/vocabulary'
import JobTicket from '~/components/job/JobTicket.vue'

const props = withDefaults(defineProps<{
  href: string
  title: string
  code: string
  counterpart: string
  subState: string
  spec?: string
  pillKind?: string
  pillIcon?: string
  pillLabel: string
  dueLabel: string
  amount: string
  completed?: boolean
  status?: string
  late?: boolean
  nextStep?: NextStep | null
  ticket?: JobTicketProjection | null
  attention?: AttentionProjection | null
  highlight?: boolean
  role?: ViewerRole
  unread?: boolean | null
}>(), {
  spec: '',
  completed: false,
  status: '',
  late: false,
  ticket: null,
  attention: null,
  highlight: false,
  role: 'buyer',
  unread: false,
})

const emit = defineEmits<{ (event: 'read'): void }>()

const rowAttention = computed<AttentionProjection | null>(() => props.attention ?? props.ticket?.attention ?? null)
const showAttention = computed(() => showsAttention(rowAttention.value, {
  completed: props.completed,
  status: props.status,
  overdueLevel: props.ticket?.overdue_level,
}))
const titleClass = computed(() => showAttention.value ? 'font-extrabold' : props.completed ? 'font-normal' : 'font-medium')
</script>

<template>
  <JobTicket
    :ticket="ticket"
    :title="title"
    :code="code"
    :spec="spec"
    :href="href"
    :counterpart="counterpart"
    :amount="amount"
    :due-label="dueLabel"
    :viewer-role="role"
    :completed="completed"
    :status="status"
    :attention="attention"
    :highlight="highlight"
    :fallback-owner-label="pillLabel"
    :fallback-action-label="showAttention ? pillLabel : subState"
    :unread="unread"
    title-test-id="job-row-title"
    :title-class="titleClass"
    @read="emit('read')"
  >
    <template #detail>
      <p v-if="nextStep?.explanation" class="mt-3 text-xs text-ink-2">{{ nextStep.explanation }}</p>
    </template>
  </JobTicket>
</template>
