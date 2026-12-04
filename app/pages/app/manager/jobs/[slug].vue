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
import { isPerformableAction, performJobAction } from '~/shared/job-actions'
import { BREADCRUMB_LEAF_KEY } from '~/shared/breadcrumbs'
import { buildJobView, managerEarnings } from '~/shared/job-view'
import type { JobCardEnvelope, JobCardJob } from '~/shared/job-card'
import { useManagerStore } from '~/stores/manager'
import { formatKSh } from '~/utils/money'

definePageMeta({ layout: 'manager', middleware: 'proto-role', breadcrumb: [{ label: 'Jobs', to: '/app/manager/jobs' }] })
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
const view = computed(() => buildJobView({ card: jobCard.value, job: job.value, viewer: 'manager' }))
const thread = computed(() => [...(jobCard.value?.thread ?? [])].slice(-8).reverse())
const late = computed(() => view.value.late)
const completed = computed(() => view.value.completed)
const nextCode = computed(() => view.value.nextActionCode)
const canPerform = computed(() => Boolean(view.value.isActionNeeded && isPerformableAction(nextCode.value)))
const canDispatch = computed(() => Boolean(job.value?.payment_confirmed && (!job.value?.dispatched_at || job.value?.assignment_status === 'reassignment_required')))
const artworkWorkflow = computed(() => job.value?.artwork_workflow ?? null)
const earnings = computed(() => managerEarnings({
  settlement: manager.activeJobSettlement,
  pricing: job.value?.pricing,
  canonical: manager.activeJobCanonical as Record<string, unknown> | null,
}))
const breadcrumbLeaf = useState<string | null>(BREADCRUMB_LEAF_KEY, () => null)

watch(view, (value) => { breadcrumbLeaf.value = value.code }, { immediate: true })
onBeforeUnmount(() => { breadcrumbLeaf.value = null })

function money(value: string | null | undefined): string {
  return value ? formatKSh(value) : '—'
}

function dateLabel(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' })
}

function toggle(name: string) {
  open.value = { ...open.value, [name]: !open.value[name] }
}

async function load() {
  if (!id.value) {
    loading.value = false
    actionError.value = 'That job link is missing a valid id.'
    return
  }
  loading.value = true
  actionError.value = ''
  try {
    const envelope = await api<JobCardEnvelope>(API.managedJobs.card(id.value))
    card.value = envelope && Array.isArray(envelope.jobs) ? envelope : null
    await manager.fetchJob(id.value)
    if (!manager.productionShops.length) await manager.fetchProductionShops()
    if (manager.productionShops.length) selectedShop.value = manager.productionShops[0]?.id ?? null
    if (!card.value && !job.value) actionError.value = "We couldn't load this job card."
  } catch (caught) {
    actionError.value = getApiErrorMessage(caught, "We couldn't load this job card.")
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

async function dispatch() {
  if (!id.value || !selectedShop.value) return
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

async function markDelivered() {
  if (!id.value) return
  busy.value = true
  actionError.value = ''
  try {
    const result = await manager.markDelivered(id.value)
    if (!result) actionError.value = manager.error
    else await load()
  } finally {
    busy.value = false
  }
}

onMounted(load)
</script>

<template>
  <div>
    <NuxtLink to="/app/manager/jobs" class="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-[0.18em] text-ink-2 hover:text-role">← Back to jobs</NuxtLink>

    <div v-if="loading" class="mt-5 flex flex-col gap-3">
      <div class="h-32 animate-pulse rounded-3xl border border-line bg-card" />
      <div class="h-20 animate-pulse rounded-2xl border border-line bg-card" />
    </div>

    <DesignAlert v-else-if="!job && !jobCard" kind="error" class="mt-5">{{ actionError || 'This job is not available in your workspace.' }}</DesignAlert>

    <div v-else class="mt-5 flex flex-col gap-4">
      <DesignCard crop class="rounded-3xl p-5 md:p-8">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0">
            <DesignSectionLabel>Job card</DesignSectionLabel>
            <h1 class="mt-1 text-2xl font-bold tracking-tight md:text-3xl">{{ job?.title || jobCard?.title || 'Print job' }}</h1>
            <div class="mt-2 flex flex-wrap items-center gap-2">
              <DesignStatusPill :kind="late ? 'red' : completed ? 'gray' : 'role'" :icon="late ? 'warn' : completed ? 'check' : 'gauge'">
                {{ view.statusLabel }}
              </DesignStatusPill>
              <span class="min-w-0 truncate text-sm font-bold tabular-nums tracking-wide">{{ view.code }}</span>
            </div>
            <p class="mt-1 text-sm text-ink-2">{{ job?.client_name || jobCard?.client?.name || 'Client' }} · {{ job?.assigned_shop_name || jobCard?.shop?.name || 'Printer not assigned' }}</p>
          </div>
          <div class="text-right">
            <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Ball is with</p>
            <div class="mt-1"><DesignOwnerChip :name="view.ownerDisplay" :you="view.isActionNeeded" /></div>
          </div>
        </div>

        <div v-if="jobCard?.delivery?.address" class="mt-4 rounded-xl border border-line bg-paper-2/50 px-4 py-3 text-sm">
          <span class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Deliver to</span>
          <span class="ml-2 break-words">{{ jobCard.delivery.address }}</span>
        </div>

        <div v-if="late" class="mt-4"><DesignAlert kind="error">This job is running late. Payment stays protected while it is resolved.</DesignAlert></div>
        <div v-if="job?.artwork_missing" class="mt-4"><DesignAlert kind="warning">Artwork is still missing. Payment cannot unlock until it is approved.</DesignAlert></div>
        <div v-if="actionNote" class="mt-4"><DesignAlert kind="success">{{ actionNote }}</DesignAlert></div>
        <div v-if="actionError" class="mt-4"><DesignAlert kind="error">{{ actionError }}</DesignAlert></div>

        <JobDetailTimeline
          v-if="view.stages.length"
          class="mt-5"
          :stages="view.stages"
          :current-key="view.currentStageKey || ''"
          :completed="completed"
          viewer-role="manager"
          :note="workflow?.current?.substate || (view.isActionNeeded ? 'Action needed' : 'In progress')"
          :owner="view.ownerLabel"
          :active-title="view.nextActionLabel"
        >
          <div class="flex flex-col gap-4">
            <DesignButton v-if="canPerform" tone="primary" :disabled="busy" @click="performNext">{{ busy ? 'Working…' : (view.nextActionLabel || 'Continue') }}</DesignButton>
            <JobWorkspaceResources v-if="id" :job-id="id" viewer-role="manager" :action-code="nextCode" @updated="load" />
          </div>
        </JobDetailTimeline>
        <div v-else class="mt-5 rounded-2xl bg-ink p-5 text-paper">
          <p class="text-lg font-bold">{{ view.nextActionLabel || 'Waiting for the next update' }}</p>
          <p class="mt-1 text-sm text-paper/70">{{ job?.next_step?.explanation || 'We will show the next action here.' }}</p>
        </div>

        <div class="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-xs text-ink-2">
          <span>Job code</span>
          <span class="min-w-0 break-all font-bold tabular-nums text-ink">{{ view.code }}</span>
        </div>
      </DesignCard>

      <DesignCard v-if="canDispatch" class="p-5">
        <DesignSectionLabel>Dispatch to printer</DesignSectionLabel>
        <div class="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
          <label class="flex-1">
            <span class="mb-1 block text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Print shop</span>
            <select v-model.number="selectedShop" class="h-11 w-full rounded-xl border border-line bg-card px-3 text-sm outline-none focus:border-role">
              <option v-for="shop in manager.productionShops" :key="shop.id" :value="shop.id">{{ shop.name }}</option>
            </select>
          </label>
          <DesignButton tone="primary" :disabled="busy || !selectedShop" @click="dispatch">{{ busy ? 'Dispatching…' : 'Dispatch job' }}</DesignButton>
        </div>
      </DesignCard>

      <DesignCard class="p-5">
        <DesignSectionLabel>Artwork</DesignSectionLabel>
        <p class="mt-2 text-sm text-ink-2">{{ job?.artwork_status_label || (job?.artwork_uploaded ? 'Artwork uploaded' : 'No artwork yet') }}</p>
        <p v-if="artworkWorkflow?.stage_owner" class="mt-1 text-xs text-ink-2">Owner: {{ artworkWorkflow.stage_owner }}</p>
        <div class="mt-3 flex flex-wrap gap-2">
          <DesignButton tone="outline" size="sm" :disabled="busy" @click="artworkAction('manager_accept')">Accept artwork</DesignButton>
          <DesignButton tone="outline" size="sm" :disabled="busy" @click="artworkAction('manager_holds')">I hold the artwork</DesignButton>
          <DesignButton tone="ghost" size="sm" :disabled="busy" @click="artworkAction('manager_decline')">Request a fix</DesignButton>
          <DesignButton tone="ghost" size="sm" :disabled="busy" @click="requestArtworkConfirmation">Ask client to confirm</DesignButton>
        </div>
      </DesignCard>

      <section class="rounded-2xl border border-line bg-card">
        <button type="button" class="flex w-full items-center justify-between gap-3 px-5 py-4 text-left" :aria-expanded="open.Price" @click="toggle('Price')">
          <span><span class="font-bold">Price</span><span class="ml-2 text-sm text-ink-2">{{ earnings.clientTotal ? formatKSh(earnings.clientTotal) : 'Not priced' }}</span></span>
          <ChevronDown class="h-5 w-5 transition-transform" :class="open.Price && 'rotate-180'" aria-hidden="true" />
        </button>
        <div v-if="open.Price" class="border-t border-line px-5 py-4 text-sm">
          <p class="flex justify-between gap-3"><span class="text-ink-2">Client total</span><span class="font-semibold tabular-nums">{{ money(earnings.clientTotal) }}</span></p>
          <p v-if="earnings.productionCost" class="mt-1 flex justify-between gap-3"><span class="text-ink-2">Production cost</span><span class="font-semibold tabular-nums">{{ formatKSh(earnings.productionCost) }}</span></p>
          <p v-if="earnings.grossMargin" class="mt-1 flex justify-between gap-3"><span class="text-ink-2">Gross margin</span><span class="font-semibold tabular-nums">{{ formatKSh(earnings.grossMargin) }}</span></p>
          <p v-if="earnings.printyFee" class="mt-1 flex justify-between gap-3"><span class="text-ink-2">Printy fee</span><span class="font-semibold tabular-nums">{{ formatKSh(earnings.printyFee) }}</span></p>
          <p v-if="earnings.managerPayout" class="mt-3 flex justify-between gap-3 border-t border-line pt-3"><span class="font-bold text-ink">Your payout</span><span class="font-bold tabular-nums">{{ formatKSh(earnings.managerPayout) }}</span></p>
          <p class="mt-1 flex justify-between gap-3"><span class="text-ink-2">Payment</span><span class="font-semibold">{{ job?.payment_confirmed ? 'Paid — held in escrow' : (job?.payment_status || 'Not paid') }}</span></p>
        </div>
      </section>

      <!-- Stage timeline is rendered above as the main job card. -->

      <section class="rounded-2xl border border-line bg-card">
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

      <div v-if="!completed" class="flex flex-wrap gap-2">
        <DesignButton tone="outline" size="sm" :disabled="busy" @click="markDelivered">Mark delivered</DesignButton>
      </div>
    </div>
  </div>
</template>
