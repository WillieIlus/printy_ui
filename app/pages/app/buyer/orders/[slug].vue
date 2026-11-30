<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Check, ChevronDown, Copy, FileText, Upload } from 'lucide-vue-next'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import DesignCard from '~/components/design/Card.vue'
import DesignOwnerChip from '~/components/design/OwnerChip.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import DesignStatusPill from '~/components/design/StatusPill.vue'
import { useApi } from '~/composables/useApi'
import { getApiErrorMessage } from '~/shared/api'
import { API } from '~/shared/api-paths'
import { isPerformableAction, performJobAction } from '~/shared/job-actions'
import type { JobCardEnvelope, JobCardJob } from '~/shared/job-card'
import type { ClientJobRecord, QuoteRequestSummary } from '~/shared/types'
import { useClientJobsStore } from '~/stores/client-jobs'
import { useMpesaStore } from '~/stores/mpesa'
import { formatKSh } from '~/utils/money'

definePageMeta({ layout: 'buyer', middleware: 'proto-role' })
useHead({ title: 'Job card' })

const route = useRoute()
const { api } = useApi()
const clientJobs = useClientJobsStore()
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
const loading = ref(true)
const error = ref('')
const actionError = ref('')
const busy = ref(false)
const copied = ref(false)
const file = ref<File | null>(null)
const phone = ref('')
const open = ref<Record<string, boolean>>({ Price: true })

const jobCard = computed<JobCardJob | null>(() => card.value?.jobs?.[0] ?? null)
const workflow = computed(() => jobCard.value?.workflow ?? null)
const stages = computed(() => workflow.value?.stages ?? [])
const thread = computed(() => [...(jobCard.value?.thread ?? [])].slice(-8).reverse())
const late = computed(() => Boolean(job.value?.timing?.is_late || workflow.value?.is_late))
const completed = computed(() => Boolean(workflow.value?.completed) || ['completed', 'delivered'].includes(String(job.value?.status || '').toLowerCase()))
const disputed = computed(() => Boolean(workflow.value?.disputed))
const needsArtwork = computed(() => Boolean(job.value?.artwork_required && job.value?.artwork_missing))
const artworkConfirmation = computed(() => job.value?.artwork_confirmation?.state === 'requested')
const nextCode = computed(() => workflow.value?.next_action?.code || jobCard.value?.next_action?.code || '')
const canPerform = computed(() => Boolean(workflow.value?.is_action_needed && isPerformableAction(nextCode.value)))
const total = computed(() => job.value?.pricing?.client_total || '')
const paymentStatus = computed(() => String(job.value?.payment_status || ''))
const canPay = computed(() => !completed.value && !job.value?.payment_confirmed && ['awaiting_payment', 'payment_pending', ''].includes(paymentStatus.value))

function jobCode(): string {
  return job.value?.code || jobCard.value?.code || job.value?.job_reference || job.value?.reference || '—'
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
      request.value = await api<QuoteRequestSummary>(API.quoteRequests.detail(id.value))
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

onMounted(load)
</script>

<template>
  <div>
    <NuxtLink to="/app/buyer" class="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-[0.18em] text-ink-2 hover:text-role">← Back to orders</NuxtLink>

    <div v-if="loading" class="mt-5 flex flex-col gap-3">
      <div class="h-32 animate-pulse rounded-3xl border border-line bg-card" />
      <div class="h-20 animate-pulse rounded-2xl border border-line bg-card" />
    </div>

    <DesignAlert v-else-if="error" kind="error" class="mt-5">{{ error }}</DesignAlert>

    <template v-else-if="mode === 'request' && request">
      <DesignCard crop class="relative mt-5 rounded-3xl p-5 md:p-8">
        <DesignSectionLabel>Quote request</DesignSectionLabel>
        <h1 class="mt-1 text-2xl font-bold tracking-tight md:text-3xl">{{ request.spec_summary?.[0]?.product_name || 'Your quote request' }}</h1>
        <div class="mt-2 flex flex-wrap items-center gap-2">
          <DesignStatusPill kind="role" icon="gauge">{{ request.status_label || request.status }}</DesignStatusPill>
          <span class="text-sm font-bold tabular-nums tracking-wide">{{ request.code || request.request_reference }}</span>
        </div>
        <p class="mt-3 text-sm text-ink-2">Your manager is preparing one clear price. You review and accept it before anything is printed.</p>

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
            <p class="mt-1 font-bold">{{ request.assigned_manager?.display_name || 'Printy will assign one' }}</p>
          </div>
          <div class="rounded-2xl border border-line bg-card p-4">
            <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Latest price</p>
            <p class="mt-1 text-xl font-bold tabular-nums">{{ request.latest_response?.total != null ? formatKSh(request.latest_response.total) : 'Awaiting quote' }}</p>
            <p v-if="request.latest_response?.status_label" class="text-xs text-ink-2">{{ request.latest_response.status_label }}</p>
          </div>
        </div>

        <div v-if="request.delivery" class="mt-3 rounded-2xl border border-line bg-card p-4">
          <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Delivery</p>
          <p class="mt-1 text-sm">{{ request.delivery.address }}</p>
        </div>

        <!-- TODO: quote-response accept/acknowledge actions use the client response
             endpoints (API.client.responseAccept etc.) once a response id is exposed here. -->
        <p class="mt-5 text-xs text-ink-2">Updated {{ dateLabel(request.updated_at) }}</p>
      </DesignCard>
    </template>

    <template v-else>
      <DesignCard crop class="relative mt-5 rounded-3xl p-5 md:p-8">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <DesignSectionLabel>Job card</DesignSectionLabel>
            <h1 class="mt-1 text-2xl font-bold tracking-tight md:text-3xl">{{ job?.title || jobCard?.title || 'Print job' }}</h1>
            <div class="mt-2 flex flex-wrap items-center gap-2">
              <DesignStatusPill :kind="late ? 'red' : completed ? 'gray' : 'role'" :icon="late ? 'warn' : completed ? 'check' : 'gauge'">
                {{ late ? 'Running late' : completed ? 'Completed' : job?.timing?.stage_label || workflow?.current?.label || job?.status }}
              </DesignStatusPill>
              <span class="text-sm font-bold tabular-nums tracking-wide">{{ jobCode() }}</span>
              <button type="button" aria-label="Copy job code" class="rounded-lg border border-line p-1.5 hover:bg-paper-2" @click="copyCode">
                <Check v-if="copied" class="h-4 w-4 text-delivered" aria-hidden="true" />
                <Copy v-else class="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div class="text-right">
            <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Ball is with</p>
            <div class="mt-1"><DesignOwnerChip :name="workflow?.owner?.label || jobCard?.owner?.label || 'Printy'" :you="Boolean(workflow?.is_action_needed)" /></div>
          </div>
        </div>

        <div v-if="late" class="mt-4"><DesignAlert kind="error">This job is running late. Your payment is protected.</DesignAlert></div>
        <div v-if="disputed" class="mt-4"><DesignAlert kind="error">Problem reported · Under review</DesignAlert></div>
        <div v-if="needsArtwork" class="mt-4"><DesignAlert kind="warning">Your manager needs artwork before this job can move.</DesignAlert></div>
        <div v-if="actionError" class="mt-4"><DesignAlert kind="error">{{ actionError }}</DesignAlert></div>

        <div class="relative mt-5 overflow-hidden rounded-2xl bg-ink p-5 text-paper md:p-6">
          <div class="dot-grid-light absolute inset-0 opacity-30" aria-hidden="true" />
          <div class="relative">
            <p class="text-[11px] font-bold uppercase tracking-[0.22em] text-paper/60">Next step</p>
            <p class="mt-1 text-lg font-bold">{{ workflow?.next_action?.label || job?.next_step?.headline || 'Waiting for the next update' }}</p>
            <p class="mt-1 text-sm text-paper/70">
              {{ job?.next_step?.explanation || (workflow?.owner?.label ? `${workflow.owner.label} has the ball.` : 'We will show the next action here.') }}
            </p>
            <div class="mt-4 flex flex-wrap gap-2">
              <DesignButton v-if="canPerform" tone="primary" :disabled="busy" @click="performNext">{{ busy ? 'Working…' : (workflow?.next_action?.label || 'Continue') }}</DesignButton>
              <span class="rounded-full border border-paper/30 px-3 py-1.5 text-xs font-semibold text-paper/70">Due {{ dateLabel(workflow?.due_at || job?.timing?.due_date) }}</span>
            </div>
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
                <DesignButton tone="primary" size="sm" :disabled="busy" @click="respondArtwork(true)">Approve artwork</DesignButton>
                <DesignButton tone="outline" size="sm" :disabled="busy" @click="respondArtwork(false)">Ask for a fix</DesignButton>
              </div>
            </div>
            <div v-else class="flex flex-col gap-3">
              <p class="text-ink-2">Upload a print-ready PDF, AI, PNG or JPG (up to 50 MB).</p>
              <input type="file" accept=".pdf,.ai,.png,.jpg,.jpeg" class="text-sm" @change="file = ($event.target as HTMLInputElement).files?.[0] ?? null">
              <div><DesignButton tone="outline" size="sm" :disabled="busy || !file" @click="uploadArtwork"><Upload class="h-4 w-4" aria-hidden="true" /> Upload artwork</DesignButton></div>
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
              <div><DesignButton tone="primary" :disabled="busy" @click="pay">{{ busy ? 'Starting…' : 'Pay with M-Pesa' }}</DesignButton></div>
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

        <!-- Timeline -->
        <section class="mt-3 rounded-2xl border border-line bg-card">
          <button type="button" class="flex w-full items-center justify-between gap-3 px-5 py-4 text-left" :aria-expanded="open.Timeline" @click="toggle('Timeline')">
            <span><span class="font-bold">Timeline</span><span class="ml-2 text-sm text-ink-2">{{ stages.length ? `${stages.length} stages` : 'Not started' }}</span></span>
            <ChevronDown class="h-5 w-5 transition-transform" :class="open.Timeline && 'rotate-180'" aria-hidden="true" />
          </button>
          <div v-if="open.Timeline" class="border-t border-line px-5 py-4 text-sm">
            <ol class="flex flex-col gap-2">
              <li v-for="stage in stages" :key="stage.key" class="flex items-center gap-3 rounded-xl border px-3 py-2" :class="stage.is_current ? 'border-role bg-role-soft/50' : 'border-line'">
                <span class="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold" :class="stage.is_done ? 'bg-delivered text-white' : stage.is_current ? 'bg-role text-white' : 'bg-paper-3 text-ink-2'">
                  <Check v-if="stage.is_done" class="h-3.5 w-3.5" aria-hidden="true" /><template v-else>{{ stage.index + 1 }}</template>
                </span>
                <span class="font-semibold">{{ stage.label }}</span>
                <span v-if="stage.is_current" class="ml-auto text-xs font-semibold text-role-deep">Current</span>
              </li>
            </ol>
            <p class="mt-3 text-xs text-ink-2">Due {{ dateLabel(workflow?.due_at || job?.timing?.due_date) }}</p>
          </div>
        </section>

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
      </DesignCard>
    </template>
  </div>
</template>
