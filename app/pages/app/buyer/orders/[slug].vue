<script setup lang="ts">
import ReorderButton from '~/components/job/ReorderButton.vue'
import { computed, onMounted, ref } from 'vue'
import { Check, ChevronDown, Copy, FileText, Upload } from 'lucide-vue-next'
import UiAlert from '~/components/UiAlert.vue'
import UiButton from '~/components/UiButton.vue'
import UiCard from '~/components/UiCard.vue'
import JobDetailTimeline from '~/components/design/job/JobDetailTimeline.vue'
import OrderActivityTimeline from '~/components/job/OrderActivityTimeline.vue'
import JobWorkspaceResources from '~/components/workbench/JobWorkspaceResources.vue'
import JobStatusHeader from '~/components/job/JobStatusHeader.vue'
import JobTicket from '~/components/job/JobTicket.vue'
import { jobStatusView, trackHref } from '~/shared/job-status'
import { useBreadcrumbLeaf } from '~/composables/useBreadcrumbLeaf'
import QuoteWorkflow from '~/components/buyer/QuoteWorkflow.vue'
import AssignedManagerPanel from '~/components/buyer/AssignedManagerPanel.vue'
import { useApi } from '~/composables/useApi'
import { getApiErrorMessage } from '~/shared/api'
import { API } from '~/shared/api-paths'
import { isOneTapAction, performJobAction } from '~/shared/job-actions'
import HandoverCodeForm from '~/components/job/HandoverCodeForm.vue'
import LiveUpdatedNote from '~/components/LiveUpdatedNote.vue'
import { useLiveDetailRefresh } from '~/composables/useLiveDetailRefresh'
import { HANDOVER_COMPLETE_MESSAGE } from '~/shared/handover'
import { buyerStageRows, buyerTotalMinutes, formatMinutes, jobDisplayTitle, stampLabel } from '~/shared/job-progress'
import type { JobCardEnvelope, JobCardJob } from '~/shared/job-card'
import type { ClientJobRecord, ClientQuoteResponse, JobStageTimeline, QuoteRequestSummary, TrackedJob } from '~/shared/types'
import { deliveryText, paymentStateLabel, quoteManagerLabel } from '~/shared/quote-flow'
import { useClientJobsStore } from '~/stores/client-jobs'
import { useMpesaStore } from '~/stores/mpesa'
import { useClientResponsesStore } from '~/stores/responses'
import { formatKShTotal } from '~/utils/money'
import { readyText, speedTierLabel } from '~/shared/calculator-speed-pricing'

definePageMeta({ layout: 'buyer', middleware: 'proto-role' })
useHead({ title: 'Job card' })

const route = useRoute()
const { api } = useApi()
const clientJobs = useClientJobsStore()
const mpesa = useMpesaStore()
const responses = useClientResponsesStore()

const id = computed(() => {
  const raw = route.params.slug
  const value = Array.isArray(raw) ? raw[0] : raw
  return /^\d+$/.test(String(value ?? '')) ? Number(value) : null
})
const mode = computed(() => String(route.query.type || '') === 'request' ? 'request' : 'job')

const card = ref<JobCardEnvelope | null>(null)
const job = ref<ClientJobRecord | null>(null)
const request = ref<QuoteRequestSummary | null>(null)
/** The inbox row for this request: carries price_updated and the payment. */
const response = ref<ClientQuoteResponse | null>(null)
/** Job mode: the source request, read only for its delivery address. */
const jobRequest = ref<QuoteRequestSummary | null>(null)
const requestDelivery = computed(() => deliveryText(request.value?.delivery))
const jobDelivery = computed(() => deliveryText(jobRequest.value?.delivery))
const requestTitle = computed(() => {
  const spec = request.value?.spec_summary?.[0]
  return spec ? `${spec.quantity.toLocaleString('en-KE')} ${spec.product_name || spec.title || 'print job'}` : 'Your quote request'
})
const loading = ref(true)
const error = ref('')
const actionError = ref('')
const busy = ref(false)
const copied = ref(false)
const file = ref<File | null>(null)
const phone = ref('')
const speedBusy = ref('')
const speedError = ref('')
const open = ref<Record<string, boolean>>({ Price: true })

const speedOptions = computed(() => request.value?.latest_response?.speed_options ?? [])
const selectedSpeedKey = computed(() => request.value?.latest_response?.speed?.key || '')
const canChooseSpeed = computed(() => (
  Boolean(request.value?.latest_response)
  && ['sent', 'revised', 'modified'].includes(String(request.value?.latest_response?.status || ''))
))

const jobCard = computed<JobCardJob | null>(() => card.value?.jobs?.[0] ?? null)
const workflow = computed(() => jobCard.value?.workflow ?? null)
const stages = computed(() => workflow.value?.stages ?? [])
const thread = computed(() => [...(jobCard.value?.thread ?? [])].slice(-8).reverse())
const late = computed(() => Boolean(job.value?.timing?.is_late || workflow.value?.is_late))
// "Delivered" is not complete any more: the buyer still has to type the
// handover code (QA BUG-006). Only "completed" is complete.
const jobStatus = computed(() => String(job.value?.status || '').toLowerCase())
const completed = computed(() => jobStatus.value === 'completed' || (Boolean(workflow.value?.completed) && jobStatus.value !== 'delivered'))
const disputed = computed(() => Boolean(workflow.value?.disputed))
const needsArtwork = computed(() => Boolean(job.value?.artwork_required && job.value?.artwork_missing))
const artworkConfirmation = computed(() => job.value?.artwork_confirmation?.state === 'requested')
const nextCode = computed(() => workflow.value?.next_action?.code || jobCard.value?.next_action?.code || '')
const canPerform = computed(() => Boolean(workflow.value?.is_action_needed && isOneTapAction(nextCode.value)))

/* ── batch 3 items 1, 5, 6: 7-stage tracker, times, "I received it" ───── */
const tracked = ref<TrackedJob | null>(null)
const trackedTimeline = ref<JobStageTimeline | null>(null)
const receiptError = ref('')
const receiptNote = ref('')
const now = ref(new Date())
const stageRows = computed(() => buyerStageRows(tracked.value?.stages, { now: now.value, completed: completed.value }))
const buyerStages = computed(() => stageRows.value.map(row => ({
  key: row.key,
  label: row.label,
  state: row.status === 'current' ? 'current' : row.status,
  started_at: row.started_at,
  completed_at: row.completed_at,
  time_taken_minutes: row.time_taken_minutes,
})))
// QA BUG-027: the tracker carries the spec title; never show the quote boilerplate.
const jobTitle = computed(() => jobDisplayTitle(job.value?.title || jobCard.value?.title, null, jobDisplayTitle(String(tracked.value?.title || '').replace(/,\s*none$/i, ''), null)))
const currentStageKey = computed(() => stageRows.value.find(row => row.status === 'current')?.key || '')
const totalTaken = computed(() => buyerTotalMinutes(stageRows.value, now.value))
// The buyer confirms only after dispatch (status delivered).
const canConfirmReceipt = computed(() => !completed.value && (jobStatus.value === 'delivered' || nextCode.value === 'confirm_delivery'))
const total = computed(() => job.value?.pricing?.client_total || '')
const paymentStatus = computed(() => String(job.value?.payment_status || ''))
const canPay = computed(() => !completed.value && !job.value?.payment_confirmed && ['awaiting_payment', 'payment_pending', ''].includes(paymentStatus.value))
// QA BUG-044: never say "held in escrow" once the job is completed.
const paymentLabel = computed(() => paymentStateLabel({ paymentConfirmed: job.value?.payment_confirmed, completed: completed.value, paymentStatus: paymentStatus.value }))

// Batch 4 item 1: one status/owner/code for this job, shared with every desk.
const statusView = computed(() => jobStatusView('buyer', job.value, jobCard.value))
const assignedManager = computed(() => {
  if (mode.value === 'request') {
    return request.value?.assigned_manager ?? null
  }
  const row = job.value
  const fromCard = jobCard.value?.manager ?? null
  const rowName = String(row?.manager_name || '').trim()
  const rowSignal = row?.manager_trust_signal ?? null
  const rowDetail = row?.manager_verification_detail ?? null
  const rowExtras = row?.manager_trust_extras ?? []
  if (fromCard) {
    return {
      ...fromCard,
      name: fromCard.name || fromCard.display_name || rowName,
      trust_signal: fromCard.trust_signal ?? rowSignal,
      verification_detail: fromCard.verification_detail ?? rowDetail,
      trust_extras: fromCard.trust_extras ?? rowExtras,
    }
  }
  if (!row) return null
  if (!rowName && !rowSignal && !rowExtras.length) return null
  return {
    name: rowName,
    verified: Boolean(rowDetail),
    trust_signal: rowSignal,
    verification_detail: rowDetail,
    trust_extras: rowExtras,
  }
})
const managerChosenByPrinty = computed(() => String(request.value?.manager_selection_mode || '') === 'printy_auto')
useBreadcrumbLeaf(computed(() => {
  if (mode.value === 'request') return request.value ? `Quote ${request.value.code || request.value.request_reference}` : ''
  return statusView.value.code ? `Job ${statusView.value.code}` : ''
}))
// The receipt form goes inside the timeline's black panel when one is active.
const receiptInPanel = computed(() => Boolean(tracked.value) && Boolean(currentStageKey.value) && !completed.value)

function jobCode(): string {
  return statusView.value.code || '—'
}

function dateLabel(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' })
}

function toggle(name: string) {
  open.value = { ...open.value, [name]: !open.value[name] }
}

async function copyCode() {
  try {
    await navigator.clipboard.writeText(jobCode())
    copied.value = true
    setTimeout(() => { copied.value = false }, 2000)
  } catch { /* clipboard unavailable */ }
}

async function loadRequest(requestId: number) {
  const [detail] = await Promise.all([
    api<QuoteRequestSummary>(API.client.request(requestId)),
    responses.fetch().catch(() => {}),
  ])
  request.value = detail
  const rows = responses.items.filter(item => item.request_id === requestId)
  response.value = rows.sort((a, b) => b.id - a.id)[0] ?? null
}

/** Re-read after an action without blanking the page. */
async function refresh() {
  if (!id.value) return
  try {
    if (mode.value === 'request') await loadRequest(id.value)
    else await load()
  } catch (caught) {
    actionError.value = getApiErrorMessage(caught, "We couldn't refresh this page.")
  }
}

async function load() {
  if (!id.value) {
    error.value = 'That link is missing a valid reference.'
    loading.value = false
    return
  }
  loading.value = true
  error.value = ''
  card.value = null
  job.value = null
  request.value = null
  response.value = null
  try {
    if (mode.value === 'request') {
      await loadRequest(id.value)
      return
    }
    const envelope = await api<JobCardEnvelope>(API.managedJobs.card(id.value))
    card.value = envelope && Array.isArray(envelope.jobs) ? envelope : null
    try {
      job.value = await clientJobs.fetchJob(id.value)
    } catch {
      job.value = null
    }
    if (!card.value && !job.value) error.value = 'This job is not available in your workspace.'
    await loadTracked()
    const sourceRequestId = job.value?.quote_request_id
    if (sourceRequestId) {
      api<QuoteRequestSummary>(API.client.request(sourceRequestId))
        .then((detail) => { jobRequest.value = detail })
        .catch(() => { jobRequest.value = null })
    }
  } catch (caught) {
    error.value = getApiErrorMessage(caught, "We couldn't load this job card.")
  } finally {
    loading.value = false
  }
}

/** Law 7.12 tracker: the 7 buyer stages with their recorded timestamps. */
async function loadTracked() {
  if (!id.value) return
  try {
    const payload = await api<{ job?: TrackedJob, timeline?: JobStageTimeline }>(API.client.trackedJob(id.value))
    tracked.value = payload?.job ?? null
    trackedTimeline.value = payload?.timeline ?? null
    now.value = new Date()
  } catch {
    // Unpaid jobs are not tracked yet; the card workflow below still shows.
    tracked.value = null
    trackedTimeline.value = null
  }
}

async function confirmReceipt(code: string) {
  if (!id.value || !canConfirmReceipt.value) return
  busy.value = true
  receiptError.value = ''
  try {
    const ok = await clientJobs.confirmCompletion(id.value, code)
    if (!ok) receiptError.value = clientJobs.error
    else {
      receiptNote.value = HANDOVER_COMPLETE_MESSAGE
      await load()
    }
  } finally {
    busy.value = false
  }
}

async function performNext() {
  if (!canPerform.value || !id.value) return
  busy.value = true
  actionError.value = ''
  try {
    const result = await performJobAction(api, id.value, nextCode.value)
    if (result.card) card.value = result.card
    await load()
  } catch (caught) {
    actionError.value = getApiErrorMessage(caught, 'We could not complete that action.')
  } finally {
    busy.value = false
  }
}

async function respondArtwork(approved: boolean) {
  if (!id.value) return
  busy.value = true
  actionError.value = ''
  try {
    await clientJobs.respondToArtworkConfirmation(id.value, approved)
    await load()
  } catch (caught) {
    actionError.value = getApiErrorMessage(caught, 'We could not save your artwork response.')
  } finally {
    busy.value = false
  }
}

async function uploadArtwork() {
  if (!id.value || !file.value) return
  busy.value = true
  actionError.value = ''
  try {
    await clientJobs.uploadArtwork(id.value, file.value)
    file.value = null
    await load()
  } catch (caught) {
    actionError.value = getApiErrorMessage(caught, 'We could not upload that artwork.')
  } finally {
    busy.value = false
  }
}

async function chooseSpeed(key: string) {
  const response = request.value?.latest_response
  if (!response?.id || !key || speedBusy.value) return
  speedBusy.value = key
  speedError.value = ''
  try {
    await api(API.client.responseSpeed(response.id), {
      method: 'POST',
      body: { speed_tier: key },
    })
    await refresh()
  } catch (caught) {
    speedError.value = getApiErrorMessage(caught, 'We could not change the speed.')
  } finally {
    speedBusy.value = ''
  }
}

async function pay() {
  if (!id.value || !phone.value.trim()) {
    actionError.value = 'Enter the M-Pesa phone number to pay from.'
    return
  }
  busy.value = true
  actionError.value = ''
  try {
    await mpesa.initiate(phone.value.trim(), 0, { managedJobId: id.value })
    mpesa.startTicker()
    mpesa.startPolling()
  } catch (caught) {
    actionError.value = getApiErrorMessage(caught, 'We could not start the M-Pesa payment.')
  } finally {
    busy.value = false
  }
}

/** Silent live-desk refresh: update card/job/tracker in place, never blank or reset forms. */
async function loadLive() {
  if (!id.value) return
  if (mode.value === 'request') {
    await loadRequest(id.value)
    return
  }
  const envelope = await api<JobCardEnvelope>(API.managedJobs.card(id.value))
  const [nextJobPayload, trackedPayload] = await Promise.all([
    api<{ job?: ClientJobRecord } | ClientJobRecord>(API.client.job(id.value)),
    api<{ job?: TrackedJob; timeline?: JobStageTimeline }>(API.client.trackedJob(id.value)).catch(() => null),
  ])
  const nextJob = (nextJobPayload && !Array.isArray(nextJobPayload) && 'job' in nextJobPayload ? nextJobPayload.job : nextJobPayload) as ClientJobRecord | null
  if (envelope && Array.isArray(envelope.jobs)) card.value = envelope
  if (nextJob && typeof nextJob === 'object') job.value = nextJob
  if (trackedPayload) {
    tracked.value = trackedPayload.job ?? null
    trackedTimeline.value = trackedPayload.timeline ?? null
    now.value = new Date()
  }
}

const { updatedJustNow } = useLiveDetailRefresh({
  kind: () => mode.value === 'request' ? 'quote' : 'job',
  id: () => id.value,
  refresh: loadLive,
  paused: () => busy.value || Boolean(speedBusy.value),
})

onMounted(() => { void load() })
</script>

<template>
  <div>
    <NuxtLink to="/app/buyer" class="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-[0.18em] text-ink-2 hover:text-role">← Back to orders</NuxtLink>
    <LiveUpdatedNote :show="updatedJustNow" />

    <div v-if="loading" class="mt-5 flex flex-col gap-3">
      <div class="h-32 animate-pulse rounded-3xl border border-line bg-card" />
      <div class="h-20 animate-pulse rounded-2xl border border-line bg-card" />
    </div>

    <UiAlert v-else-if="error" class="mt-5">{{ error }}</UiAlert>

    <template v-else-if="mode === 'request' && request">
      <JobTicket
        v-if="request.ticket"
        class="mt-5"
        :ticket="request.ticket"
        :title="requestTitle"
        :code="request.code || request.request_reference"
        :counterpart="quoteManagerLabel(request)"
        :amount="request.latest_response?.total != null ? formatKShTotal(request.latest_response.total) : ''"
        :due-label="request.latest_response?.human_ready_text || ''"
        :attention="request.attention ?? request.ticket?.attention ?? null"
        :status="String(request.status || '')"
        viewer-role="buyer"
      />
      <AssignedManagerPanel
        class="mt-5"
        :manager="assignedManager"
        :auto-chosen="managerChosenByPrinty"
      />
      <UiCard class="mt-5 p-5 md:p-8" data-testid="quote-card">
        <p class="eyebrow">Quote request</p>
        <h1 class="mt-1 text-2xl font-bold tracking-tight md:text-3xl">{{ requestTitle }}</h1>
        <div class="mt-2 flex flex-wrap items-center gap-2">
          <span class="rounded-full bg-role-soft px-3 py-1 text-xs font-bold text-role-deep">{{ request.status_label || request.status }}</span>
          <span class="text-sm font-bold tabular-nums tracking-wide">{{ request.code || request.request_reference }}</span>
        </div>
        <p v-if="canChooseSpeed && speedOptions.length" class="mt-3 text-sm text-ink-2">Choose the speed that works for you. The price updates with your choice.</p>

        <div class="mt-5 flex flex-col gap-3">
          <div v-for="row in request.spec_summary || []" :key="row.title" class="rounded-2xl border border-line bg-paper-2/40 p-4">
            <p class="font-bold">{{ row.product_name }}</p>
            <p class="mt-1 text-sm text-ink-2">{{ row.spec_text }}</p>
            <p class="mt-1 text-sm tabular-nums">{{ row.quantity.toLocaleString('en-KE') }} pieces · {{ row.sides }} · {{ row.color_mode }}</p>
          </div>
        </div>

        <div class="mt-5 grid gap-3 sm:grid-cols-2">
          <div class="rounded-2xl border border-line bg-card p-4">
            <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Manager</p>
            <p class="mt-1 font-bold" data-testid="quote-manager">{{ quoteManagerLabel(request) }}</p>
          </div>
          <div class="rounded-2xl border border-line bg-card p-4">
            <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Latest price</p>
            <p class="mt-1 text-xl font-bold tabular-nums">{{ request.latest_response?.total != null ? formatKShTotal(request.latest_response.total) : 'Awaiting quote' }}</p>
            <p v-if="request.latest_response?.status_label" class="text-xs text-ink-2">{{ request.latest_response.status_label }}</p>
            <p v-if="request.latest_response?.speed" class="text-xs text-ink-2">Speed: {{ speedTierLabel(request.latest_response.speed.label || '', request.latest_response.speed.surcharge_percent) }} · {{ readyText(request.latest_response.speed.ready_label) }}</p>
            <p v-else-if="request.latest_response" class="text-xs text-ink-2">{{ readyText(request.latest_response.human_ready_text) }}</p>
          </div>
        </div>

        <div v-if="canChooseSpeed && speedOptions.length" class="mt-3 rounded-2xl border border-line bg-card p-4">
          <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Choose your speed</p>
          <p class="mt-1 text-sm text-ink-2">Every price includes your manager's margin.</p>
          <div class="mt-3 grid gap-2 sm:grid-cols-3">
            <button
              v-for="option in speedOptions"
              :key="option.key"
              type="button"
              class="rounded-2xl border p-4 text-left transition"
              :class="selectedSpeedKey === option.key ? 'border-role bg-role-soft' : 'border-line bg-paper-2/30 hover:border-role/40'"
              :disabled="Boolean(speedBusy)"
              @click="chooseSpeed(option.key)"
            >
              <p class="font-bold">{{ speedTierLabel(option.label, option.surcharge_percent) }}</p>
              <p class="mt-1 text-sm text-ink-2">{{ readyText(option.ready_label) }}</p>
              <p class="mt-3 text-lg font-bold tabular-nums">{{ formatKShTotal(option.price) }}</p>
              <p class="text-[11px] font-semibold" :class="selectedSpeedKey === option.key ? 'text-role-deep' : 'text-ink-3'">
                {{ speedBusy === option.key ? 'Updating…' : selectedSpeedKey === option.key ? 'Selected' : 'Choose this speed' }}
              </p>
            </button>
          </div>
          <p v-if="speedError" class="mt-3 text-sm text-red">{{ speedError }}</p>
        </div>

        <div class="mt-3 rounded-2xl border border-line bg-card p-4" data-testid="deliver-to">
          <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Deliver to</p>
          <p class="mt-1 text-sm">{{ requestDelivery || 'No delivery address on this request. Tell your manager where to deliver.' }}</p>
        </div>

        <QuoteWorkflow class="mt-5" :request="request" :response="response" @updated="refresh" />

        <OrderActivityTimeline v-if="id" class="mt-4" :order-id="id" kind="quote" />
        <div class="ticket-divider my-4" />
        <p class="flex flex-wrap items-center justify-between gap-2 text-xs"><span class="font-semibold tabular-nums tracking-wide" data-testid="job-code-footer">{{ request.code || request.request_reference }}</span></p>
      </UiCard>
    </template>

    <template v-else>
      <JobTicket
        v-if="job?.ticket || jobCard?.ticket"
        class="mt-5"
        :ticket="job?.ticket ?? jobCard?.ticket ?? null"
        :title="jobTitle"
        :code="statusView.code"
        :counterpart="job?.next_step?.headline || jobCard?.owner?.label || ''"
        :amount="total ? formatKShTotal(total) : ''"
        :due-label="tracked?.due_at ? `Due ${stampLabel(tracked.due_at)}` : ''"
        :attention="job?.attention ?? jobCard?.attention ?? job?.ticket?.attention ?? jobCard?.ticket?.attention ?? null"
        :status="String(job?.status || '')"
        viewer-role="buyer"
        :completed="completed"
      />
      <AssignedManagerPanel
        class="mt-5"
        :manager="assignedManager"
        :escrow-protected="!completed"
      />
      <UiCard class="mt-5 p-5 md:p-8" data-testid="job-card">
        <!-- Batch 4 item 1: the shared status, owner and code (same words as the other desks). -->
        <JobStatusHeader :view="statusView" :title="jobTitle" :late="late">
          <template #code-actions>
            <button type="button" aria-label="Copy job code" class="rounded-lg border border-line p-1.5 hover:bg-paper-2" @click="copyCode">
              <Check v-if="copied" class="h-4 w-4 text-delivered" aria-hidden="true" />
              <Copy v-else class="h-4 w-4" aria-hidden="true" />
            </button>
          </template>
        </JobStatusHeader>
        <ReorderButton v-if="job?.status === 'completed'" class="mt-4" :job-id="job.id" />

        <div v-if="late && !completed" class="mt-4"><UiAlert>This job is running late. Your payment is protected.</UiAlert></div>
        <div v-if="disputed" class="mt-4"><UiAlert>Problem reported · Under review</UiAlert></div>
        <div v-if="needsArtwork" class="mt-4"><div class="rounded-xl border border-amber/40 bg-amber-soft p-3 text-sm text-ink">Your manager needs artwork before this job can move.</div></div>
        <div v-if="actionError" class="mt-4"><UiAlert>{{ actionError }}</UiAlert></div>

        <div v-if="receiptNote" class="mt-4 rounded-xl border border-delivered/30 bg-delivered-soft px-4 py-3 text-sm font-semibold" role="status" data-testid="receipt-done">{{ receiptNote }}</div>

        <!-- Batch 3 item 1: "I received it" with the handover code. Batch 4 item 5:
             it sits in the black next-step panel when the timeline has one. -->
        <div v-if="canConfirmReceipt && !receiptInPanel" class="mt-5 rounded-2xl bg-ink p-5 text-paper" data-testid="buyer-receipt">
          <p class="text-lg font-bold">Got your print?</p>
          <p class="mt-1 text-sm text-paper/70">Your job is on its way or has arrived. Confirm only when you have it in your hands.</p>
          <div class="mt-4"><HandoverCodeForm mode="receive" tone="dark" :busy="busy" :error="receiptError" @submit="confirmReceipt" /></div>
        </div>

        <!-- Batch 3 item 6: the 7-stage buyer timeline with recorded times -->
        <template v-if="tracked">
          <div class="mt-5 flex flex-wrap items-baseline justify-between gap-2">
            <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Your job, step by step</p>
            <p v-if="totalTaken !== null" class="text-sm" data-testid="buyer-total"><span class="text-ink-2">{{ completed ? 'Total time' : 'Time so far' }}</span> <strong class="tabular-nums">{{ formatMinutes(totalTaken) }}</strong></p>
          </div>
          <JobDetailTimeline
            class="mt-3"
            data-testid="buyer-timeline"
            :stages="buyerStages"
            :current-key="currentStageKey"
            :completed="completed"
            viewer-role="buyer"
            :note="canConfirmReceipt ? 'Action needed' : (tracked.stage_note || 'In progress')"
            :owner="tracked.is_late ? 'Running late' : (tracked.due_at ? `Due ${stampLabel(tracked.due_at)}` : '')"
            :active-title="tracked.stage_note || tracked.current_stage || ''"
          >
            <div class="flex flex-col gap-4" data-testid="next-step-panel">
              <div v-if="canConfirmReceipt && receiptInPanel" data-testid="buyer-receipt">
                <p class="text-lg font-bold">Got your print?</p>
                <p class="mt-1 text-sm text-paper/70">Your job is on its way or has arrived. Confirm only when you have it in your hands.</p>
                <div class="mt-4"><HandoverCodeForm mode="receive" tone="dark" :busy="busy" :error="receiptError" @submit="confirmReceipt" /></div>
              </div>
              <UiButton v-if="canPerform" tone="primary" :disabled="busy" @click="performNext">{{ busy ? 'Working…' : (workflow?.next_action?.label || 'Continue') }}</UiButton>
              <JobWorkspaceResources v-if="id" :job-id="id" viewer-role="buyer" :action-code="nextCode" @updated="load" />
            </div>
          </JobDetailTimeline>
        </template>
        <JobDetailTimeline
          v-else-if="workflow?.stages?.length"
          class="mt-5"
          :stages="workflow.stages"
          :current-key="workflow.current?.key || ''"
          :completed="completed"
          viewer-role="buyer"
          :note="workflow.current?.substate || (workflow.is_action_needed ? 'Action needed' : 'In progress')"
          :owner="workflow.owner?.label || jobCard?.owner?.label || 'Printy'"
          :active-title="workflow?.next_action?.label || job?.next_step?.headline || ''"
        >
          <div class="flex flex-col gap-4">
            <UiButton v-if="canPerform" tone="primary" :disabled="busy" @click="performNext">{{ busy ? 'Working…' : (workflow?.next_action?.label || 'Continue') }}</UiButton>
            <JobWorkspaceResources v-if="id" :job-id="id" viewer-role="buyer" :action-code="nextCode" @updated="load" />
          </div>
        </JobDetailTimeline>
        <div v-else class="relative mt-5 overflow-hidden rounded-2xl bg-ink p-5 text-paper md:p-6">
          <div class="relative">
            <p class="text-[11px] font-bold uppercase tracking-[0.22em] text-paper/60">Next step</p>
            <p class="mt-1 text-lg font-bold">{{ workflow?.next_action?.label || job?.next_step?.headline || 'Waiting for the next update' }}</p>
            <p class="mt-1 text-sm text-paper/70">{{ job?.next_step?.explanation || 'We will show the next action here.' }}</p>
          </div>
        </div>

        <!-- Price -->
        <section class="mt-5 rounded-2xl border border-line bg-card">
          <button type="button" class="flex w-full items-center justify-between gap-3 px-5 py-4 text-left" :aria-expanded="open.Price" @click="toggle('Price')">
            <span><span class="font-bold">Price</span><span class="ml-2 text-sm text-ink-2">{{ total ? formatKShTotal(total) : 'Not yet quoted' }}</span></span>
            <ChevronDown class="h-5 w-5 transition-transform" :class="open.Price && 'rotate-180'" aria-hidden="true" />
          </button>
          <div v-if="open.Price" class="border-t border-line px-5 py-4 text-sm">
            <div class="flex items-center justify-between"><span class="text-ink-2">Client total</span><span class="font-bold tabular-nums">{{ total ? formatKShTotal(total) : '—' }}</span></div>
            <div class="mt-1 flex items-center justify-between"><span class="text-ink-2">Payment</span><span class="font-semibold" data-testid="job-payment-label">{{ paymentLabel }}</span></div>
            <div v-if="jobDelivery" class="mt-1 flex items-center justify-between gap-3"><span class="text-ink-2">Deliver to</span><span class="text-right font-semibold" data-testid="job-deliver-to">{{ jobDelivery }}</span></div>
            <p class="mt-3 text-xs text-ink-2">Price is locked once you accept and pay. Any later date change needs your OK.</p>
          </div>
        </section>

        <!-- Artwork -->
        <section class="mt-3 rounded-2xl border border-line bg-card">
          <button type="button" class="flex w-full items-center justify-between gap-3 px-5 py-4 text-left" :aria-expanded="open.Artwork" @click="toggle('Artwork')">
            <span><span class="font-bold">Artwork</span><span class="ml-2 text-sm text-ink-2">{{ job?.artwork_status_label || 'No artwork yet' }}</span></span>
            <ChevronDown class="h-5 w-5 transition-transform" :class="open.Artwork && 'rotate-180'" aria-hidden="true" />
          </button>
          <div v-if="open.Artwork" class="border-t border-line px-5 py-4 text-sm">
            <div v-if="artworkConfirmation" class="rounded-xl border border-amber/40 bg-amber-soft p-4">
              <p class="font-bold">Your manager set up artwork. Confirm it is correct.</p>
              <p v-if="job?.artwork_confirmation?.note" class="mt-1 text-ink-2">{{ job.artwork_confirmation.note }}</p>
              <div class="mt-3 flex gap-2">
                <UiButton tone="primary" :disabled="busy" @click="respondArtwork(true)">Approve artwork</UiButton>
                <UiButton tone="outline" :disabled="busy" @click="respondArtwork(false)">Ask for a fix</UiButton>
              </div>
            </div>
            <div v-else class="flex flex-col gap-3">
              <p class="text-ink-2">Upload a print-ready PDF, AI, PNG or JPG (up to 50 MB).</p>
              <input type="file" accept=".pdf,.ai,.png,.jpg,.jpeg" class="text-sm" @change="file = ($event.target as HTMLInputElement).files?.[0] ?? null">
              <div><UiButton tone="outline" :disabled="busy || !file" @click="uploadArtwork"><Upload class="h-4 w-4" aria-hidden="true" /> Upload artwork</UiButton></div>
            </div>
            <div v-if="clientJobs.files.length" class="mt-4 flex flex-col gap-2">
              <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Files</p>
              <p v-for="item in clientJobs.files" :key="item.id" class="flex items-center gap-2 rounded-lg border border-line px-3 py-2">
                <FileText class="h-4 w-4 text-ink-3" aria-hidden="true" />
                <span class="truncate">{{ item.original_filename }}</span>
                <span class="ml-auto text-xs text-ink-2">{{ item.status }}</span>
              </p>
            </div>
          </div>
        </section>

        <!-- Payment -->
        <section class="mt-3 rounded-2xl border border-line bg-card">
          <button type="button" class="flex w-full items-center justify-between gap-3 px-5 py-4 text-left" :aria-expanded="open.Payment" @click="toggle('Payment')">
            <span><span class="font-bold">Payment</span><span class="ml-2 text-sm text-ink-2">{{ paymentLabel }}</span></span>
            <ChevronDown class="h-5 w-5 transition-transform" :class="open.Payment && 'rotate-180'" aria-hidden="true" />
          </button>
          <div v-if="open.Payment" class="border-t border-line px-5 py-4 text-sm">
            <p v-if="job?.payment_confirmed" class="font-semibold text-delivered">{{ completed ? 'Paid. This job is complete.' : 'Paid. Printy holds the money until you confirm delivery with the handover code.' }}</p>
            <div v-else-if="canPay" class="flex flex-col gap-3">
              <p class="text-ink-2">Pay with M-Pesa. Printy holds the money in escrow.</p>
              <label class="block">
                <span class="mb-1 block text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">M-Pesa phone</span>
                <input v-model="phone" type="tel" placeholder="07XX XXX XXX" class="h-11 w-full rounded-xl border border-line bg-card px-4 text-sm outline-none focus:border-role">
              </label>
              <div><UiButton tone="primary" :disabled="busy" @click="pay">{{ busy ? 'Starting…' : 'Pay with M-Pesa' }}</UiButton></div>
              <p v-if="mpesa.phase" class="text-xs" :class="mpesa.phase === 'error' ? 'text-red' : 'text-ink-2'">
                {{ mpesa.errorMessage || (mpesa.phase === 'paid' ? `Paid. Receipt ${mpesa.receipt}` : `Payment ${mpesa.phase}…`) }}
              </p>
            </div>
            <p v-else class="text-ink-2">Payment is not open yet. It opens when your manager sends the quote.</p>
            <div v-if="clientJobs.payments.length" class="mt-4 flex flex-col gap-2">
              <p v-for="payment in clientJobs.payments" :key="payment.id" class="flex items-center justify-between rounded-lg border border-line px-3 py-2">
                <span>{{ payment.payment_reference || payment.reference }}</span>
                <span class="font-semibold">{{ payment.payment_status }}</span>
              </p>
            </div>
          </div>
        </section>

        <!-- Stage timeline is rendered above as the main job card. -->

        <!-- People -->
        <section class="mt-3 rounded-2xl border border-line bg-card">
          <button type="button" class="flex w-full items-center justify-between gap-3 px-5 py-4 text-left" :aria-expanded="open.People" @click="toggle('People')">
            <span><span class="font-bold">People</span><span class="ml-2 text-sm text-ink-2">{{ jobCard?.manager?.name || 'Your team' }}</span></span>
            <ChevronDown class="h-5 w-5 transition-transform" :class="open.People && 'rotate-180'" aria-hidden="true" />
          </button>
          <div v-if="open.People" class="grid gap-3 border-t border-line px-5 py-4 text-sm sm:grid-cols-3">
            <div><p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Manager</p><p class="mt-1 font-semibold">{{ jobCard?.manager?.name || '—' }}</p></div>
            <div><p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Buyer</p><p class="mt-1 font-semibold">{{ jobCard?.client?.name || '—' }}</p></div>
            <div><p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Printer</p><p class="mt-1 font-semibold">{{ jobCard?.shop?.name || 'Managed by your manager' }}</p></div>
          </div>
        </section>
        <section class="mt-3 rounded-2xl border border-line bg-card">
          <button type="button" class="flex w-full items-center justify-between gap-3 px-5 py-4 text-left" :aria-expanded="open.Activity" @click="toggle('Activity')">
            <span><span class="font-bold">Activity</span><span class="ml-2 text-sm text-ink-2">{{ jobCard?.thread?.length || 0 }} events</span></span>
            <ChevronDown class="h-5 w-5 transition-transform" :class="open.Activity && 'rotate-180'" aria-hidden="true" />
          </button>
          <div v-if="open.Activity" class="border-t border-line px-5 py-4 text-sm">
            <ol v-if="thread.length" class="flex flex-col gap-2">
              <li v-for="item in thread" :key="item.id" class="rounded-xl border border-line px-3 py-2">
                <p class="font-semibold">{{ item.title }}</p>
                <p v-if="item.body" class="text-ink-2">{{ item.body }}</p>
                <p class="mt-1 text-xs text-ink-2">{{ item.actor?.name || 'Printy' }} · {{ dateLabel(item.at) }}</p>
              </li>
            </ol>
            <p v-else class="text-ink-2">No events yet.</p>
          </div>
        </section>

        <OrderActivityTimeline v-if="id" class="mt-3" :order-id="id" />

        <!-- Problem -->
        <section class="mt-3 rounded-2xl border border-line bg-card">
          <button type="button" class="flex w-full items-center justify-between gap-3 px-5 py-4 text-left" :aria-expanded="open.Problem" @click="toggle('Problem')">
            <span><span class="font-bold">Raise a problem</span><span class="ml-2 text-sm text-ink-2">{{ disputed ? 'Under review' : 'Something wrong?' }}</span></span>
            <ChevronDown class="h-5 w-5 transition-transform" :class="open.Problem && 'rotate-180'" aria-hidden="true" />
          </button>
          <div v-if="open.Problem" class="border-t border-line px-5 py-4 text-sm text-ink-2">
            <!-- TODO: no client-facing dispute-create endpoint is wired yet. -->
            <p>If something is wrong with this job, contact Printy support and we will open a review. Your payment stays protected in escrow.</p>
          </div>
        </section>

        <div class="ticket-divider my-4" />
        <p class="flex flex-wrap items-center justify-between gap-2 text-xs"><span class="text-ink-2">Job code</span><NuxtLink :to="trackHref(statusView.code)" class="font-semibold tabular-nums tracking-wide underline-offset-2 hover:underline" data-testid="job-code-footer">{{ statusView.code }}</NuxtLink></p>
      </UiCard>
    </template>
  </div>
</template>
