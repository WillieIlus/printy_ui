<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import UiButton from '~/components/UiButton.vue'
import UiCard from '~/components/UiCard.vue'
import UiAlert from '~/components/UiAlert.vue'
import JobTicket from '~/components/job/JobTicket.vue'
import { useApi } from '~/composables/useApi'
import { getApiErrorMessage } from '~/shared/api'
import { buildTrackView, trackingLookup } from '~/shared/job-view'
import { trackDetailTarget } from '~/shared/track-view'
import { protoRoleFor } from '~/shared/workspace'
import { useAuthStore } from '~/stores/auth'
import type { JobTicketProjection } from '~/shared/types'

definePageMeta({ layout: 'default' })
usePageSeo({
  title: 'Track a job',
  description: 'Follow a Printy job by job code: stages, timestamps and who has the next action.',
  noindex: true,
})

const route = useRoute()
const auth = useAuthStore()
const { api, publicApi } = useApi()
const code = ref(typeof route.query.code === 'string' ? route.query.code : '')
const phone = ref('')
const error = ref('')
const loading = ref(false)
const result = ref<Record<string, unknown> | null>(null)

const signedIn = computed(() => auth.isAuthenticated)
const viewer = computed(() => {
  if (!signedIn.value) return 'public' as const
  const role = protoRoleFor(auth.dashboardRole)
  return role === 'admin' ? 'public' as const : role
})
const view = computed(() => buildTrackView({ payload: result.value, viewer: 'buyer' }))
const detailHref = computed(() => trackDetailTarget(result.value, viewer.value))
const ticket = computed(() => {
  const source = result.value
  if (!source) return null
  const job = source.job as Record<string, unknown> | undefined
  return ((source.ticket ?? job?.ticket) as JobTicketProjection | null) ?? null
})
const trackTitle = computed(() => {
  const source = result.value
  const job = source?.job as Record<string, unknown> | undefined
  return String(source?.title || source?.job_title || job?.title || 'Print job')
})

function dateLabel(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-KE', { timeZone: 'Africa/Nairobi', dateStyle: 'medium', timeStyle: 'short' })
}

async function track() {
  error.value = ''
  result.value = null
  const value = code.value.trim()
  if (!value) {
    error.value = 'Enter the job number from your confirmation.'
    return
  }
  if (!signedIn.value && !phone.value.trim()) {
    error.value = 'Enter the phone number on the job.'
    return
  }
  const lookup = trackingLookup({ code: value, phone: phone.value, signedIn: signedIn.value })
  loading.value = true
  try {
    const client = lookup.auth ? api : publicApi
    result.value = await client<Record<string, unknown>>(lookup.path, {
      auth: lookup.auth,
      ...(lookup.query ? { query: lookup.query } : {}),
    })
  } catch (caught) {
    error.value = getApiErrorMessage(
      caught,
      signedIn.value
        ? 'This job is not available to your account.'
        : 'That job number and phone do not match a job.',
    )
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  await auth.initialize()
  if (signedIn.value && code.value.trim()) await track()
})
</script>

<template>
  <div class="mx-auto max-w-5xl px-4 py-12">
    <h1 class="break-words text-3xl font-bold sm:text-4xl">Where's my job?</h1>
    <p v-if="signedIn" class="mt-2 text-ink-2">You're signed in, so open the job with its number. We won't ask for a phone or email.</p>
    <p v-else class="mt-2 text-ink-2">Enter the job number and the phone number on the job.</p>

    <UiCard class="mt-5 p-4 sm:p-5">
      <form class="space-y-4" @submit.prevent="track">
        <label class="field">Job number<input v-model="code" placeholder="MJ-20261124-0001 or QR-20261124-0001" autocomplete="off"></label>
        <label v-if="!signedIn" class="field">Phone number on the job<input v-model="phone" type="tel" placeholder="0712 000 111" autocomplete="tel"></label>
        <UiAlert v-if="error">{{ error }}</UiAlert>
        <UiButton type="submit" :disabled="loading">{{ loading ? 'Tracking…' : 'Track' }}</UiButton>
      </form>
    </UiCard>

    <UiCard v-if="result" class="mt-5 p-4 sm:p-5">
      <JobTicket
        v-if="ticket"
        :ticket="ticket"
        :title="trackTitle"
        :code="view.code"
        :viewer-role="viewer === 'public' ? 'buyer' : viewer"
        :href="detailHref || undefined"
        :whole-card-link="Boolean(detailHref)"
      />
      <div class="mt-4 flex flex-wrap items-start justify-between gap-2">
        <div class="min-w-0">
          <p class="eyebrow">Job ticket</p>
          <h2 class="mt-1 break-words text-xl font-bold">{{ view.statusLabel }}</h2>
          <p class="break-all text-sm font-bold tabular-nums">{{ view.code }}</p>
        </div>
        <span class="rounded-full bg-role-soft px-3 py-1 text-xs font-bold text-role-deep">
          {{ view.statusLabel }}
        </span>
      </div>

      <p class="mt-3 text-sm">
        {{ view.completed ? `Completed ${dateLabel(view.completedAt)}` : view.delivered ? 'Delivered' : `Due ${dateLabel(view.dueAt)}` }}
        <template v-if="view.late && !view.completed"> · running late</template>
      </p>
      <p v-if="view.ownerLabel" class="mt-1 text-sm text-ink-2">{{ view.ownerLabel }}</p>
      <p v-if="view.nextActionLabel && !view.completed" class="mt-2 break-words text-sm font-semibold">{{ view.nextActionLabel }}</p>

      <ol v-if="view.stages.length" class="mt-4 space-y-2">
        <li
          v-for="(stage, index) in view.stages"
          :key="stage.key"
          class="flex min-w-0 items-center gap-3 rounded-xl border px-3 py-2"
          :class="stage.state === 'current' ? 'border-role bg-role-soft/50' : 'border-line'"
        >
          <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold" :class="stage.state === 'done' ? 'bg-delivered text-white' : stage.state === 'current' ? 'bg-role text-white' : 'bg-paper-3 text-ink-2'">{{ index + 1 }}</span>
          <span class="min-w-0 break-words font-semibold">{{ stage.label }}</span>
          <span v-if="stage.state === 'current'" class="ml-auto shrink-0 text-xs font-semibold text-role-deep">Current</span>
          <span v-else-if="stage.state === 'done'" class="ml-auto shrink-0 text-xs text-ink-2">Done</span>
        </li>
      </ol>

      <div class="ticket-divider my-4" />
      <p class="text-xs text-ink-2">
        Read-only view.
        <NuxtLink v-if="detailHref" :to="detailHref" class="ml-2 inline-flex min-h-11 items-center font-bold text-role underline underline-offset-2" data-testid="track-detail-link">Open job</NuxtLink>
        <NuxtLink v-if="!signedIn" to="/sign-in" class="text-brand underline">Sign in for more</NuxtLink>
      </p>
    </UiCard>
  </div>
</template>

