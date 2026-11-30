<script setup lang="ts">
import { computed, ref } from 'vue'
import { Check, Clock, TriangleAlert } from 'lucide-vue-next'
import DesignButton from '~/components/design/Button.vue'
import DesignCard from '~/components/design/Card.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import DesignStatusPill from '~/components/design/StatusPill.vue'
import AuthField from '~/components/auth/Field.vue'
import { authInputClass } from '~/utils/design/auth'
import { useApi } from '~/composables/useApi'
import { getApiErrorMessage } from '~/shared/api'
import { API } from '~/shared/api-paths'
import type { TrackedJobRecord } from '~/shared/types'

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
    const response = await publicApi<TrackedJobRecord>(API.jobs.publicManagedTrack(value.toLowerCase().replace(/\s+/g, '')), {
      auth: false,
      ...(phone.value.trim() ? { query: { phone: phone.value.trim() } } : {}),
    })
    result.value = response
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'That code and phone do not match a job.')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-3xl px-4 py-14">
    <DesignSectionLabel>Track a job</DesignSectionLabel>
    <h1 class="mt-2 text-4xl font-bold tracking-tight">Where's my job?</h1>
    <p class="mt-2 text-ink-2">Enter the job code from your confirmation to see exactly where your job is, the stage it's at, who has it, and what happens next.</p>

    <DesignCard class="mt-8 p-6">
      <form class="flex flex-col gap-4" @submit.prevent="track">
        <AuthField label="Job code" :error="error">
          <input v-model="code" :class="authInputClass" placeholder="MJ-20261124-0001">
        </AuthField>
        <AuthField label="Phone number on the job">
          <input v-model="phone" type="tel" :class="authInputClass" placeholder="0712 000 111">
        </AuthField>
        <div><DesignButton tone="primary" size="lg" type="submit" :disabled="loading">{{ loading ? 'Tracking…' : 'Track' }}</DesignButton></div>
      </form>
      <p class="mt-3 text-xs text-ink-2">The phone number is only needed when the job was created with one.</p>
    </DesignCard>

    <DesignCard v-if="result" crop class="relative mt-8 rounded-3xl p-6">
      <span class="stamp absolute right-4 top-4 text-delivered">Escrow protected</span>
      <DesignSectionLabel>Job ticket</DesignSectionLabel>
      <p class="mt-1 text-sm font-bold tabular-nums">{{ result.tracking_reference }}</p>
      <p class="text-2xl font-bold tracking-tight">{{ result.stage_label || result.current_stage || 'Print job' }}</p>
      <div class="mt-3 flex flex-wrap gap-2">
        <DesignStatusPill v-if="isLate" kind="red" icon="warn">Running late</DesignStatusPill>
        <DesignStatusPill v-else-if="result.job_status === 'completed'" kind="delivered" icon="check">Delivered</DesignStatusPill>
        <DesignStatusPill v-else kind="role" icon="gauge">{{ result.stage_label || result.job_status }}</DesignStatusPill>
        <span v-if="result.next_action" class="rounded-full bg-paper-3 px-3 py-1 text-xs font-bold">{{ result.next_action }}</span>
      </div>

      <ol v-if="stages.length" class="mt-5 flex flex-col gap-2">
        <li v-for="(stage, index) in stages" :key="stage.key" class="flex items-center gap-3 rounded-xl border px-3 py-2" :class="stage.state === 'current' ? 'border-role bg-role-soft/50' : 'border-line bg-card'">
          <span class="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold" :class="stage.state === 'completed' ? 'bg-delivered text-white' : stage.state === 'current' ? 'bg-role text-white' : 'bg-paper-3 text-ink-2'">
            <Check v-if="stage.state === 'completed'" class="h-4 w-4" aria-hidden="true" /><template v-else>{{ index + 1 }}</template>
          </span>
          <span class="font-semibold">{{ stage.label }}</span>
          <span v-if="stage.state === 'current'" class="ml-auto text-xs font-semibold text-role-deep">Current</span>
        </li>
      </ol>

      <p class="mt-4 flex items-center gap-2 text-sm tabular-nums">
        <template v-if="isLate"><TriangleAlert class="h-4 w-4 text-red" aria-hidden="true" /> Running late</template>
        <template v-else><Clock class="h-4 w-4 text-ink-2" aria-hidden="true" /> Due {{ dateLabel(result.due_date) }}</template>
      </p>
      <p class="mt-1 text-sm text-ink-2">Last updated {{ dateLabel(result.estimated_ready) }}</p>

      <div v-if="stages.length" class="mt-4">
        <DesignButton tone="ghost" size="sm" @click="showTimeline = !showTimeline">{{ showTimeline ? 'Hide full timeline' : 'Full timeline' }}</DesignButton>
        <ol v-if="showTimeline" class="mt-3 flex flex-col gap-2">
          <li v-for="stage in stages" :key="`line-${stage.key}`" class="rounded-xl border border-line bg-paper-2/50 px-4 py-2 text-sm">
            <strong>{{ stage.label }}</strong>
            <span class="text-ink-2"> · {{ stage.state }} · {{ dateLabel(stage.completed_at || stage.started_at) }}</span>
          </li>
        </ol>
      </div>

      <div class="ticket-divider my-5" />
      <p class="text-xs text-ink-2">Read-only view. <NuxtLink to="/sign-in" class="font-semibold text-role underline">Sign in for more</NuxtLink></p>
    </DesignCard>
  </div>
</template>
