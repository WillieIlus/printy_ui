<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Check, ChevronDown } from 'lucide-vue-next'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import DesignCard from '~/components/design/Card.vue'
import DesignOwnerChip from '~/components/design/OwnerChip.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import DesignStatusPill from '~/components/design/StatusPill.vue'
import JobDetailTimeline from '~/components/design/job/JobDetailTimeline.vue'
import JobWorkspaceResources from '~/components/workbench/JobWorkspaceResources.vue'
import { useApi } from '~/composables/useApi'
import { getApiErrorMessage } from '~/shared/api'
import { API } from '~/shared/api-paths'
import { BREADCRUMB_LEAF_KEY } from '~/shared/breadcrumbs'
import { buildJobView } from '~/shared/job-view'
import type { JobCardEnvelope } from '~/shared/job-card'
import { usePrinterJobsStore } from '~/stores/printer-jobs'
import { formatKSh } from '~/utils/money'

definePageMeta({ layout: 'printer', middleware: 'proto-role', breadcrumb: [{ label: 'Jobs', to: '/app/printer' }] })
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
const note = ref('')
const showReject = ref(false)
const file = ref<File | null>(null)
const open = ref<Record<string, boolean>>({ Production: true })

const assignment = computed(() => printerJobs.items.find(item => item.id === id.value) ?? null)
const jobCard = computed(() => card.value?.jobs?.[0] ?? null)
const workflow = computed(() => jobCard.value?.workflow ?? null)
const view = computed(() => buildJobView({ card: jobCard.value, assignment: assignment.value, viewer: 'printer' }))
const thread = computed(() => [...(jobCard.value?.thread ?? [])].slice(-8).reverse())
const late = computed(() => view.value.late)
const completed = computed(() => view.value.completed)
const nextAction = computed(() => assignment.value?.printer_action ?? null)
const canAct = computed(() => Boolean(nextAction.value?.kind && nextAction.value.kind !== 'none') && !completed.value)
const cardNextCode = computed(() => view.value.nextActionCode)
const breadcrumbLeaf = useState<string | null>(BREADCRUMB_LEAF_KEY, () => null)

watch(view, (value) => { breadcrumbLeaf.value = value.code }, { immediate: true })
onBeforeUnmount(() => { breadcrumbLeaf.value = null })
const requiresQc = computed(() => cardNextCode.value === 'pass_qc' || nextAction.value?.stage_key === 'quality_check')
const qcChecks = ref(['Colour matches approved proof', 'Trim & alignment correct', 'Finishing is clean', 'Quantity verified', 'Packed & labelled'].map(label => ({ label, ok: false })))
const qcReady = computed(() => qcChecks.value.every(item => item.ok))

function toggle(name: string) {
  open.value = { ...open.value, [name]: !open.value[name] }
}

function dateLabel(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' })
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
    if (row) {
      const envelope = await api<JobCardEnvelope>(API.managedJobs.card(row.managed_job))
      card.value = envelope && Array.isArray(envelope.jobs) ? envelope : null
    }
    if (!row) error.value = 'This job is not assigned to your shop.'
  } catch (caught) {
    error.value = getApiErrorMessage(caught, "We couldn't load this job card.")
  } finally {
    loading.value = false
  }
}

async function advance() {
  if (!assignment.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    await printerJobs.advance(assignment.value)
    if (printerJobs.error) error.value = printerJobs.error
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

async function uploadProof() {
  if (!assignment.value || !file.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const form = new FormData()
    form.append('file', file.value)
    form.append('file_type', 'proof')
    await api(API.managedJobs.proofs(assignment.value.managed_job), { method: 'POST', body: form })
    file.value = null
    await printerJobs.load({ silent: true })
  } catch (caught) {
    error.value = getApiErrorMessage(caught, "We couldn't upload that proof.")
  } finally {
    busy.value = false
  }
}

onMounted(load)
</script>

<template>
  <div>
    <NuxtLink to="/app/printer" class="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-[0.18em] text-ink-2 hover:text-role">← Back to jobs</NuxtLink>

    <div v-if="loading" class="mt-5 flex flex-col gap-3">
      <div class="h-32 animate-pulse rounded-3xl border border-line bg-card" />
      <div class="h-20 animate-pulse rounded-2xl border border-line bg-card" />
    </div>

    <DesignAlert v-else-if="!assignment" kind="error" class="mt-5">{{ error || 'This job is not assigned to your shop.' }}</DesignAlert>

    <div v-else class="mt-5 flex flex-col gap-4">
      <DesignCard crop class="rounded-3xl p-5 md:p-8">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0">
            <DesignSectionLabel>Job card</DesignSectionLabel>
            <h1 class="mt-1 text-2xl font-bold tracking-tight md:text-3xl">{{ assignment.title || jobCard?.title || 'Print job' }}</h1>
            <div class="mt-2 flex flex-wrap items-center gap-2">
              <DesignStatusPill :kind="late ? 'red' : completed ? 'gray' : 'role'" :icon="late ? 'warn' : completed ? 'check' : 'gauge'">
                {{ view.statusLabel }}
              </DesignStatusPill>
              <span class="min-w-0 truncate text-sm font-bold tabular-nums tracking-wide">{{ view.code }}</span>
            </div>
            <p class="mt-1 text-sm text-ink-2">{{ assignment.shop_name || 'Your shop' }}</p>
          </div>
          <div class="text-right">
            <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Ball is with</p>
            <div class="mt-1"><DesignOwnerChip :name="view.ownerDisplay" :you="canAct" /></div>
          </div>
        </div>

        <div v-if="jobCard?.delivery?.address" class="mt-4 rounded-xl border border-line bg-paper-2/50 px-4 py-3 text-sm">
          <span class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Deliver to</span>
          <span class="ml-2 break-words">{{ jobCard.delivery.address }}</span>
        </div>

        <div v-if="late" class="mt-4"><DesignAlert kind="error">This job is running late.</DesignAlert></div>
        <div v-if="printerJobs.pendingCount" class="mt-4"><DesignAlert kind="warning">{{ printerJobs.pendingCount }} update{{ printerJobs.pendingCount === 1 ? '' : 's' }} waiting to send. Nothing was lost. We retry automatically.</DesignAlert></div>
        <div v-if="error" class="mt-4"><DesignAlert kind="error">{{ error }}</DesignAlert></div>

        <JobDetailTimeline
          v-if="view.stages.length"
          class="mt-5"
          :stages="view.stages"
          :current-key="view.currentStageKey || ''"
          :completed="completed"
          viewer-role="printer"
          :note="canAct ? 'Action needed' : 'In progress'"
          :owner="view.ownerLabel"
          :active-title="view.nextActionLabel || nextAction?.label || ''"
        >
          <div class="flex flex-col gap-4">
            <div v-if="requiresQc" class="rounded-xl border border-white/20 p-4">
              <p class="text-sm font-semibold">QC sign-off — {{ qcChecks.filter(item => item.ok).length }} / 5</p>
              <label v-for="item in qcChecks" :key="item.label" class="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-white/90">
                <input v-model="item.ok" type="checkbox" class="size-5 accent-blue-600"> {{ item.label }}
              </label>
              <p class="mt-2 text-xs text-white/70">Complete each inspection before passing QC. The server records the stage transition; these ticks reset if you reload.</p>
            </div>
            <div class="flex flex-wrap gap-2">
              <DesignButton v-if="canAct" tone="primary" :disabled="busy || (requiresQc && !qcReady)" @click="advance">{{ busy ? 'Working…' : (nextAction?.label || 'Continue') }}</DesignButton>
              <DesignButton v-if="assignment.can_undo" tone="outline" :disabled="busy" @click="undo">Undo</DesignButton>
            </div>
            <JobWorkspaceResources v-if="assignment" :job-id="assignment.managed_job" viewer-role="printer" :action-code="cardNextCode" @updated="load" />
          </div>
        </JobDetailTimeline>
        <div v-else class="mt-5 rounded-2xl bg-ink p-5 text-paper">
          <p class="text-lg font-bold">{{ canAct ? (nextAction?.label || view.nextActionLabel) : (completed ? 'Job complete' : view.nextActionLabel || 'Waiting') }}</p>
          <p class="mt-1 text-sm text-paper/70">{{ canAct ? `Stage: ${view.stageLabel}` : 'We will show the next action here.' }}</p>
        </div>

        <div class="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-xs text-ink-2">
          <span>Job code</span>
          <span class="min-w-0 break-all font-bold tabular-nums text-ink">{{ view.code }}</span>
        </div>
      </DesignCard>

      <DesignCard class="p-5">
        <DesignSectionLabel>Payout</DesignSectionLabel>
        <p class="mt-2 text-2xl font-bold tabular-nums">{{ assignment.payout_amount ? formatKSh(assignment.payout_amount) : '—' }}</p>
        <p class="text-sm text-ink-2">{{ assignment.payout_status_label || (assignment.payment_confirmed ? 'Payment confirmed' : 'Payment pending') }}</p>
      </DesignCard>

      <!-- Stage timeline is rendered above as the main job card. -->

      <DesignCard class="p-5">
        <DesignSectionLabel>Artwork and proofs</DesignSectionLabel>
        <p class="mt-2 text-sm text-ink-2">{{ assignment.artwork_available ? 'Artwork is available for printing.' : 'Artwork is not available yet.' }}</p>
        <p class="mt-1 text-sm text-ink-2">Proof status: {{ assignment.proof_status || 'none' }}</p>
        <div class="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <input type="file" accept=".pdf,.ai,.png,.jpg,.jpeg" class="text-sm" @change="file = ($event.target as HTMLInputElement).files?.[0] ?? null">
          <DesignButton tone="outline" size="sm" :disabled="busy || !file" @click="uploadProof">{{ busy ? 'Uploading…' : 'Upload proof' }}</DesignButton>
        </div>
      </DesignCard>

      <section class="rounded-2xl border border-line bg-card">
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

      <DesignCard class="p-5">
        <DesignSectionLabel>Something wrong?</DesignSectionLabel>
        <DesignButton v-if="!showReject" tone="ghost" size="sm" class="mt-2" @click="showReject = true">Report a problem with this job</DesignButton>
        <div v-else class="mt-3 flex flex-col gap-2">
          <textarea v-model="note" rows="3" placeholder="Tell the manager why this job cannot be printed." class="w-full rounded-xl border border-line bg-card px-3 py-2 text-sm outline-none focus:border-role" />
          <div><DesignButton tone="danger" size="sm" :disabled="busy || !note.trim()" @click="reject">{{ busy ? 'Sending…' : 'Send report' }}</DesignButton></div>
        </div>
      </DesignCard>
    </div>
  </div>
</template>
