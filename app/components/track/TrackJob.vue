<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import UiButton from '~/components/UiButton.vue'
import UiCard from '~/components/UiCard.vue'
import UiAlert from '~/components/UiAlert.vue'
import JobTicket from '~/components/job/JobTicket.vue'
import { useApi } from '~/composables/useApi'
import { getApiErrorMessage } from '~/shared/api'
import { API } from '~/shared/api-paths'
import { formatMinutes } from '~/shared/job-progress'
import { looksLikeJobCode, normalizeJobCode, type JobViewer } from '~/shared/job-status'
import { TRACK_MESSAGES, notFoundMessage, trackDetailTarget, trackView, type TrackStage } from '~/shared/track-view'
import { protoRoleFor } from '~/shared/workspace'
import { useAuthStore } from '~/stores/auth'

/**
 * Batch 4 item 3 (QA BUG-017/031/040): the one track page (law 7.7 / 10.1).
 * - Signed in: the job opens straight away from its code. An involved buyer,
 *   manager or printer is never asked for an email or phone.
 * - Signed out: job code + the phone number on the job, both required.
 * - Unknown code / wrong phone: one clear message (the server answers both
 *   with the same 404 on purpose, so we never say which part was wrong).
 * - A completed job shows every stage done (never "Quote accepted · Current").
 */
const props = withDefaults(defineProps<{ initialCode?: string }>(), { initialCode: '' })

const { api, publicApi } = useApi()
const auth = useAuthStore()

const code = ref(props.initialCode)
const phone = ref('')
const error = ref('')
const loading = ref(false)
const payload = ref<Record<string, unknown> | null>(null)
/** Set when a signed-in user looks up a job that is not on their account. */
const needsPhone = ref(false)
const ready = ref(false)

const signedIn = computed(() => ready.value && auth.isAuthenticated)
const showPhone = computed(() => ready.value && (!auth.isAuthenticated || needsPhone.value))
const viewer = computed<JobViewer>(() => {
  if (!signedIn.value || needsPhone.value) return 'public'
  const role = protoRoleFor(auth.dashboardRole)
  return role === 'admin' ? 'public' : role
})
const view = computed(() => (payload.value ? trackView(payload.value, viewer.value) : null))
/** Only the server's own role target is linked; never guessed from the code. */
const detailHref = computed(() => (signedIn.value && !needsPhone.value ? trackDetailTarget(payload.value, viewer.value) : null))
const totalTaken = computed(() => formatMinutes(view.value?.totalTakenMinutes))

function taken(stage: TrackStage): string {
  if (stage.state === 'pending') return ''
  return formatMinutes(stage.time_taken_minutes)
}

function dateLabel(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-KE', { timeZone: 'Africa/Nairobi', dateStyle: 'medium', timeStyle: 'short' })
}

function statusOf(caught: unknown): number {
  const source = caught as { statusCode?: unknown, status?: unknown, response?: { status?: unknown } } | null
  const value = source?.statusCode ?? source?.status ?? source?.response?.status
  return typeof value === 'number' ? value : 0
}

async function track() {
  error.value = ''
  payload.value = null
  const value = normalizeJobCode(code.value)
  if (!value) { error.value = TRACK_MESSAGES.missingCode; return }
  if (!looksLikeJobCode(value)) { error.value = TRACK_MESSAGES.badCode; return }
  code.value = value
  loading.value = true
  try {
    // Signed in: the server checks the account; no phone is asked for.
    if (auth.isAuthenticated && !needsPhone.value) {
      try {
        payload.value = await api<Record<string, unknown>>(API.jobs.track(value))
        return
      } catch (caught) {
        if (statusOf(caught) !== 404) throw caught
        needsPhone.value = true
        if (!phone.value.trim()) { error.value = TRACK_MESSAGES.notOnAccount; return }
      }
    }
    const number = phone.value.trim()
    if (!number) { error.value = TRACK_MESSAGES.missingPhone; return }
    payload.value = await publicApi<Record<string, unknown>>(API.jobs.track(value), { auth: false, query: { phone: number } })
  } catch (caught) {
    const status = statusOf(caught)
    error.value = status === 404 ? notFoundMessage(value)
      : status === 429 ? TRACK_MESSAGES.throttled
        : getApiErrorMessage(caught, notFoundMessage(value))
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  try {
    if (!auth.initialized) await auth.initialize()
  } catch {
    error.value = 'Could not check your session. Reload to try again.'
    return
  }
  ready.value = true
  if (code.value && auth.isAuthenticated) await track()
})
</script>

<template>
  <div class="mx-auto max-w-5xl px-4 py-12">
    <h1 class="text-4xl font-bold">Where's my job?</h1>
    <p class="mt-2 text-ink-2" data-testid="track-intro">
      <template v-if="signedIn && !needsPhone">Enter the job code. Jobs on your account open straight away.</template>
      <template v-else>Enter the job code and the phone number the job was placed with.</template>
    </p>

    <UiCard class="mt-5">
      <form class="space-y-4" novalidate data-testid="track-form" @submit.prevent="track">
        <label class="field">Job code<input v-model="code" name="code" placeholder="QR-20261204-0001" autocomplete="off" data-testid="track-code"></label>
        <label v-if="showPhone" class="field">Phone number on the job<input v-model="phone" name="phone" type="tel" placeholder="0712 345 678" autocomplete="tel" data-testid="track-phone"></label>
        <UiAlert v-if="error"><span data-testid="track-error">{{ error }}</span></UiAlert>
        <UiButton type="submit" :disabled="loading">{{ loading ? 'Tracking…' : 'Track' }}</UiButton>
      </form>
    </UiCard>

    <UiCard v-if="view" class="mt-5" data-testid="track-result">
      <JobTicket
        v-if="view.ticket"
        :ticket="view.ticket"
        :title="view.title"
        :code="view.status.code"
        :counterpart="view.status.ownerLabel"
        :due-label="view.dueDate ? `Due ${dateLabel(view.dueDate)}` : ''"
        :viewer-role="viewer === 'public' ? 'buyer' : viewer"
        :completed="view.status.completed"
        :href="detailHref || undefined"
        :whole-card-link="Boolean(detailHref)"
      />
      <div class="mt-4 flex flex-wrap items-start justify-between gap-2">
        <div class="min-w-0">
          <p class="eyebrow">Job ticket</p>
          <h2 class="mt-1 text-xl font-bold" data-testid="job-status">{{ view.status.label }}</h2>
          <p class="mt-1 text-sm font-semibold" data-testid="job-owner">{{ view.status.ownerLabel }}</p>
        </div>
        <span class="rounded-full px-3 py-1 text-xs font-bold" :class="view.badge === 'Completed' ? 'bg-delivered-soft text-delivered' : view.badge === 'Running late' ? 'bg-red-soft text-red' : 'bg-role-soft text-role-deep'" data-testid="track-badge">
          {{ view.badge }}
        </span>
      </div>

      <p class="mt-3 text-sm">
        Due {{ dateLabel(view.dueDate) }}<template v-if="view.isLate"> · running late</template>
      </p>
      <p class="mt-1 text-sm text-ink-2" data-testid="track-updated">Last updated {{ dateLabel(view.lastUpdated) }}</p>
      <p class="mt-2 text-sm font-semibold" data-testid="track-headline">{{ view.headline }}</p>

      <p v-if="totalTaken" class="mt-3 text-sm" data-testid="track-total"><span class="text-ink-2">Time taken so far</span> <strong class="tabular-nums">{{ totalTaken }}</strong></p>
      <ol v-if="view.stages.length" class="mt-4 space-y-2" data-testid="track-stages">
        <li v-for="(stage, index) in view.stages" :key="stage.key" class="flex flex-wrap items-center gap-3 rounded-xl border px-3 py-2" :class="stage.state === 'current' ? 'border-role bg-role-soft/50' : 'border-line'" :data-testid="`track-stage-${stage.key}`" :data-state="stage.state">
          <span class="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold" :class="stage.state === 'completed' ? 'bg-delivered text-white' : stage.state === 'current' ? 'bg-role text-white' : 'bg-paper-3 text-ink-2'">{{ stage.state === 'completed' ? '✓' : index + 1 }}</span>
          <span class="font-semibold">{{ stage.label }}</span>
          <span v-if="taken(stage)" class="text-xs tabular-nums text-ink-2" :data-testid="`track-taken-${stage.key}`">{{ stage.state === 'completed' ? 'Took' : 'So far' }} {{ taken(stage) }}</span>
          <span class="ml-auto text-xs font-semibold" :class="stage.state === 'current' ? 'text-role-deep' : 'text-ink-2'">{{ stage.state === 'completed' ? 'Done' : stage.state === 'current' ? 'Current' : 'Pending' }}</span>
        </li>
      </ol>

      <details v-if="view.stages.length" class="mt-5">
        <summary class="cursor-pointer font-bold">Full timeline</summary>
        <ol class="mt-2 space-y-2">
          <li v-for="stage in view.stages" :key="`line-${stage.key}`" class="text-sm text-ink-2">
            <strong class="text-ink">{{ stage.label }}</strong> · {{ stage.state === 'completed' ? 'done' : stage.state }}<template v-if="stage.completed_at"> · {{ dateLabel(stage.completed_at) }}</template>
          </li>
        </ol>
      </details>

      <div class="ticket-divider my-4" />
      <p class="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span class="text-ink-2">
          <template v-if="signedIn && !needsPhone">Signed in · shown for your account.</template>
          <template v-else>Read-only view. <NuxtLink to="/sign-in" class="text-brand underline">Sign in for more</NuxtLink></template>
          <NuxtLink
            v-if="detailHref"
            :to="detailHref"
            class="ml-2 inline-flex min-h-11 items-center font-bold text-role underline underline-offset-2"
            data-testid="track-detail-link"
          >Open job</NuxtLink>
        </span>
        <span class="font-semibold tabular-nums tracking-wide" data-testid="job-code">{{ view.status.code }}</span>
      </p>
    </UiCard>
  </div>
</template>

