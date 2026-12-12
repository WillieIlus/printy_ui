<script setup lang="ts">
import { computed } from 'vue'
import StatusBadge from '~/components/StatusBadge.vue'
import { nextStepLine, type NextStepLineView } from '~/shared/next-step'
import type { NextStep } from '~/shared/types'

const props = withDefaults(defineProps<{
  nextStep?: NextStep | null
  completed?: boolean
}>(), {
  nextStep: null,
  completed: false,
})

const line = computed<NextStepLineView | null>(() =>
  nextStepLine(props.nextStep, props.completed),
)
</script>

<template>
  <div
    v-if="line"
    class="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs"
    data-testid="next-step-line"
    :data-variant="line.variant"
  >
    <StatusBadge
      :variant="line.variant"
      :to="line.to"
      :overdue="line.overdue"
      :label="line.badge"
    >
      {{ line.badge }}
    </StatusBadge>
    <span
      class="min-w-0 break-words font-semibold"
      :class="line.variant === 'needs-you' ? 'text-ink' : 'text-ink-2'"
    >{{ line.text }}</span>
  </div>
</template>
