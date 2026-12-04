<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Check, ChevronDown, Copy, FileText, Upload } from 'lucide-vue-next'
import UiAlert from '~/components/UiAlert.vue'
import UiButton from '~/components/UiButton.vue'
import UiCard from '~/components/UiCard.vue'
import JobDetailTimeline from '~/components/design/job/JobDetailTimeline.vue'
import JobWorkspaceResources from '~/components/workbench/JobWorkspaceResources.vue'
import { useApi } from '~/composables/useApi'
import { getApiErrorMessage } from '~/shared/api'
import { API } from '~/shared/api-paths'
import { isPerformableAction, performJobAction } from '~/shared/job-actions'
import { BREADCRUMB_LEAF_KEY } from '~/shared/breadcrumbs'
import { buildJobView } from '~/shared/job-view'
import { orderSpeedOptions, paymentStatusCopy, quotePaymentGate, speedSurchargeLabel } from '~/shared/quote-flow'
import type { JobCardEnvelope, JobCardJob } from '~/shared/job-card'
import type { ClientJobRecord, ClientQuoteResponse, QuoteRequestSummary } from '~/shared/types'
import { useClientJobsStore } from '~/stores/client-jobs'
import { useClientResponsesStore } from '~/stores/responses'
import { useMpesaStore } from '~/stores/mpesa'
import { formatKSh } from '~/utils/money'

definePageMeta({ layout: 'buyer', middleware: 'proto-role', breadcrumb: 'Orders' })
useHead({ title: 'Job card' })

const route = useRoute()
const { api } = useApi()
const clientJobs = useClientJobsStore()
const responses = useClientResponsesStore()
const mpesa = useMpesaStore()

const id = computed(() => {
  const raw = route.params.slug
  const value = Array.isArray(raw) ? raw[0] : raw
  return /^\d+$/.test(String(value ?? '')) ? Number(value) : null
})
const mode = computed(() => String(route.query.type || '') === 'request' ? 'request' : 'job')

const card = ref<JobCardEnvelope | null>(null)
const job = ref<ClientJobRecord | null>(null)
const request = ref<QuoteRequestSummary | null>(null)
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
const accepting = ref(false)
const acknowledging = ref(false)
const artworkBusy = ref(false)
const payStarting = ref(false)
const acceptedPaymentId = ref<number | null>(null)
const artworkError = ref('')
const artworkNote = ref('')
const open = ref<Record<string, boolean>>({ Price: true, Artwork: true, Payment: true })

const activeResponse = computed<ClientQuoteResponse | null>(() => {
  const latest = request.value?.latest_response
  const latestId = latest?.id
  const found = responses.items.find(item => item.id === latestId)
    ?? responses.items.find(item => item.request_id === request.value?.id)
  if (found) return found
  if (!latest?.id) return null
  // The responses list can fail independently of the request detail. The
  // latest response is still enough to accept and pay; only the revision flags
  // are missing, and those are false in that fallback.
  return {
    id: latest.id,
    request_id: request.value?.id ?? 0,
    price: latest.total === null || latest.total === undefined ? null : String(latest.total),
    currency: 'KES',
    turnaround_days: latest.turnaround_days ?? null,
    turnaround_hours: latest.turnaround_hours ?? null,
    status: latest.status,
    latest_message: '',
    unread_count: 0,
    payment: null,
    per_piece: latest.per_piece ?? null,
    spec_summary: request.value?.spec_summary ?? [],
    delivery: request.value?.delivery ?? null,
    ready_text: latest.human_ready_text || latest.turnaround_label || '',
    holder: request.value?.holder || '',
    price_updated: false,
    date_updated: false,
    due_date: latest.estimated_ready_at ?? null,
    speed: latest.speed ?? null,
    speed_options: latest.speed_options ?? [],
    created_at: latest.created_at,
    updated_at: latest.sent_at || latest.created_at,
  }
})
const speedOptions = computed(() => orderSpeedOptions(request.value?.latest_response?.speed_options))
const selectedSpeedKey = computed(() => request.value?.latest_response?.speed?.key || '')
const canChooseSpeed = computed(() => (
  Boolean(request.value?.latest_response)
  && ['sent', 'revised', 'modified'].includes(String(request.value?.latest_response?.status || ''))
))
const paymentGate = computed(() => quotePaymentGate({
  request: request.value,
  response: activeResponse.value,
  paymentPhase: mpesa.phase,
  receipt: mpesa.receipt,
}))
const paymentCopy = computed(() => paymentStatusCopy({
  phase: mpesa.phase,
  resultDesc: mpesa.resultDesc,
  errorMessage: mpesa.errorMessage,
  receipt: mpesa.receipt,
  seconds: mpesa.seconds,
}))
const paymentRetryId = computed(() => {
  const payment = activeResponse.value?.payment
  if (!payment) return acceptedPaymentId.value
  const status = String(payment.status || '').toLowerCase()
  return ['pending', 'initiated', 'confirmation_pending', 'processing'].includes(status) ? payment.id : null
})
const requestArtwork = computed(() => request.value?.artwork ?? null)
const artworkApproved = computed(() => Boolean(requestArtwork.value?.approved))
const artworkFiles = computed(() => requestArtwork.value?.files ?? [])

const jobCard = computed<JobCardJob | null>(() => card.value?.jobs?.[0] ?? null)
const workflow = computed(() => jobCard.value?.workflow ?? null)
const view = computed(() => buildJobView({ card: jobCard.value, job: job.value, viewer: 'buyer' }))
const thread = computed(() => [...(jobCard.value?.thread ?? [])].slice(-8).reverse())
const late = computed(() => view.value.late)
const completed = computed(() => view.value.completed)
const disputed = computed(() => view.value.disputed)
const needsArtwork = computed(() => Boolean(job.value?.artwork_required && job.value?.artwork_missing))
const artworkConfirmation = computed(() => job.value?.artwork_confirmation?.state === 'requested')
const nextCode = computed(() => view.value.nextActionCode)
const canPerform = computed(() => Boolean(view.value.isActionNeeded && isPerformableAction(nextCode.value)))
const total = computed(() => job.value?.pricing?.client_total || '')
const paymentStatus = computed(() => String(job.value?.payment_status || ''))
const canPay = computed(() => !completed.value && !job.value?.payment_confirmed && ['awaiting_payment', 'payment_pending', ''].includes(paymentStatus.value))
const breadcrumbLeaf = useState<string | null>(BREADCRUMB_LEAF_KEY, () => null)

watch(
  () => [mode.value, view.value.code, request.value?.code, request.value?.request_reference] as const,
  () => {
    breadcrumbLeaf.value = mode.value === 'request'
      ? String(request.value?.code || request.value?.request_reference || '')
      : view.value.code
  },
  { immediate: true },
)
onBeforeUnmount(() => { breadcrumbLeaf.value = null })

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
    await navigator.clipboard.writeText(view.value.code)
    copied.value = true
    setTimeout(() => { copied.value = false }, 2000)
  } catch { /* clipboard unavailable */ }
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
  try {
    if (mode.value === 'request') {
      request.value = await api<QuoteRequestSummary>(API.client.request(id.value))
      await responses.fetch()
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
  } catch (caught) {
    error.value = getApiErrorMessage(caught, "We couldn't load this job card.")
  } finally {
    loading.value = false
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
  if (!response?.id || !key || speedBusy.value || paymentGate.value.accepted) return
  speedBusy.value = key
  speedError.value = ''
  try {
    await api(API.client.responseSpeed(response.id), {
      method: 'POST',
      body: { speed_tier: key },
    })
    await load()
  } catch (caught) {
    speedError.value = getApiErrorMessage(caught, 'We could not change the speed.')
  } finally {
    speedBusy.value = ''
  }
}

async function acknowledgePrice() {
  const response = activeResponse.value
  if (!response?.id || acknowledging.value) return
  acknowledging.value = true
  actionError.value = ''
  try {
    await responses.acknowledge(response)
    await load()
  } catch (caught) {
    actionError.value = getApiErrorMessage(caught, 'We could not save that acknowledgement.')
  } finally {
    acknowledging.value = false
  }
}

async function acknowledgeDate() {
  const response = activeResponse.value
  if (!response?.id || acknowledging.value) return
  acknowledging.value = true
  actionError.value = ''
  try {
    await responses.acknowledgeDate(response)
    await load()
  } catch (caught) {
    actionError.value = getApiErrorMessage(caught, 'We could not save that date acknowledgement.')
  } finally {
    acknowledging.value = false
  }
}

async function acceptQuote() {
  const response = activeResponse.value
  if (!response?.id || accepting.value || !paymentGate.value.canAccept) return
  accepting.value = true
  actionError.value = ''
  try {
    const result = await api<{ payment_id?: number; payment_status?: string; status?: string }>(
      API.client.responseAccept(response.id),
      { method: 'POST' },
    )
    acceptedPaymentId.value = result.payment_id ?? null
    await load()
  } catch (caught) {
    actionError.value = getApiErrorMessage(caught, 'We could not accept that quote.')
  } finally {
    accepting.value = false
  }
}

async function uploadQuoteArtwork() {
  if (!id.value || !file.value || artworkBusy.value) return
  artworkBusy.value = true
  artworkError.value = ''
  try {
    const form = new FormData()
    form.append('file', file.value)
    await api(API.quoteRequests.attachments(id.value), { method: 'POST', body: form })
    file.value = null
    artworkNote.value = 'Artwork uploaded. Your manager will review it before payment.'
    await load()
  } catch (caught) {
    artworkError.value = getApiErrorMessage(caught, 'We could not upload that artwork.')
  } finally {
    artworkBusy.value = false
  }
}

async function claimArtworkWithManager() {
  if (!id.value || artworkBusy.value) return
  artworkBusy.value = true
  artworkError.value = ''
  try {
    await api(API.quoteRequests.artwork(id.value), {
      method: 'POST',
      body: { state: 'with_manager', message: artworkNote.value.trim() },
    })
    artworkNote.value = 'Your manager will confirm the artwork before payment.'
    await load()
  } catch (caught) {
    artworkError.value = getApiErrorMessage(caught, 'We could not save the artwork note.')
  } finally {
    artworkBusy.value = false
  }
}

async function pay() {
  const response = activeResponse.value
  if (!response?.id) {
    actionError.value = 'Accept the quote before paying.'
    return
  }
  if (!paymentGate.value.canPay) {
    actionError.value = paymentGate.value.reason || 'Payment is not open yet.'
    return
  }
  if (!phone.value.trim()) {
    actionError.value = 'Enter the M-Pesa phone number to pay from.'
    return
  }
  if (payStarting.value || mpesa.phase === 'pending' || mpesa.phase === 'initiated') return
  payStarting.value = true
  actionError.value = ''
  try {
    await mpesa.initiate(phone.value.trim(), 0, {
      quoteId: response.id,
      paymentId: paymentRetryId.value,
    })
    if (mpesa.phase !== 'error') {
      mpesa.startTicker()
      mpesa.startPolling()
    }
  } catch (caught) {
    actionError.value = getApiErrorMessage(caught, 'We could not start the M-Pesa payment.')
  } finally {
    payStarting.value = false
  }
}

onMounted(load)
</script>

<template>
  <div>
    <NuxtLink to="/app/buyer" class="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-[0.18em] text-ink-2 hover:text-role">← Back to orders</NuxtLink>

    <div v-if="loading" class="mt-5 flex flex-col gap-3">
      <div class="h-32 animate-pulse rounded-3xl border border-line bg-card" />
      <div class="h-20 animate-pulse rounded-2xl border border-line bg-card" />
    </div>

    <UiAlert v-else-if="error" class="mt-5">{{ error }}</UiAlert>

    <template v-else-if="mode === 'request' && request">
      <UiCard class="mt-5 p-5 md:p-8">
        <p class="eyebrow">Quote request</p>
        <h1 class="mt-1 break-words text-2xl font-bold tracking-tight md:text-3xl">{{ requestTitle }}</h1>
        <div class="mt-2 flex flex-wrap items-center gap-2">
          <span class="rounded-full bg-role-soft px-3 py-1 text-xs font-bold text-role-deep">{{ request.status_label || request.status }}</span>
          <span class="inline-block max-w-full break-all text-sm font-bold tabular-nums tracking-wide">{{ request.code || request.request_reference }}</span>
        </div>

        <div v-if="paymentGate.needsPriceAcknowledgement" class="mt-4 rounded-2xl border border-amber/50 bg-amber-soft p-4 text-sm">
          <p class="font-bold">Your manager updated the price.</p>
          <p class="mt-1 text-ink-2">
            <template v-if="activeResponse?.price_updated_old_total && activeResponse?.price_updated_new_total">
              {{ formatKSh(activeResponse.price_updated_old_total) }} → {{ formatKSh(activeResponse.price_updated_new_total) }}
            </template>
            <template v-else>Review the new total before you accept or pay.</template>
          </p>
          <UiButton class="mt-3" tone="outline" :disabled="acknowledging" @click="acknowledgePrice">{{ acknowledging ? 'Saving…' : "I've seen the new price" }}</UiButton>
        </div>

        <div v-if="paymentGate.needsDateAcknowledgement" class="mt-4 rounded-2xl border border-amber/50 bg-amber-soft p-4 text-sm">
          <p class="font-bold">Your manager updated the ready date.</p>
          <p class="mt-1 text-ink-2">Review the new date before you accept or pay.</p>
          <UiButton class="mt-3" tone="outline" :disabled="acknowledging" @click="acknowledgeDate">{{ acknowledging ? 'Saving…' : "I've seen the new date" }}</UiButton>
        </div>

        <div class="mt-5 grid gap-3 sm:grid-cols-2">
          <div class="rounded-2xl border border-line bg-card p-4">
            <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Manager</p>
            <p class="mt-1 font-bold">{{ request.assigned_manager?.display_name || 'Printy will assign one' }}</p>
          </div>
          <div class="rounded-2xl border border-line bg-card p-4">
            <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Latest price</p>
            <p class="mt-1 text-xl font-bold tabular-nums">{{ request.latest_response?.total != null ? formatKSh(request.latest_response.total) : 'Awaiting quote' }}</p>
            <p v-if="request.latest_response?.status_label" class="text-xs text-ink-2">{{ request.latest_response.status_label }}</p>
            <p v-if="request.latest_response?.speed?.label" class="text-xs text-ink-2">Speed: {{ request.latest_response.speed.label }} · {{ request.latest_response.speed.ready_label || 'Ready time confirmed by your manager' }}</p>
          </div>
        </div>

        <div class="mt-5 flex flex-col gap-3">
          <div v-for="row in request.spec_summary || []" :key="row.title" class="rounded-2xl border border-line bg-paper-2/40 p-4">
            <p class="font-bold">{{ row.product_name }}</p>
            <p class="mt-1 text-sm text-ink-2">{{ row.spec_text }}</p>
            <p class="mt-1 text-sm tabular-nums">{{ row.quantity.toLocaleString('en-KE') }} pieces · {{ row.sides }} · {{ row.color_mode }}</p>
          </div>
        </div>

        <div v-if="request.delivery?.address || request.delivery_address" class="mt-3 rounded-2xl border border-line bg-card p-4">
          <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Deliver to</p>
          <p class="mt-1 break-words text-sm">{{ request.delivery?.address || request.delivery_address }}</p>
          <p v-if="request.delivery?.preference" class="mt-1 text-xs text-ink-2">{{ request.delivery.preference }}</p>
        </div>

        <div v-if="canChooseSpeed && speedOptions.length" class="mt-3 rounded-2xl border border-line bg-card p-4">
          <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Choose your speed</p>
          <p class="mt-1 text-sm text-ink-2">Every price includes your manager's margin. The price always comes from Printy.</p>
          <div class="mt-3 grid gap-2 sm:grid-cols-3">
            <button
              v-for="option in speedOptions"
              :key="option.key"
              type="button"
              class="min-w-0 rounded-2xl border p-4 text-left transition"
              :class="selectedSpeedKey === option.key ? 'border-role bg-role-soft' : 'border-line bg-paper-2/30 hover:border-role/40'"
              :disabled="Boolean(speedBusy)"
              @click="chooseSpeed(option.key)"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="font-bold">{{ option.label }}</p>
                <span class="rounded-full bg-card px-2 py-0.5 text-[11px] font-bold text-ink-2">{{ speedSurchargeLabel(option) }}</span>
              </div>
              <p class="mt-1 text-sm text-ink-2">{{ option.ready_label || (option.turnaround_hours ? `${option.turnaround_hours} hours` : 'Ready time confirmed by your manager') }}</p>
              <p class="mt-3 text-lg font-bold tabular-nums">{{ formatKSh(option.price) }}</p>
              <p class="text-[11px] font-semibold" :class="selectedSpeedKey === option.key ? 'text-role-deep' : 'text-ink-3'">
                {{ speedBusy === option.key ? 'Updating…' : selectedSpeedKey === option.key ? 'Selected' : 'Choose this speed' }}
              </p>
            </button>
          </div>
          <p v-if="speedError" class="mt-3 text-sm text-red">{{ speedError }}</p>
        </div>

        <div class="mt-4 rounded-2xl border border-line bg-card p-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Artwork</p>
            <span class="rounded-full px-2.5 py-1 text-[11px] font-bold" :class="artworkApproved ? 'bg-mint text-brand-deep' : requestArtwork?.payment_block_reason ? 'bg-amber-soft text-ink' : 'bg-paper-3 text-ink-2'">
              {{ artworkApproved ? 'Approved' : requestArtwork?.state === 'with_manager' ? 'Manager has it' : requestArtwork?.state === 'uploaded' ? 'Waiting for manager' : 'Not added yet' }}
            </span>
          </div>
          <p v-if="requestArtwork?.payment_block_reason" class="mt-2 text-sm" :class="paymentGate.waitingForManager ? 'text-ink-2' : 'text-amber-deep'">{{ requestArtwork.payment_block_reason }}</p>
          <p v-else-if="artworkApproved" class="mt-2 text-sm text-brand-deep">The manager approved the current artwork. Payment is unlocked.</p>
          <p v-else class="mt-2 text-sm text-ink-2">Add artwork or tell your manager you already gave it to them. Payment opens after the manager approves it.</p>

          <div v-if="artworkFiles.length" class="mt-3 flex flex-col gap-2">
            <p v-for="item in artworkFiles" :key="item.id" class="flex min-w-0 items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm">
              <FileText class="h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
              <span class="truncate">{{ item.name }}</span>
            </p>
          </div>

          <div v-if="!artworkApproved" class="mt-3 flex flex-col gap-3">
            <input type="file" accept=".pdf,.ai,.png,.jpg,.jpeg" class="max-w-full text-sm" :disabled="artworkBusy" @change="file = ($event.target as HTMLInputElement).files?.[0] ?? null">
            <div class="flex flex-wrap gap-2">
              <UiButton tone="outline" :disabled="artworkBusy || !file" @click="uploadQuoteArtwork"><Upload class="h-4 w-4" aria-hidden="true" /> {{ artworkBusy ? 'Uploading…' : 'Upload artwork' }}</UiButton>
              <UiButton tone="ghost" :disabled="artworkBusy" @click="claimArtworkWithManager">My manager already has the artwork</UiButton>
            </div>
          </div>
          <p v-if="artworkError" class="mt-2 text-sm text-red">{{ artworkError }}</p>
          <p v-else-if="artworkNote" class="mt-2 text-sm text-ink-2">{{ artworkNote }}</p>
        </div>

        <div v-if="request.latest_response && !paymentGate.accepted" class="mt-4 rounded-2xl border border-role/30 bg-role-soft/40 p-4">
          <p class="font-bold">Review and accept the quote</p>
          <p class="mt-1 text-sm text-ink-2">{{ paymentGate.reason }}</p>
          <UiButton class="mt-3" tone="primary" :disabled="!paymentGate.canAccept || accepting" @click="acceptQuote">
            {{ accepting ? 'Accepting…' : 'Accept quote' }}
          </UiButton>
        </div>

        <div v-if="paymentGate.accepted" class="mt-4 rounded-2xl border border-line bg-card p-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="font-bold">{{ paymentGate.paid ? 'Paid' : 'Accepted' }}</p>
            <span class="rounded-full px-2.5 py-1 text-[11px] font-bold" :class="paymentGate.paid ? 'bg-mint text-brand-deep' : paymentGate.canPay ? 'bg-role-soft text-role-deep' : 'bg-amber-soft text-ink'">{{ paymentGate.paid ? 'Paid' : paymentGate.waitingForManager ? 'Waiting on manager' : paymentGate.needsArtwork ? 'Artwork needed' : paymentGate.canPay ? 'Ready for payment' : 'Payment locked' }}</span>
          </div>

          <p v-if="paymentGate.paid" class="mt-2 text-sm text-ink-2">
            Printy holds the money in escrow. {{ mpesa.receipt ? `Receipt ${mpesa.receipt}.` : '' }}
          </p>
          <template v-else>
            <p class="mt-1 text-sm" :class="paymentGate.canPay ? 'text-ink-2' : 'text-amber-deep'">{{ paymentGate.reason || 'Add your M-Pesa number to pay.' }}</p>
            <div v-if="paymentGate.waitingForManager" class="mt-2 rounded-xl bg-amber-soft p-3 text-sm text-ink">Your payment is waiting on the manager to approve the current artwork.</div>
            <label class="mt-3 block">
              <span class="mb-1 block text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">M-Pesa phone</span>
              <input v-model="phone" type="tel" placeholder="07XX XXX XXX" autocomplete="tel" class="h-11 w-full rounded-xl border border-line bg-card px-4 text-sm outline-none focus:border-role">
            </label>
            <UiButton class="mt-3" tone="primary" :disabled="!paymentGate.canPay || payStarting || mpesa.phase === 'initiated' || mpesa.phase === 'pending'" @click="pay">
              {{ payStarting ? 'Starting…' : paymentGate.paid ? 'Paid' : 'Pay with M-Pesa' }}
            </UiButton>
            <div v-if="paymentCopy" role="status" class="mt-3 rounded-xl border p-3 text-sm" :class="paymentCopy.tone === 'success' ? 'border-delivered/30 bg-mint text-brand-deep' : paymentCopy.tone === 'error' ? 'border-red/30 bg-red-soft text-red' : paymentCopy.tone === 'warning' ? 'border-amber/40 bg-amber-soft text-ink' : 'border-line bg-paper-2 text-ink-2'">
              <p class="font-bold">{{ paymentCopy.title }}</p>
              <p class="mt-0.5">{{ paymentCopy.detail }}</p>
            </div>
          </template>
        </div>

        <p v-if="!request.latest_response" class="mt-4 rounded-2xl border border-dashed border-line-strong bg-paper-2/40 p-4 text-sm text-ink-2">
          Your manager is preparing one clear price. It will appear here for you to accept and pay.
        </p>

        <UiAlert v-if="actionError" class="mt-4">{{ actionError }}</UiAlert>
        <p class="mt-5 text-xs text-ink-2">Updated {{ dateLabel(request.updated_at) }}</p>
      </UiCard>
    </template>

    <template v-else>
      <UiCard class="mt-5 p-5 md:p-8">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p class="eyebrow">Job card</p>
            <h1 class="mt-1 text-2xl font-bold tracking-tight md:text-3xl">{{ job?.title || jobCard?.title || 'Print job' }}</h1>
            <div class="mt-2 flex flex-wrap items-center gap-2">
              <span class="rounded-full px-3 py-1 text-xs font-bold" :class="late ? 'bg-red-soft text-red' : completed ? 'bg-paper-3 text-ink-2' : 'bg-role-soft text-role-deep'">
                {{ view.statusLabel }}
              </span>
              <span class="min-w-0 truncate text-sm font-bold tabular-nums tracking-wide">{{ view.code }}</span>
              <button type="button" aria-label="Copy job code" class="rounded-lg border border-line p-1.5 hover:bg-paper-2" @click="copyCode">
                <Check v-if="copied" class="h-4 w-4 text-delivered" aria-hidden="true" />
                <Copy v-else class="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div class="text-right">
            <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Ball is with</p>
            <div class="mt-1"><span class="rounded-full border border-line bg-card px-3 py-1.5 text-xs font-semibold">{{ view.ownerLabel }}</span></div>
          </div>
        </div>

        <div v-if="jobCard?.delivery?.address" class="mt-4 rounded-xl border border-line bg-paper-2/50 px-4 py-3 text-sm">
          <span class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Deliver to</span>
          <span class="ml-2 break-words">{{ jobCard.delivery.address }}</span>
        </div>

        <div v-if="late" class="mt-4"><UiAlert>This job is running late. Your payment is protected.</UiAlert></div>
        <div v-if="disputed" class="mt-4"><UiAlert>Problem reported · Under review</UiAlert></div>
        <div v-if="needsArtwork" class="mt-4"><div class="rounded-xl border border-amber/40 bg-amber-soft p-3 text-sm text-ink">Your manager needs artwork before this job can move.</div></div>
        <div v-if="actionError" class="mt-4"><UiAlert>{{ actionError }}</UiAlert></div>

        <JobDetailTimeline
          v-if="view.stages.length"
          class="mt-5"
          :stages="view.stages"
          :current-key="view.currentStageKey || ''"
          :completed="completed"
          viewer-role="buyer"
          :note="workflow?.current?.substate || (view.isActionNeeded ? 'Action needed' : 'In progress')"
          :owner="view.ownerLabel"
          :active-title="view.nextActionLabel"
        >
          <div class="flex flex-col gap-4">
            <UiButton v-if="canPerform" tone="primary" :disabled="busy" @click="performNext">{{ busy ? 'Working…' : (view.nextActionLabel || 'Continue') }}</UiButton>
            <JobWorkspaceResources v-if="id" :job-id="id" viewer-role="buyer" :action-code="nextCode" @updated="load" />
          </div>
        </JobDetailTimeline>
        <div v-else class="relative mt-5 overflow-hidden rounded-2xl bg-ink p-5 text-paper md:p-6">
          <div class="relative">
            <p class="text-[11px] font-bold uppercase tracking-[0.22em] text-paper/60">Next step</p>
            <p class="mt-1 text-lg font-bold">{{ view.nextActionLabel || 'Waiting for the next update' }}</p>
            <p class="mt-1 text-sm text-paper/70">{{ job?.next_step?.explanation || 'We will show the next action here.' }}</p>
          </div>
        </div>

        <!-- Price -->
        <section class="mt-5 rounded-2xl border border-line bg-card">
          <button type="button" class="flex w-full items-center justify-between gap-3 px-5 py-4 text-left" :aria-expanded="open.Price" @click="toggle('Price')">
            <span><span class="font-bold">Price</span><span class="ml-2 text-sm text-ink-2">{{ total ? formatKSh(total) : 'Not yet quoted' }}</span></span>
            <ChevronDown class="h-5 w-5 transition-transform" :class="open.Price && 'rotate-180'" aria-hidden="true" />
          </button>
          <div v-if="open.Price" class="border-t border-line px-5 py-4 text-sm">
            <div class="flex items-center justify-between"><span class="text-ink-2">Client total</span><span class="font-bold tabular-nums">{{ total ? formatKSh(total) : '—' }}</span></div>
            <div class="mt-1 flex items-center justify-between"><span class="text-ink-2">Payment</span><span class="font-semibold">{{ job?.payment_confirmed ? 'Paid · held in escrow' : paymentStatus || 'Not paid' }}</span></div>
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
            <span><span class="font-bold">Payment</span><span class="ml-2 text-sm text-ink-2">{{ job?.payment_confirmed ? 'Held in escrow' : paymentStatus || 'Not paid' }}</span></span>
            <ChevronDown class="h-5 w-5 transition-transform" :class="open.Payment && 'rotate-180'" aria-hidden="true" />
          </button>
          <div v-if="open.Payment" class="border-t border-line px-5 py-4 text-sm">
            <p v-if="job?.payment_confirmed" class="font-semibold text-delivered">Paid. Printy holds the money until you confirm delivery.</p>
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

        <!-- Activity -->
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

        <div class="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-xs text-ink-2">
          <span>Job code</span>
          <span class="min-w-0 break-all font-bold tabular-nums text-ink">{{ view.code }}</span>
        </div>
      </UiCard>
    </template>
  </div>
</template>
