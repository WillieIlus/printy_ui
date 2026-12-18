<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ChevronDown } from 'lucide-vue-next'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import DesignCard from '~/components/design/Card.vue'
import JobStatusHeader from '~/components/job/JobStatusHeader.vue'
import JobDetailTimeline from '~/components/design/job/JobDetailTimeline.vue'
import OrderActivityTimeline from '~/components/job/OrderActivityTimeline.vue'
import JobWorkspaceResources from '~/components/workbench/JobWorkspaceResources.vue'
import LiveUpdatedNote from '~/components/LiveUpdatedNote.vue'
import { useLiveDetailRefresh } from '~/composables/useLiveDetailRefresh'
import { useApi } from '~/composables/useApi'
import { getApiErrorMessage } from '~/shared/api'
import { API } from '~/shared/api-paths'
import { isOneTapAction, needsHandoverForm, performJobAction } from '~/shared/job-actions'
import { canMarkDispatched, handoverErrorMessage, HANDOVER_COMPLETE_MESSAGE } from '~/shared/handover'
import { artworkActions } from '~/shared/job-guards'
import { jobDisplayTitle, type SpecSummaryLike } from '~/shared/job-progress'
import HandoverCodeForm from '~/components/job/HandoverCodeForm.vue'
import PayoutStatusCard from '~/components/job/PayoutStatusCard.vue'
import type { JobCardEnvelope, JobCardJob } from '~/shared/job-card'
import { useManagerStore } from '~/stores/manager'
import { formatKSh, formatKShTotal } from '~/utils/money'
import { jobStatusView, trackHref } from '~/shared/job-status'
import { managerEarnings, type SettlementPayload } from '~/shared/settlement'
import { useBreadcrumbLeaf } from '~/composables/useBreadcrumbLeaf'

definePageMeta({ layout: 'manager', middleware: 'proto-role' })
useHead({ title: 'Job card' })

const route = useRoute()
const { api } = useApi()
const manager = useManagerStore()

const id = computed(() => {
  const raw = route.params.slug
  const value = Array.isArray(raw) ? raw[0] : raw
  return /^\d+$/.test(String(value ?? '')) ? Number(value) : null
})

const card = ref<JobCardEnvelope | null>(null)
const loading = ref(true)
const busy = ref(false)
const actionError = ref('')
const actionNote = ref('')
const selectedShop = ref<number | null>(null)
const open = ref<Record<string, boolean>>({ Price: true })

const job = computed(() => manager.activeJob)
const jobCard = computed<JobCardJob | null>(() => card.value?.jobs?.[0] ?? null)
const workflow = computed(() => jobCard.value?.workflow ?? null)
const thread = computed(() => [...(jobCard.value?.thread ?? [])].slice(-8).reverse())
const late = computed(() => Boolean(job.value?.is_late || job.value?.timing?.is_late || workflow.value?.is_late))
// "Delivered" waits for the client's handover code; it is not complete (BUG-006).
const completed = computed(() => {
  const status = String(job.value?.status || '').toLowerCase()
  return status === 'completed' || (Boolean(workflow.value?.completed) && status !== 'delivered')
})
const nextCode = computed(() => workflow.value?.next_action?.code || jobCard.value?.next_action?.code || '')
const nextParams = computed(() => (workflow.value?.next_action?.params || jobCard.value?.next_action?.params || null) as Record<string, unknown> | null)
// QA BUG-006: handover actions need the code form, never a bare tap.
const canPerform = computed(() => Boolean(workflow.value?.is_action_needed && isOneTapAction(nextCode.value, nextParams.value)))
const handoverAction = computed(() => Boolean(workflow.value?.is_action_needed && needsHandoverForm(nextCode.value, nextParams.value)))
const handoverError = ref('')
const jobStatus = computed(() => String(job.value?.status || '').toLowerCase())
const fullyCompleted = computed(() => jobStatus.value === 'completed')
// QA BUG-026: only offer dispatch where the server accepts it.
const canDispatchParcel = computed(() => canMarkDispatched(jobStatus.value) && !handoverAction.value)
// QA BUG-025: only the artwork actions the backend would accept right now.
const artwork = computed(() => artworkActions({
  status: jobStatus.value,
  artworkUploaded: Boolean(job.value?.artwork_uploaded),
  workflow: job.value?.artwork_workflow ?? null,
  confirmationState: job.value?.artwork_confirmation?.state ?? '',
}))
const title = computed(() => jobDisplayTitle(job.value?.title || jobCard.value?.title, (manager.activeJobCanonical?.spec_summary ?? null) as SpecSummaryLike | null))
const canDispatch = computed(() => Boolean(job.value?.payment_confirmed && (!job.value?.dispatched_at || job.value?.assignment_status === 'reassignment_required')))
const pendingVerification = computed(() => Boolean(manager.isUnverified))
const artworkWorkflow = computed(() => job.value?.artwork_workflow ?? null)

// Batch 4 item 1: status, owner and code from the shared helper.
const statusView = computed(() => jobStatusView('manager', job.value, jobCard.value))
useBreadcrumbLeaf(computed(() => statusView.value.code ? `Job ${statusView.value.code}` : ''))

// Batch 4 item 2 (BUG-019): earnings = the settlement endpoint's figure.
const settlementPayload = ref<SettlementPayload | null>(null)
const earnings = computed(() => managerEarnings(settlementPayload.value))
async function loadEarnings(jobId: number) {
  try {
    settlementPayload.value = await api<SettlementPayload>(API.managedJobs.settlement(jobId))
  } catch {
    settlementPayload.value = null
  }
}

// Law 49-51: manager-only money breakdown from the stored split.
const moneyPayload = ref<Record<string, string | number | boolean | null> | null>(null)
const PAYOUT_LABELS: Record<string, string> = {
  quoted: 'Quoted',
  awaiting_payment: 'Awaiting payment',
  held_in_escrow: 'Held in escrow',
  released: 'Released',
  refunded: 'Refunded',
  cancelled: 'Cancelled',
}
async function loadMoney(jobId: number) {
  try {
    moneyPayload.value = await api<Record<string, string | number | boolean | null>>(API.partner.moneyJob(jobId))
  } catch {
    moneyPayload.value = null
  }
}
function moneyText(key: string): string {
  const value = moneyPayload.value?.[key]
  return value === null || value === undefined || value === '' ? '' : String(value)
}

function readPrice(key: string): string {
  const pricing = job.value?.pricing
  if (!pricing) return ''
  const value = pricing[key]
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

const settlementSplit = computed(() => {
  const settlement = manager.activeJobSettlement
  return settlement && typeof settlement === 'object' ? settlement as Record<string, unknown> : null
})

function dateLabel(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' })
}

function toggle(name: string) {
  open.value = { ...open.value, [name]: !open.value[name] }
}

async function load(silent = false) {
  const quiet = silent === true
  if (!id.value) {
    if (!quiet) loading.value = false
    actionError.value = 'That job link is missing a valid id.'
    return
  }
  if (!quiet) {
    loading.value = true
    actionError.value = ''
  }
  try {
    const envelope = await api<JobCardEnvelope>(API.managedJobs.card(id.value))
    card.value = envelope && Array.isArray(envelope.jobs) ? envelope : null
    await Promise.all([manager.fetchJob(id.value), loadEarnings(id.value), loadMoney(id.value)])
    if (!quiet && !manager.productionShops.length) await manager.fetchProductionShops()
    if (manager.productionShops.length && (!quiet || selectedShop.value === null)) {
      selectedShop.value = manager.productionShops[0]?.id ?? null
    }
    if (!quiet && !card.value && !job.value) actionError.value = "We couldn't load this job card."
  } catch (caught) {
    if (quiet) throw caught
    actionError.value = getApiErrorMessage(caught, "We couldn't load this job card.")
  } finally {
    if (!quiet) loading.value = false
  }
}

async function performWithHandover(code: string) {
  if (!handoverAction.value || !id.value) return
  busy.value = true
  handoverError.value = ''
  actionError.value = ''
  try {
    const result = await performJobAction(api, id.value, nextCode.value, { handover_code: code })
    if (result.card) card.value = result.card
    actionNote.value = result.message === HANDOVER_COMPLETE_MESSAGE ? result.message : 'Marked dispatched. The client completes the job with the handover code.'
    await load()
  } catch (caught) {
    handoverError.value = handoverErrorMessage(caught, 'We could not mark this job dispatched.')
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

async function dispatch() {
  if (!id.value || !selectedShop.value) return
  if (pendingVerification.value) {
    actionError.value = 'Your account is pending verification.'
    return
  }
  busy.value = true
  actionError.value = ''
  try {
    const result = await manager.dispatchJob(id.value, selectedShop.value)
    if (!result) {
      actionError.value = manager.error
      return
    }
    actionNote.value = 'Job dispatched to the printer.'
    await load()
  } finally {
    busy.value = false
  }
}

async function artworkAction(action: 'manager_accept' | 'manager_holds' | 'manager_decline') {
  if (!id.value) return
  busy.value = true
  actionError.value = ''
  try {
    const ok = await manager.artworkWorkflow(id.value, action)
    if (!ok) actionError.value = manager.error
    else await load()
  } finally {
    busy.value = false
  }
}

async function requestArtworkConfirmation() {
  if (!id.value) return
  busy.value = true
  actionError.value = ''
  try {
    const ok = await manager.requestArtworkConfirmation(id.value)
    if (!ok) actionError.value = manager.error
    else actionNote.value = 'Asked the client to confirm the artwork.'
  } finally {
    busy.value = false
  }
}

async function markDelivered(code: string) {
  if (!id.value || !canDispatchParcel.value) return
  busy.value = true
  actionError.value = ''
  handoverError.value = ''
  try {
    const result = await manager.markDelivered(id.value, code)
    if (!result) handoverError.value = manager.error
    else {
      actionNote.value = 'Marked dispatched. The client completes the job with the handover code.'
      await load()
    }
  } finally {
    busy.value = false
  }
}

const { updatedJustNow } = useLiveDetailRefresh({
  kind: () => 'job',
  id: () => id.value,
  refresh: () => load(true),
  paused: () => busy.value,
})

onMounted(() => { void load() })
</script>

<template>
  <div>
    <NuxtLink to="/app/manager/jobs" class="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-[0.18em] text-ink-2 hover:text-role">← Back to jobs</NuxtLink>
    <LiveUpdatedNote :show="updatedJustNow" />

    <div v-if="loading" class="mt-5 flex flex-col gap-3">
      <div class="h-32 animate-pulse rounded-3xl border border-line bg-card" />
      <div class="h-20 animate-pulse rounded-2xl border border-line bg-card" />
    </div>

    <DesignAlert v-else-if="!job && !jobCard" kind="error" class="mt-5">{{ actionError || 'This job is not available in your workspace.' }}</DesignAlert>

    <!-- Batch 4 item 5: one card for the job; everything about it lives inside. -->
    <DesignCard v-else crop class="mt-5 rounded-3xl p-5 md:p-8" data-testid="job-card">
      <JobStatusHeader
        :view="statusView"
        :title="title"
        :late="late"
        :subline="`${job?.client_name || jobCard?.client?.name || 'Client'} · ${job?.assigned_shop_name || jobCard?.shop?.name || 'Printer not assigned'}`"
      />

      <div v-if="late && !completed" class="mt-4"><DesignAlert kind="error">This job is running late. Payment stays protected while it is resolved.</DesignAlert></div>
      <div v-if="job?.artwork_missing" class="mt-4"><DesignAlert kind="warning">Artwork is still missing. Payment cannot unlock until it is approved.</DesignAlert></div>
      <div v-if="actionNote" class="mt-4"><DesignAlert kind="success">{{ actionNote }}</DesignAlert></div>
      <div v-if="actionError" class="mt-4"><DesignAlert kind="error">{{ actionError }}</DesignAlert></div>

      <JobDetailTimeline
        v-if="workflow?.stages?.length"
        class="mt-5"
        :stages="workflow.stages"
        :current-key="workflow.current?.key || ''"
        :completed="completed"
        viewer-role="manager"
        :note="statusView.detail || (workflow.is_action_needed ? 'Action needed' : 'In progress')"
        :owner="statusView.ownerLabel"
        :active-title="workflow?.next_action?.label || job?.next_step?.headline || statusView.ownerLabel"
      >
        <div class="flex flex-col gap-4" data-testid="next-step-panel">
          <DesignButton v-if="canPerform" tone="primary" :disabled="busy" @click="performNext">{{ busy ? 'Working…' : (workflow?.next_action?.label || 'Continue') }}</DesignButton>
          <HandoverCodeForm v-if="handoverAction" mode="dispatch" tone="dark" :busy="busy" :error="handoverError" :submit-label="workflow?.next_action?.label || 'Mark dispatched'" @submit="performWithHandover" />
          <div v-if="canDispatch" class="rounded-xl border border-white/20 p-4" data-testid="manager-dispatch-printer">
            <p class="text-sm font-semibold">Dispatch to printer</p>
            <div class="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
              <label class="min-w-0 flex-1">
                <span class="mb-1 block text-[11px] font-bold uppercase tracking-[0.18em] text-paper/70">Print shop</span>
                <select v-model.number="selectedShop" class="h-11 w-full rounded-xl border border-white/20 bg-ink px-3 text-sm text-paper outline-none">
                  <option v-for="shop in manager.productionShops" :key="shop.id" :value="shop.id">{{ shop.name }}</option>
                </select>
              </label>
              <DesignButton tone="primary" :disabled="busy || !selectedShop || pendingVerification" @click="dispatch">{{ busy ? 'Dispatching…' : 'Dispatch job' }}</DesignButton>
            </div>
            <p v-if="pendingVerification" class="mt-2 text-xs font-semibold text-paper/80" data-testid="dispatch-pending-verification">Your account is pending verification.</p>
          </div>
          <div v-if="canDispatchParcel" class="rounded-xl border border-white/20 p-4" data-testid="manager-dispatch">
            <p class="text-sm font-semibold">Dispatch</p>
            <p class="mt-1 text-xs text-paper/70">Use this when the parcel leaves the printer. The printer can also do this from their desk.</p>
            <div class="mt-3"><HandoverCodeForm mode="dispatch" tone="dark" :busy="busy" :error="handoverError" @submit="markDelivered" /></div>
          </div>
          <JobWorkspaceResources v-if="id" :job-id="id" viewer-role="manager" :action-code="nextCode" @updated="load()" />
        </div>
      </JobDetailTimeline>
      <div v-else class="mt-5 rounded-2xl bg-ink p-5 text-paper" data-testid="next-step-panel">
        <p class="text-lg font-bold">{{ workflow?.next_action?.label || job?.next_step?.headline || statusView.ownerLabel }}</p>
        <p class="mt-1 text-sm text-paper/70">{{ job?.next_step?.explanation || 'We will show the next action here.' }}</p>
      </div>

      <div class="mt-5 flex flex-col gap-3">
        <!-- Batch 4 item 2: the figure the settlement endpoint returns, nothing computed. -->
        <section class="rounded-2xl border border-line px-5 py-4" data-testid="manager-earnings">
          <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Your earnings on this job</p>
          <template v-if="earnings">
            <p class="mt-1 text-2xl font-bold tabular-nums" data-testid="manager-earnings-value">{{ formatKSh(earnings.value) }}</p>
            <p class="text-xs text-ink-2">{{ earnings.status }}<template v-if="earnings.printyFee"> · after the Printy service fee of {{ formatKSh(earnings.printyFee) }}</template></p>
          </template>
          <p v-else class="mt-1 text-sm text-ink-2">Not available yet.</p>
        </section>

        <section class="rounded-2xl border border-line px-5 py-4">
          <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Artwork</p>
          <p class="mt-2 text-sm text-ink-2">{{ job?.artwork_status_label || (job?.artwork_uploaded ? 'Artwork uploaded' : 'No artwork yet') }}</p>
          <p v-if="artworkWorkflow?.stage_owner" class="mt-1 text-xs text-ink-2">Owner: {{ artworkWorkflow.stage_owner }}</p>
          <div v-if="artwork.any" class="mt-3 flex flex-wrap gap-2" data-testid="artwork-actions">
            <DesignButton v-if="artwork.acceptClaim" tone="outline" size="sm" :disabled="busy" @click="artworkAction('manager_accept')">Accept artwork</DesignButton>
            <DesignButton v-if="artwork.holds" tone="outline" size="sm" :disabled="busy" @click="artworkAction('manager_holds')">I hold the artwork</DesignButton>
            <DesignButton v-if="artwork.declineClaim" tone="ghost" size="sm" :disabled="busy" @click="artworkAction('manager_decline')">Request a fix</DesignButton>
            <DesignButton v-if="artwork.askClient" tone="ghost" size="sm" :disabled="busy" @click="requestArtworkConfirmation">Ask client to confirm</DesignButton>
          </div>
          <p v-else class="mt-2 text-xs text-ink-2" data-testid="artwork-no-actions">No artwork action needed at this stage.</p>
        </section>

        <section class="rounded-2xl border border-line">
          <button type="button" class="flex w-full items-center justify-between gap-3 px-5 py-4 text-left" :aria-expanded="open.Price" @click="toggle('Price')">
            <span><span class="font-bold">Price</span><span class="ml-2 text-sm text-ink-2">{{ readPrice('client_total') ? formatKShTotal(readPrice('client_total')) : 'Not priced' }}</span></span>
            <ChevronDown class="h-5 w-5 transition-transform" :class="open.Price && 'rotate-180'" aria-hidden="true" />
          </button>
          <div v-if="open.Price" class="border-t border-line px-5 py-4 text-sm" data-testid="manager-price">
            <p class="flex justify-between gap-3"><span class="text-ink-2">Client total</span><span class="font-semibold tabular-nums">{{ readPrice('client_total') ? formatKShTotal(readPrice('client_total')) : '—' }}</span></p>
            <p v-if="readPrice('production_cost')" class="mt-1 flex justify-between gap-3"><span class="text-ink-2">Printer's cost</span><span class="font-semibold tabular-nums">{{ formatKSh(readPrice('production_cost')) }}</span></p>
            <p v-if="earnings" class="mt-1 flex justify-between gap-3"><span class="text-ink-2">Your earnings</span><span class="font-semibold tabular-nums">{{ formatKSh(earnings.value) }}</span></p>
            <p v-if="earnings?.printyFee" class="mt-1 flex justify-between gap-3"><span class="text-ink-2">Printy service fee</span><span class="font-semibold tabular-nums">{{ formatKSh(earnings.printyFee) }}</span></p>
            <template v-if="moneyPayload">
              <p v-if="moneyText('printer_price')" class="mt-1 flex justify-between gap-3"><span class="text-ink-2">Printer price</span><span class="font-semibold tabular-nums">{{ formatKSh(moneyText('printer_price')) }}</span></p>
              <p v-if="moneyText('markup')" class="mt-1 flex justify-between gap-3"><span class="text-ink-2">Your earnings</span><span class="font-semibold tabular-nums">{{ formatKSh(moneyText('markup')) }}</span></p>
              <p v-if="moneyText('printy_fee') || moneyPayload.fee_waived === true" class="mt-1 flex justify-between gap-3"><span class="text-ink-2">Printy service fee{{ moneyPayload.fee_waived ? ' (waived)' : '' }}</span><span class="font-semibold tabular-nums">{{ formatKSh(moneyText('printy_fee') || '0') }}</span></p>
              <p v-if="moneyText('payout_status')" class="mt-1 flex justify-between gap-3"><span class="text-ink-2">Payout status</span><span class="font-semibold">{{ PAYOUT_LABELS[moneyText('payout_status')] || moneyText('payout_status') }}</span></p>
            </template>
            <p class="mt-1 flex justify-between gap-3"><span class="text-ink-2">Payment</span><span class="font-semibold">{{ fullyCompleted ? 'Paid · released on completion' : job?.payment_confirmed ? 'Paid · held in escrow' : (job?.payment_status || 'Not paid') }}</span></p>
          </div>
        </section>

        <section class="rounded-2xl border border-line">
          <button type="button" class="flex w-full items-center justify-between gap-3 px-5 py-4 text-left" :aria-expanded="open.People" @click="toggle('People')">
            <span><span class="font-bold">People</span><span class="ml-2 text-sm text-ink-2">{{ job?.client_name || jobCard?.client?.name || 'Client' }}</span></span>
            <ChevronDown class="h-5 w-5 transition-transform" :class="open.People && 'rotate-180'" aria-hidden="true" />
          </button>
          <div v-if="open.People" class="grid gap-3 border-t border-line px-5 py-4 text-sm sm:grid-cols-3">
            <div><p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Manager</p><p class="mt-1 font-semibold">{{ jobCard?.manager?.name || 'You' }}</p></div>
            <div><p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Client</p><p class="mt-1 font-semibold">{{ job?.client_name || jobCard?.client?.name || '—' }}</p></div>
            <div><p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Printer</p><p class="mt-1 font-semibold">{{ job?.assigned_shop_name || jobCard?.shop?.name || '—' }}</p></div>
          </div>
        </section>

        <section class="rounded-2xl border border-line">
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

        <PayoutStatusCard v-if="id" inset :job-id="id" :completed="fullyCompleted" :split="settlementSplit" />
      </div>

      <div class="ticket-divider my-4" />
      <p class="flex flex-wrap items-center justify-between gap-2 text-xs"><span class="text-ink-2">Job code</span><NuxtLink :to="trackHref(statusView.code)" class="font-semibold tabular-nums tracking-wide underline-offset-2 hover:underline" data-testid="job-code-footer">{{ statusView.code }}</NuxtLink></p>
    </DesignCard>
  </div>
</template>
