<script setup lang="ts">
import DesignOwnerChip from '~/components/design/OwnerChip.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import DesignStatusPill from '~/components/design/StatusPill.vue'
import { trackHref, type JobStatusView } from '~/shared/job-status'

/**
 * Batch 4 items 1 + 4: the top of every job card on every desk. Status, owner
 * and code all come from shared/job-status, so the buyer, manager and printer
 * read the same words for the same job. The code links to the track page.
 */
withDefaults(defineProps<{
  view: JobStatusView
  title: string
  late?: boolean
  subline?: string
  eyebrow?: string
}>(), {
  late: false,
  subline: '',
  eyebrow: 'Job card',
})
</script>

<template>
  <div class="flex flex-wrap items-start justify-between gap-3">
    <div class="min-w-0 flex-1">
      <DesignSectionLabel>{{ eyebrow }}</DesignSectionLabel>
      <h1 class="mt-1 break-words text-2xl font-bold tracking-tight md:text-3xl" data-testid="job-title">{{ title }}</h1>
      <div class="mt-2 flex flex-wrap items-center gap-2">
        <DesignStatusPill
          :kind="late && !view.completed ? 'red' : view.completed ? 'gray' : 'role'"
          :icon="late && !view.completed ? 'warn' : view.completed ? 'check' : 'gauge'"
          data-testid="job-status"
        >
          {{ late && !view.completed ? `Running late · ${view.label}` : view.label }}
        </DesignStatusPill>
        <NuxtLink :to="trackHref(view.code)" class="text-sm font-bold tabular-nums tracking-wide underline-offset-2 hover:underline" data-testid="job-code">{{ view.code || '—' }}</NuxtLink>
        <slot name="code-actions" />
        <span class="text-xs text-ink-2" data-testid="job-stage-count">Stage {{ view.stageIndex }} of {{ view.stageCount }}</span>
      </div>
      <p v-if="subline" class="mt-1 text-sm text-ink-2">{{ subline }}</p>
    </div>
    <div class="text-left sm:text-right">
      <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Ball is with</p>
      <div class="mt-1"><DesignOwnerChip :name="view.ownerName" /></div>
      <p class="mt-1 text-xs font-semibold" data-testid="job-owner">{{ view.ownerLabel }}</p>
    </div>
  </div>
</template>
