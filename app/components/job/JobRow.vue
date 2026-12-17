<script setup lang="ts">
import { computed } from 'vue'
import type { JobTicketProjection, NextStep } from '~/shared/types'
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
  needsAction?: boolean
  completed?: boolean
  late?: boolean
  nextStep?: NextStep | null
  ticket?: JobTicketProjection | null
  role?: ViewerRole
  unread?: boolean | null
}>(), {
  spec: '',
  needsAction: false,
  completed: false,
  late: false,
  ticket: null,
  role: 'buyer',
  unread: false,
})

const emit = defineEmits<{ (event: 'read'): void }>()

const titleClass = computed(() => props.needsAction ? 'font-extrabold' : props.completed ? 'font-normal' : 'font-medium')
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
    :fallback-owner-label="pillLabel"
    :fallback-action-label="needsAction ? pillLabel : subState"
    :fallback-needs-action="needsAction"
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
