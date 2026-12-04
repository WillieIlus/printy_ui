<script setup lang="ts">
import { computed, ref } from 'vue'
import UiButton from '~/components/UiButton.vue'
import UiCard from '~/components/UiCard.vue'
import UiAlert from '~/components/UiAlert.vue'
import { useApi } from '~/composables/useApi'
import { getApiErrorMessage } from '~/shared/api'
import { API } from '~/shared/api-paths'
import type { TrackedJobRecord } from '~/shared/types'
import { formatMinutes } from '~/shared/job-progress'

definePageMeta({ layout: 'default' })
useHead({ title: 'Track a job' })

const { publicApi } = useApi()
const code = ref('')
const phone = ref('')
const error = ref('')
const loading = ref(false)
const result = ref<TrackedJobRecord | null>(null)
const showTimeline = ref(false)

const stages = computed(() => result.value?.timeline?.stages ?? [])
// Batch 3 item 5: recorded time per stage and in total (law 7.6 timeline).
const totalTaken = computed(() => formatMinutes(result.value?.timeline?.total_taken_minutes))
function taken(stage: { state?: string, time_taken_minutes?: number | null }): string {
  if (!stage.state || stage.state === 'pending') return ''
  return formatMinutes(stage.time_taken_minutes)
}
const isLate = computed(() => Boolean(result.value?.is_late || result.value?.timeline?.is_late))

function dateLabel(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' })
}

async function track() {
  error.value = ''
  result.value = null
  const value = code.value.trim()
  if (!value) { error.value = 'Enter the job code from your confirmation.'; return }
  loading.value = true
  try {
    result.value = await publicApi<TrackedJobRecord>(API.jobs.publicManagedTrack(value.toLowerCase().replace(/\s+/g, '')), {
      auth: false,
      ...(phone.value.trim() ? { query: { phone: phone.value.trim() } } : {}),
    })
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'That code and phone do not match a job.')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-3xl px-4 py-12">
    <h1 class="text-4xl font-bold">Where's my job?</h1>
    <p class="mt-2 text-ink-2">Enter the job code and phone number to see where your job is.</p>

    <UiCard class="mt-5">
      <form class="space-y-4" @submit.prevent="track">
        <label class="field">Job code<input v-model="code" placeholder="MJ-20261124-0001" autocomplete="off"></label>
        <label class="field">Phone number on the job<input v-model="phone" type="tel" placeholder="0712 000 111" autocomplete="tel"></label>
        <UiAlert v-if="error">{{ error }}</UiAlert>
        <UiButton type="submit" :disabled="loading">{{ loading ? 'Tracking…' : 'Track' }}</UiButton>
      </form>
    </UiCard>

    <UiCard v-if="result" class="mt-5">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p class="eyebrow">Job ticket</p>
          <h2 class="mt-1 text-xl font-bold">{{ result.stage_label || result.current_stage || 'Print job' }}</h2>
          <p class="text-sm font-bold tabular-nums">{{ result.tracking_reference }}</p>
        </div>
        <span class="rounded-full bg-role-soft px-3 py-1 text-xs font-bold text-role-deep">
          {{ isLate ? 'Running late' : result.job_status === 'completed' ? 'Delivered' : 'On track' }}
        </span>
      </div>

      <p class="mt-3 text-sm">
        Due {{ dateLabel(result.due_date) }}<template v-if="isLate"> · running late</template>
      </p>
      <p class="mt-1 text-sm text-ink-2">Last updated {{ dateLabel(result.estimated_ready) }}</p>
      <p v-if="result.next_action" class="mt-2 text-sm font-semibold">{{ result.next_action }}</p>

      <p v-if="totalTaken" class="mt-3 text-sm" data-testid="track-total"><span class="text-ink-2">Time taken so far</span> <strong class="tabular-nums">{{ totalTaken }}</strong></p>
      <ol v-if="stages.length" class="mt-4 space-y-2">
        <li v-for="(stage, index) in stages" :key="stage.key" class="flex items-center gap-3 rounded-xl border px-3 py-2" :class="stage.state === 'current' ? 'border-role bg-role-soft/50' : 'border-line'">
          <span class="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold" :class="stage.state === 'completed' ? 'bg-delivered text-white' : stage.state === 'current' ? 'bg-role text-white' : 'bg-paper-3 text-ink-2'">{{ index + 1 }}</span>
          <span class="font-semibold">{{ stage.label }}</span>
          <span v-if="taken(stage)" class="text-xs tabular-nums text-ink-2" :data-testid="`track-taken-${stage.key}`">{{ stage.state === 'completed' ? 'Took' : 'So far' }} {{ taken(stage) }}</span>
          <span v-if="stage.state === 'current'" class="ml-auto text-xs font-semibold text-role-deep">Current</span>
        </li>
      </ol>

      <details v-if="stages.length" class="mt-5">
        <summary class="cursor-pointer font-bold">Full timeline</summary>
        <ol class="mt-2 space-y-2">
          <li v-for="stage in stages" :key="`line-${stage.key}`" class="text-sm text-ink-2">
            <strong class="text-ink">{{ stage.label }}</strong> · {{ stage.state }} · {{ dateLabel(stage.completed_at || stage.started_at) }}
          </li>
        </ol>
      </details>

      <div class="ticket-divider my-4" />
      <p class="text-xs text-ink-2">Read-only view. <NuxtLink to="/sign-in" class="text-brand underline">Sign in for more</NuxtLink></p>
    </UiCard>
  </div>
</template>
