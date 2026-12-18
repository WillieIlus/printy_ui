<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { ChevronDown } from 'lucide-vue-next'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import DesignCard from '~/components/design/Card.vue'
import JobStatusHeader from '~/components/job/JobStatusHeader.vue'
import JobDetailTimeline from '~/components/design/job/JobDetailTimeline.vue'
import OrderActivityTimeline from '~/components/job/OrderActivityTimeline.vue'
import HandoverCodeForm from '~/components/job/HandoverCodeForm.vue'
import PayoutStatusCard from '~/components/job/PayoutStatusCard.vue'
import JobWorkspaceResources from '~/components/workbench/JobWorkspaceResources.vue'
import LiveUpdatedNote from '~/components/LiveUpdatedNote.vue'
import { useLiveDetailRefresh } from '~/composables/useLiveDetailRefresh'
import { useApi } from '~/composables/useApi'
import { getApiErrorMessage } from '~/shared/api'
import { API } from '~/shared/api-paths'
import { canMarkDispatched } from '~/shared/handover'
import type { JobCardEnvelope } from '~/shared/job-card'
import type { PrinterWorkflowStage } from '~/shared/types'
import { formatMinutes, jobDisplayTitle, stampLabel, type SpecSummaryLike } from '~/shared/job-progress'
import { QC_CHECKS, proofBlocksQc, proofStatusLabel, readQcTicks, stablePrinterStages, writeQcTicks } from '~/shared/printer-stage'
import { usePrinterJobsStore } from '~/stores/printer-jobs'
import { formatKSh } from '~/utils/money'
import { jobStatusView, trackHref } from '~/shared/job-status'
import { useBreadcrumbLeaf } from '~/composables/useBreadcrumbLeaf'

definePageMeta({ layout: 'printer', middleware: 'proto-role' })
useHead({ title: 'Job card' })

const route = useRoute()
const { api } = useApi()
const printerJobs = usePrinterJobsStore()

const id = computed(() => {
  const raw = route.params.slug
  const value = Array.isArray(raw) ? raw[0] : raw
  return /^\d+$/.test(String(value ?? '')) ? Number(value) : null
})

const card = ref<JobCardEnvelope | null>(null)
const loading = ref(true)
const busy = ref(false)
const error = ref('')
const notice = ref('')
const note = ref('')
const showReject = ref(false)
const open = ref<Record<string, boolean>>({ Production: true })

const assignment = computed(() => printerJobs.items.find(item => item.id === id.value) ?? null)
const managedJobId = computed(() => assignment.value?.managed_job ?? null)
const jobCard = computed(() => card.value?.jobs?.[0] ?? null)
const workflow = computed(() => jobCard.value?.workflow ?? null)
const thread = computed(() => [...(jobCard.value?.thread ?? [])].slice(-8).reverse())
const late = computed(() => Boolean(assignment.value?.timing?.is_late))
const jobStatus = computed(() => String(assignment.value?.managed_job_status || '').toLowerCase())
const completed = computed(() => String(assignment.value?.status || '').toLowerCase() === 'completed' || jobStatus.value === 'completed')
const delivered = computed(() => jobStatus.value === 'delivered')
const nextAction = computed(() => assignment.value?.printer_action ?? null)
const stages = computed<PrinterWorkflowStage[]>(() =>
  stablePrinterStages(assignment.value?.printer_workflow?.stages, assignment.value?.accepted_at),
)
const canAct = computed(() => Boolean(nextAction.value?.kind && nextAction.value.kind !== 'none') && !completed.value && !delivered.value)
const cardNextCode = computed(() => jobCard.value?.next_action?.code || '')
const title = computed(() => jobDisplayTitle(assignment.value?.title || jobCard.value?.title, (assignment.value?.canonical?.spec_summary ?? null) as SpecSummaryLike | null))
const dueDate = computed(() => assignment.value?.timing?.due_date || assignment.value?.due_at || null)
// Batch 4 item 1: the shared status/owner/code (was "Accepted" + MJ- here).
const statusView = computed(() => jobStatusView('printer', assignment.value, jobCard.value))
useBreadcrumbLeaf(computed(() => statusView.value.code ? `Job ${statusView.value.code}` : ''))
const timelineActive = computed(() => !(completed.value || delivered.value || allStepsDone.value))

/* ── item 1: dispatch with the handover code ──────────────────────────── */
// Every printer step is done and the server still accepts a dispatch.
const allStepsDone = computed(() => nextAction.value?.kind === 'none')
const canDispatch = computed(() => allStepsDone.value && canMarkDispatched(jobStatus.value) && !completed.value && (statusView.value.owner === 'printer' || cardNextCode.value === 'mark_dispatched'))
const dispatchError = ref('')

/* ── item 2: artwork confirmation by the printer ──────────────────────── */
const atArtworkCheck = computed(() => nextAction.value?.stage_key === 'artwork_check')
const artworkConfirmed = ref(false)

/* ── item 2 / QA BUG-028: QC is the printer's own sign-off ────────────── */
const atQc = computed(() => cardNextCode.value === 'pass_qc' || nextAction.value?.stage_key === 'quality_check')
const qcTicks = ref<boolean[]>(QC_CHECKS.map(() => false))
const qcDone = computed(() => qcTicks.value.filter(Boolean).length)
const proofProblem = computed(() => proofBlocksQc(assignment.value?.proof_status))
const proofText = computed(() => completed.value ? 'Proof archived with the completed job' : proofStatusLabel(assignment.value?.proof_status))
const qcReady = computed(() => qcDone.value === QC_CHECKS.length && !proofProblem.value)

const actionBlocked = computed(() => (atQc.value && !qcReady.value) || (atArtworkCheck.value && !artworkConfirmed.value))
const blockReason = computed(() => {
  if (atArtworkCheck.value && !artworkConfirmed.value) return 'Tick the artwork check first.'
  if (atQc.value && proofProblem.value) return proofProblem.value
  if (atQc.value && !qcReady.value) return `Finish the quality check checklist (${qcDone.value} of ${QC_CHECKS.length}).`
  return ''
})

watch(id, (value) => { qcTicks.value = readQcTicks(value) }, { immediate: true })

function toggleTick(index: number) {
  const next = [...qcTicks.value]
  next[index] = !next[index]
  qcTicks.value = next
  writeQcTicks(id.value, next)
}

/* ── item 5: time taken per step and in total ─────────────────────────── */
const totalTaken = computed(() => assignment.value?.printer_workflow?.time_taken_minutes ?? null)
const totalBudget = computed(() => stages.value.reduce((sum, stage) => sum + (Number(stage.budget_minutes) || 0), 0))

function stageState(state: string): string {
  if (state === 'done') return 'Done'
  if (state === 'in_progress') return 'In progress'
  if (state === 'current') return 'Next'
  return 'Upcoming'
}

function toggle(name: string) {
  open.value = { ...open.value, [name]: !open.value[name] }
}

function dateLabel(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' })
}

async function loadCard() {
  const row = printerJobs.items.find(item => item.id === id.value)
  if (!row) return
  const envelope = await api<JobCardEnvelope>(API.managedJobs.card(row.managed_job))
  card.value = envelope && Array.isArray(envelope.jobs) ? envelope : null
}

async function load() {
  if (!id.value) {
    loading.value = false
    error.value = 'That job link is missing a valid id.'
    return
  }
  loading.value = true
  error.value = ''
  try {
    if (!printerJobs.loaded) await printerJobs.load()
    const row = printerJobs.items.find(item => item.id === id.value)
    if (row) await loadCard()
    if (!row) error.value = 'This job is not assigned to your shop.'
  } catch (caught) {
    error.value = getApiErrorMessage(caught, "We couldn't load this job card.")
  } finally {
    loading.value = false
  }
}

/** QA BUG-028: after an upload, re-read the assignment so the proof status is current. */
async function refresh() {
  await printerJobs.load({ silent: true })
  try { await loadCard() } catch { /* the card is supplementary */ }
}

async function advance() {
  if (!assignment.value || busy.value || actionBlocked.value) return
  busy.value = true
  error.value = ''
  try {
    const wasQc = atQc.value
    await printerJobs.advance(assignment.value)
    if (printerJobs.error) error.value = printerJobs.error
    else {
      artworkConfirmed.value = false
      if (wasQc) writeQcTicks(id.value, null)
      await loadCard().catch(() => {})
    }
  } finally {
    busy.value = false
  }
}

async function dispatch(code: string) {
  if (!assignment.value || !canDispatch.value) return
  busy.value = true
  dispatchError.value = ''
  try {
    const ok = await printerJobs.dispatch(assignment.value, code)
    if (!ok) dispatchError.value = printerJobs.error
    else {
      notice.value = `Marked dispatched with code ${code}. The client types this code when the parcel arrives.`
      await loadCard().catch(() => {})
    }
  } finally {
    busy.value = false
  }
}

async function acknowledgeArtwork() {
  if (!assignment.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const ok = await printerJobs.acknowledgeArtwork(assignment.value)
    if (!ok) error.value = printerJobs.error
    else notice.value = 'Recorded: you have the artwork from the manager.'
  } finally {
    busy.value = false
  }
}

async function reject() {
  if (!assignment.value || !note.value.trim() || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const result = await printerJobs.reject(assignment.value, note.value.trim())
    if (!result) error.value = printerJobs.error
    else { showReject.value = false; note.value = '' }
  } finally {
    busy.value = false
  }
}

async function undo() {
  if (!assignment.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    await printerJobs.undo(assignment.value)
    if (printerJobs.error) error.value = printerJobs.error
  } finally {
    busy.value = false
  }
}

/** Silent live-desk refresh: re-read assignments + card without blanking or resetting form state. */
async function liveRefreshDetail() {
  if (!id.value) return
  await printerJobs.refreshInPlace()
  if (!printerJobs.items.some(item => item.id === id.value)) return
  await loadCard()
}

const { updatedJustNow } = useLiveDetailRefresh({
  kind: () => 'job',
  id: () => managedJobId.value,
  refresh: liveRefreshDetail,
  paused: () => busy.value,
})

onMounted(() => { void load() })
</script>

<template>
  <div>
    <NuxtLink to="/app/printer" class="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-[0.18em] text-ink-2 hover:text-role">← Back to jobs</NuxtLink>
    <LiveUpdatedNote :show="updatedJustNow" />

    <div v-if="loading" class="mt-5 flex flex-col gap-3">
      <div class="h-32 animate-pulse rounded-3xl border border-line bg-card" />
      <div class="h-20 animate-pulse rounded-2xl border border-line bg-card" />
    </div>

    <DesignAlert v-else-if="!assignment" kind="error" class="mt-5">{{ error || 'This job is not assigned to your shop.' }}</DesignAlert>

    <!-- Batch 4 item 5: one card for the job; the black next-step panel and every section live inside it. -->
    <DesignCard v-else crop class="mt-5 rounded-3xl p-5 md:p-8" data-testid="job-card">
      <JobStatusHeader
        :view="statusView"
        :title="title"
        :late="late"
        :subline="`${assignment.shop_name || 'Your shop'}${dueDate ? ` · Due ${dateLabel(dueDate)}` : ''}`"
      />

      <div v-if="late && !completed" class="mt-4"><DesignAlert kind="error">This job is running late.</DesignAlert></div>
      <div v-if="printerJobs.pendingCount" class="mt-4"><DesignAlert kind="warning">{{ printerJobs.pendingCount }} update{{ printerJobs.pendingCount === 1 ? '' : 's' }} waiting to send. Nothing was lost. We retry automatically.</DesignAlert></div>
      <div v-if="notice" class="mt-4"><DesignAlert kind="success">{{ notice }}</DesignAlert></div>
      <div v-if="error" class="mt-4"><DesignAlert kind="error">{{ error }}</DesignAlert></div>

      <JobDetailTimeline
        v-if="stages.length || workflow?.stages?.length"
        class="mt-5"
        :stages="stages.length ? stages : (workflow?.stages || [])"
        :current-key="assignment.printer_workflow?.current_stage || ''"
        :completed="!timelineActive"
        viewer-role="printer"
        :note="canAct ? 'Action needed' : statusView.detail || 'In progress'"
        :owner="statusView.ownerLabel"
        :active-title="nextAction?.label || statusView.detail || ''"
      >
        <div class="flex flex-col gap-4" data-testid="next-step-panel">
          <!-- item 2: the printer confirms the artwork before "Artwork checked" -->
          <div v-if="atArtworkCheck" class="rounded-xl border border-white/20 p-4" data-testid="artwork-confirm">
            <p class="text-sm font-semibold">Artwork confirmation</p>
            <p v-if="!assignment.artwork_available" class="mt-1 text-xs text-white/80">
              The artwork file is not in Printy. If the manager gave it to you directly, confirm you have it.
            </p>
            <DesignButton v-if="!assignment.artwork_available" tone="paper" size="sm" class="mt-2" :disabled="busy" @click="acknowledgeArtwork">I have the artwork</DesignButton>
            <label class="mt-2 flex min-h-11 cursor-pointer items-center gap-3 text-sm text-white/90">
              <input v-model="artworkConfirmed" type="checkbox" class="size-5 accent-blue-600" data-testid="artwork-confirm-tick">
              I opened the artwork. Size, bleed and resolution are print-ready.
            </label>
          </div>

          <!-- QA BUG-028: QC belongs to the printer; ticks survive a reload; a proof is required -->
          <div v-if="atQc" class="rounded-xl border border-white/20 p-4" data-testid="qc-checklist">
            <p class="text-sm font-semibold">Your quality check sign-off · {{ qcDone }} / {{ QC_CHECKS.length }}</p>
            <label v-for="(label, index) in QC_CHECKS" :key="label" class="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-white/90">
              <input :checked="qcTicks[index]" type="checkbox" class="size-5 accent-blue-600" @change="toggleTick(index)"> {{ label }}
            </label>
            <p class="mt-2 text-xs text-white/80" data-testid="qc-proof">Proof: {{ proofText }}</p>
            <p class="mt-1 text-xs text-white/60">Your ticks are saved on this device until the quality check is passed.</p>
          </div>

          <div class="flex flex-wrap items-start gap-2">
            <DesignButton v-if="canAct" tone="primary" :disabled="busy || actionBlocked" :reason="busy ? '' : blockReason" data-testid="advance" @click="advance">{{ busy ? 'Working…' : (nextAction?.label || 'Continue') }}</DesignButton>
            <DesignButton v-if="assignment.can_undo" tone="outline" :disabled="busy" @click="undo">Undo</DesignButton>
          </div>

          <div data-testid="printer-resources">
            <p class="text-xs text-white/70" data-testid="proof-status">Artwork: {{ assignment.artwork_available ? 'available for printing' : 'not in Printy yet' }} · Proof: <strong>{{ proofText }}</strong></p>
            <JobWorkspaceResources v-if="managedJobId" class="mt-3" :job-id="managedJobId" viewer-role="printer" :action-code="cardNextCode" @updated="refresh" />
          </div>
        </div>
      </JobDetailTimeline>

      <!-- item 1: every printer step is done; hand over with a code -->
      <div v-if="canDispatch" class="mt-5 rounded-2xl bg-ink p-5 text-paper" data-testid="printer-dispatch">
        <p class="text-lg font-bold">Hand over the parcel</p>
        <p class="mt-1 text-sm text-paper/70">All production steps are done. Give the rider a handover code and mark the job dispatched.</p>
        <div class="mt-4"><HandoverCodeForm mode="dispatch" tone="dark" :busy="busy" :error="dispatchError" @submit="dispatch" /></div>
      </div>
      <div v-else-if="delivered" class="mt-5 rounded-2xl bg-paper-2 p-5" data-testid="printer-dispatched">
        <p class="font-bold">Dispatched. Waiting for the client.</p>
        <p class="mt-1 text-sm text-ink-2">The job completes when the client types the handover code from the parcel.</p>
      </div>

      <div class="mt-5 flex flex-col gap-3">
        <!-- Outside an active step the files still live in this card. -->
        <section v-if="!timelineActive" class="rounded-2xl border border-line p-5">
          <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Artwork and proofs</p>
          <p class="mt-2 text-sm" data-testid="proof-status">Artwork: {{ assignment.artwork_available ? 'available for printing' : 'not in Printy yet' }} · Proof: <strong>{{ proofText }}</strong></p>
          <div class="mt-3 rounded-2xl bg-ink p-4 text-paper" data-testid="printer-resources">
            <JobWorkspaceResources v-if="managedJobId" :job-id="managedJobId" viewer-role="printer" :action-code="cardNextCode" @updated="refresh" />
          </div>
        </section>

        <!-- items 2 + 5: the timeline to dispatch, with budgets, recorded times and totals -->
        <section v-if="stages.length" class="rounded-2xl border border-line p-5" data-testid="printer-time">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Timeline to dispatch</p>
            <p class="text-sm"><span class="text-ink-2">Total time taken</span> <strong class="tabular-nums" data-testid="printer-total">{{ formatMinutes(totalTaken) || '0 min' }}</strong><span v-if="totalBudget" class="text-ink-2"> of {{ formatMinutes(totalBudget) }} planned</span></p>
          </div>
          <p class="mt-1 text-xs text-ink-2">
            Planned times are Printy's standard step budgets. The due date comes from the speed the client paid for<template v-if="dueDate">: <strong>{{ dateLabel(dueDate) }}</strong></template>.
          </p>
          <div class="mt-3 overflow-x-auto">
            <table class="w-full min-w-[480px] text-left text-sm">
              <thead>
                <tr class="text-xs text-ink-2">
                  <th class="py-2 pr-2">Step</th>
                  <th class="py-2 pr-2">Status</th>
                  <th class="py-2 pr-2">Planned</th>
                  <th class="py-2 pr-2">Taken</th>
                  <th class="py-2">Finished</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="stage in stages" :key="stage.key" class="border-t border-line" :class="stage.state === 'upcoming' ? 'text-ink-2' : ''" :data-testid="`time-${stage.key}`">
                  <td class="py-2 pr-2 font-semibold">{{ stage.label }}</td>
                  <td class="py-2 pr-2">{{ stageState(stage.state) }}<span v-if="stage.is_overdue" class="ml-1 font-bold text-red">· over</span></td>
                  <td class="py-2 pr-2 tabular-nums">{{ formatMinutes(stage.budget_minutes) || '—' }}</td>
                  <td class="py-2 pr-2 tabular-nums">{{ stage.state === 'upcoming' ? '—' : (formatMinutes(stage.time_taken_minutes) || '—') }}</td>
                  <td class="py-2 tabular-nums text-ink-2">{{ stampLabel(stage.completed_at) || '—' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- item 7: read-only settlement after completion -->
        <PayoutStatusCard v-if="completed && managedJobId" inset :job-id="managedJobId" :completed="true" />
        <section v-else class="rounded-2xl border border-line p-5" data-testid="printer-payout">
          <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Payout</p>
          <p class="mt-2 text-2xl font-bold tabular-nums">{{ assignment.payout_amount ? formatKSh(assignment.payout_amount) : '—' }}</p>
          <p class="text-sm text-ink-2">{{ assignment.payout_status_label || (assignment.payment_confirmed ? 'Payment confirmed' : 'Payment pending') }}</p>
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

        <OrderActivityTimeline v-if="managedJobId" class="mt-3" :order-id="managedJobId" />

        <section v-if="!completed && !delivered" class="rounded-2xl border border-line p-5">
          <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Something wrong?</p>
          <DesignButton v-if="!showReject" tone="ghost" size="sm" class="mt-2" @click="showReject = true">Report a problem with this job</DesignButton>
          <div v-else class="mt-3 flex flex-col gap-2">
            <textarea v-model="note" rows="3" placeholder="Tell the manager why this job cannot be printed." class="w-full rounded-xl border border-line bg-card px-3 py-2 text-sm outline-none focus:border-role" />
            <div><DesignButton tone="danger" size="sm" :disabled="busy || !note.trim()" @click="reject">{{ busy ? 'Sending…' : 'Send report' }}</DesignButton></div>
          </div>
        </section>
      </div>

      <div class="ticket-divider my-4" />
      <p class="flex flex-wrap items-center justify-between gap-2 text-xs"><span class="text-ink-2">Job code</span><NuxtLink :to="trackHref(statusView.code)" class="font-semibold tabular-nums tracking-wide underline-offset-2 hover:underline" data-testid="job-code-footer">{{ statusView.code }}</NuxtLink></p>
    </DesignCard>
  </div>
</template>
