<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowLeft, Download } from 'lucide-vue-next'
import AdminShell from '~/components/admin/Shell.vue'
import AdminPageHeader from '~/components/admin/PageHeader.vue'
import AdminSection from '~/components/admin/Section.vue'
import AdminDetailList from '~/components/admin/DetailList.vue'
import AdminTable from '~/components/admin/Table.vue'
import AdminStateBlock from '~/components/admin/StateBlock.vue'
import AdminStatusBadge from '~/components/admin/StatusBadge.vue'
import AdminEventTimeline from '~/components/admin/EventTimeline.vue'
import AdminJsonDetails from '~/components/admin/JsonDetails.vue'
import AdminConfirmModal from '~/components/admin/ConfirmModal.vue'
import AdminPayoutExternalSheet from '~/components/admin/PayoutExternalSheet.vue'
import DesignAlert from '~/components/design/Alert.vue'
import { useAdminDetail } from '~/composables/useAdminDetail'
import { useAdminStore } from '~/stores/admin'
import { API } from '~/shared/api-paths'
import { getApiErrorMessage } from '~/shared/api'
import { blockerText, generateIdempotencyToken } from '~/shared/payout-run'
import { formatKSh } from '~/utils/money'
import {
  ADMIN_LIST_PATHS,
  ADMIN_ROOT,
  adminBackPath,
  adminDetailLocation,
  adminDetailPath,
  formatAdminDate,
  formatAdminDateTime,
  humanizeKey,
  type AdminColumn,
  type AdminCrumb,
  type AdminDetailItem,
} from '~/shared/admin'

definePageMeta({ layout: false, middleware: 'proto-role' })

const route = useRoute()
const admin = useAdminStore()
const { api } = useApi()
const jobId = computed(() => String(route.params.id ?? ''))
const backTo = computed(() => adminBackPath(route.query, ADMIN_LIST_PATHS.jobs))

const { data, loading, refreshing, error, notFound, forbidden, load, refresh, retry } = useAdminDetail<Record<string, any>>({
  path: () => API.admin.job(jobId.value),
  watchKey: () => jobId.value,
})

const title = computed(() => String(data.value?.reference || `Job #${jobId.value}`))
useHead({ title: computed(() => `${title.value} · Managed jobs · Admin desk`) })

const crumbs = computed<AdminCrumb[]>(() => [
  { label: 'Admin desk', to: ADMIN_ROOT },
  { label: 'Managed jobs', to: backTo.value },
  { label: title.value },
])

const cardJob = computed<Record<string, any>>(() => {
  const jobs = data.value?.card?.jobs
  return Array.isArray(jobs) && jobs.length ? jobs[0] : {}
})
const ticket = computed<Record<string, any> | null>(() => cardJob.value?.ticket ?? null)
const thread = computed<Record<string, any>[]>(() => (Array.isArray(cardJob.value?.thread) ? cardJob.value!.thread : []))
const files = computed<Record<string, any>[]>(() => (Array.isArray(data.value?.files) ? data.value!.files : []))
const events = computed<Record<string, any>[]>(() => (Array.isArray(data.value?.events) ? data.value!.events : []))
const payouts = computed<Record<string, any>[]>(() => (Array.isArray(data.value?.payouts) ? data.value!.payouts : []))
const payments = computed<Record<string, any>[]>(() => (Array.isArray(data.value?.payments) ? data.value!.payments : []))

// The job detail endpoint exposes the source quote request summary, not its
// items. Load the linked request detail through the existing admin endpoint
// so the job page can show the actual ordered print items.
const sourceRequestId = computed(() => {
  const job = data.value
  if (!job) return 0
  return Number(job.source_quote_request?.id ?? job.source_quote_request_id ?? job.source_quote?.quote_request_id ?? 0) || 0
})
const jobItems = ref<Record<string, any>[]>([])
const jobItemsLoading = ref(false)
const jobItemsError = ref('')
let jobItemsSeq = 0

async function loadJobItems() {
  const id = sourceRequestId.value
  const seq = ++jobItemsSeq
  if (!id) {
    jobItems.value = []
    jobItemsLoading.value = false
    jobItemsError.value = ''
    return
  }
  jobItemsLoading.value = true
  jobItemsError.value = ''
  try {
    const payload = await api<Record<string, any>>(API.admin.quoteRequest(id))
    if (seq !== jobItemsSeq) return
    jobItems.value = Array.isArray(payload?.items) ? payload.items : []
  } catch (err: unknown) {
    if (seq !== jobItemsSeq) return
    jobItems.value = []
    jobItemsError.value = getApiErrorMessage(err, "We couldn't load the job items for this job.")
  } finally {
    if (seq === jobItemsSeq) jobItemsLoading.value = false
  }
}

watch(sourceRequestId, () => { void loadJobItems() }, { immediate: true })

const overviewItems = computed<AdminDetailItem[]>(() => {
  const job = data.value ?? {}
  return [
    { label: 'Job reference', value: job.reference, mono: true },
    { label: 'Title', value: job.title },
    { label: 'Job status', badge: job.status, badgeLabel: job.status_label },
    { label: 'Payment status', badge: job.payment_status, badgeLabel: job.payment_status_label },
    { label: 'Assignment status', value: humanizeKey(job.assignment_status) },
    { label: 'Exception status', value: humanizeKey(job.exception_status) },
    { label: 'Current stage', value: humanizeKey(job.current_stage || cardJob.value?.stage?.label || '') },
    { label: 'Stage owner', value: humanizeKey(job.stage_owner || cardJob.value?.owner?.label || '') },
    { label: 'Urgency', value: [humanizeKey(job.urgency_type), job.urgency_multiplier ? `×${job.urgency_multiplier}` : ''].filter(Boolean).join(' · ') },
    { label: 'Fulfilment mode', value: humanizeKey(job.fulfillment_mode) },
    { label: 'Topology', value: humanizeKey(job.topology_type) },
    { label: 'Priority level', value: job.operational_priority_level },
    { label: 'Client total', value: formatKSh(job.client_total), mono: true },
    { label: 'Printy fee', value: formatKSh(job.printy_fee), mono: true },
    { label: 'Manager payout', value: formatKSh(job.manager_payout), mono: true },
    { label: 'Shop payout', value: formatKSh(job.shop_payout), mono: true },
    { label: 'Fee waived', value: Boolean(job.fee_waived) },
    { label: 'Artwork required', value: Boolean(job.artwork_required) },
    { label: 'Payout hold', badge: job.payout_hold ? 'on_hold' : 'active', badgeLabel: job.payout_hold ? 'On hold' : 'No hold' },
    { label: 'Dispute open', badge: job.dispute_open ? 'disputed' : 'clear', badgeLabel: job.dispute_open ? 'Open' : 'None' },
    { label: 'Ops review required', value: Boolean(job.ops_review_required) },
    { label: 'Production issue flag', value: Boolean(job.production_issue_flag) },
    { label: 'Delivery issue flag', value: Boolean(job.delivery_issue_flag) },
    { label: 'Late', value: job.is_late ? `Yes (${job.lateness_minutes ?? 0} minutes)` : 'No' },
    { label: 'Created', value: formatAdminDateTime(job.created_at) },
    { label: 'Updated', value: formatAdminDateTime(job.updated_at) },
    { label: 'Accepted', value: formatAdminDateTime(job.accepted_at) },
    { label: 'Payment confirmed', value: formatAdminDateTime(job.payment_confirmed_at) },
    { label: 'Dispatched', value: formatAdminDateTime(job.dispatched_at) },
    { label: 'Production started', value: formatAdminDateTime(job.production_started_at) },
    { label: 'Ready', value: formatAdminDateTime(job.ready_at) },
    { label: 'Delivered', value: formatAdminDateTime(job.delivered_at) },
    { label: 'Completed', value: formatAdminDateTime(job.completed_at) },
    { label: 'Requested deadline', value: formatAdminDateTime(job.requested_deadline) },
    { label: 'Due date', value: formatAdminDateTime(job.due_date) },
    { label: 'Disputed at', value: formatAdminDateTime(job.disputed_at) },
    { label: 'Cancelled at', value: formatAdminDateTime(job.cancelled_at) },
    { label: 'Completion method', value: humanizeKey(job.completion_method) },
    { label: 'Handover code', value: job.handover_code, mono: true },
    { label: 'Handover confirmed at', value: formatAdminDateTime(job.handover_confirmed_at) },
    { label: 'Delivery address', value: job.delivery_address, wide: true },
  ]
})

const partyItems = computed<AdminDetailItem[]>(() => {
  const job = data.value ?? {}
  const client = job.client ?? {}
  const manager = job.manager ?? {}
  const shop = job.shop
  return [
    { label: 'Buyer', value: client.name || job.client_name || '—', href: client.id ? adminDetailPath('users', client.id) : null },
    { label: 'Buyer email', value: client.email || job.client_email },
    { label: 'Buyer phone', value: client.phone },
    { label: 'Assigned manager', value: manager.name || job.manager_name || '—', href: manager.id ? adminDetailPath('users', manager.id) : null },
    { label: 'Manager email', value: manager.email || job.manager_email },
    { label: 'Assigned shop', value: shop?.name || job.shop_name || '—', href: shop?.id ? adminDetailPath('shops', shop.id) : null },
    { label: 'Shop city', value: shop?.city },
    { label: 'Created by', value: job.created_by_name, href: job.created_by_id ? adminDetailPath('users', job.created_by_id) : null },
    { label: 'Source quote request', value: job.source_quote_request?.reference || job.source_quote_request_reference, href: job.source_quote_request_id ? adminDetailPath('quote-requests', job.source_quote_request_id) : null },
    { label: 'Source quote', value: job.source_quote?.reference || job.source_quote_reference, href: job.source_quote_id ? adminDetailPath('quotes', job.source_quote_id) : null },
  ]
})

const moneySummaryItems = computed<AdminDetailItem[]>(() => {
  const money = data.value?.money_summary ?? {}
  const totals = money.totals ?? {}
  const holds = money.holds ?? {}
  return [
    { label: 'Client total', value: formatKSh(totals.client_total), mono: true },
    { label: 'Client paid', value: formatKSh(totals.client_paid), mono: true },
    { label: 'Shop payout', value: formatKSh(totals.shop_payout), mono: true },
    { label: 'Manager payout', value: formatKSh(totals.manager_payout), mono: true },
    { label: 'Printy fee', value: formatKSh(totals.printy_fee), mono: true },
    { label: 'Released', value: formatKSh(totals.released), mono: true },
    { label: 'Unallocated', value: formatKSh(totals.unallocated), mono: true },
    { label: 'Payouts within client total', value: totals.payouts_within_client_total === undefined ? '' : Boolean(totals.payouts_within_client_total) },
    { label: 'Payout hold', value: Boolean(holds.payout_hold) },
    { label: 'Lateness hold', value: holds.lateness_hold === undefined ? '' : Boolean(holds.lateness_hold) },
    { label: 'Dispute open', value: Boolean(holds.dispute_open) },
    { label: 'Rush premium', value: formatKSh(holds.rush_premium), mono: true },
    { label: 'Rush premium status', value: humanizeKey(holds.rush_premium_status) },
    { label: 'Auto payouts enabled', value: money.auto_payouts_enabled === undefined ? '' : Boolean(money.auto_payouts_enabled) },
    { label: 'Split source', value: humanizeKey(money.split_source) },
  ]
})

const custodyItems = computed<AdminDetailItem[]>(() => {
  const custody = data.value?.custody ?? {}
  const amounts = custody.amounts ?? {}
  return [
    { label: 'Custody status', badge: custody.custody_status, badgeLabel: humanizeKey(custody.custody_status) },
    { label: 'Payment status', badge: custody.payment_status, badgeLabel: humanizeKey(custody.payment_status) },
    { label: 'Payout hold', value: Boolean(custody.payout_hold) },
    { label: 'Can release', value: Boolean(custody.can_release) },
    { label: 'Client total', value: formatKSh(amounts.client_total), mono: true },
    { label: 'Manager payout', value: formatKSh(amounts.manager_payout), mono: true },
    { label: 'Shop payout', value: formatKSh(amounts.shop_payout), mono: true },
    { label: 'Printy fee', value: formatKSh(amounts.printy_fee), mono: true },
  ]
})

const paymentColumns: AdminColumn<Record<string, any>>[] = [
  { key: 'reference', label: 'Payment', primary: true },
  { key: 'status', label: 'Status' },
  { key: 'amount', label: 'Amount', align: 'right', format: (row) => formatKSh(row.amount) },
  { key: 'method', label: 'Method', format: (row) => row.method_label || humanizeKey(row.method) },
  { key: 'created_at', label: 'Date', format: (row) => formatAdminDate(row.created_at) },
]
const payoutSplit = computed(() => {
  const job = data.value ?? {}
  const totals = job.money_summary?.totals ?? {}
  const amounts = job.custody?.amounts ?? {}
  return {
    shop: totals.shop_payout ?? amounts.shop_payout ?? job.shop_payout ?? '',
    manager: totals.manager_payout ?? amounts.manager_payout ?? job.manager_payout ?? '',
    retained: job.retained_by_printy ?? job.money_summary?.retained_by_printy ?? totals.printy_fee ?? amounts.printy_fee ?? '',
    clientTotal: totals.client_total ?? amounts.client_total ?? job.client_total ?? '',
  }
})

const custodyBlockers = computed<Array<{ code?: string; detail?: string }>>(() => {
  const blockers = data.value?.custody?.release_blockers
  return Array.isArray(blockers) ? blockers : []
})

function payoutName(line: Record<string, any>) {
  return String(line.name || line.recipient_name || humanizeKey(line.role || line.recipient_role || '') || 'recipient')
}

function payoutReceipt(line: Record<string, any>) {
  return String(line.receipt || line.b2c_transaction_id || line.transfer_reference || '')
}

function payoutLineBlockedText(line: Record<string, any>) {
  const own = blockerText(Array.isArray(line.blockers) ? line.blockers : [])
  if (own) return own
  if (line.waiting_detail) return String(line.waiting_detail)
  if (line.failure_reason) return String(line.failure_reason)
  if (line.waiting_reason) return humanizeKey(line.waiting_reason)
  if (String(line.status || '').toLowerCase() !== 'released' && custodyBlockers.value.length) {
    return blockerText(custodyBlockers.value)
  }
  return ''
}

function canActOnPayout(line: Record<string, any>) {
  const status = String(line.status || '').toLowerCase()
  return status !== 'released' && status !== 'cancelled'
}

function paymentTo(row: Record<string, any>) { return adminDetailLocation('payments', row.id, route.fullPath) }

const releaseOpen = ref(false)
const releaseReason = ref('')
const actionBusy = ref(false)
const actionError = ref('')
const actionSuccess = ref('')

// Payout line actions (server-authoritative: no optimistic status updates).
const singleReleaseBusyId = ref<number | null>(null)
const payoutActionMessage = ref('')
const payoutActionError = ref('')
const externalSheetOpen = ref(false)
const externalTarget = ref<Record<string, any> | null>(null)
const externalBusy = ref(false)
const externalError = ref('')
const externalTargetLabel = computed(() => (externalTarget.value ? payoutName(externalTarget.value) : ''))

async function releaseSinglePayout(line: Record<string, any>) {
  if (singleReleaseBusyId.value !== null) return
  const id = Number(line.id ?? line.payout_id)
  if (!Number.isFinite(id) || id <= 0) return
  singleReleaseBusyId.value = id
  payoutActionMessage.value = ''
  payoutActionError.value = ''
  const token = generateIdempotencyToken('payout-single')
  try {
    const response = await api<Record<string, any>>(API.admin.payoutRunExecute, {
      method: 'POST',
      body: { payout_ids: [id], job_ids: [], idempotency_token: token },
    })
    const outcomes = Array.isArray(response?.outcomes)
      ? response.outcomes
      : (Array.isArray(response?.results) ? response.results : [])
    const outcome = outcomes[0] ?? {}
    const status = String(outcome.status || '').toLowerCase()
    const reason = String(outcome.reason || blockerText(Array.isArray(outcome.blockers) ? outcome.blockers : []) || '')
    if (status === 'rejected' || status === 'failed' || status === 'needs_review') {
      payoutActionError.value = reason || 'The server did not send this payout.'
    } else {
      payoutActionMessage.value = `Payment requested for ${payoutName(line)}. Status updates from the server.`
    }
    await load(true)
    await Promise.allSettled([admin.fetchHome(), admin.fetchReporting()])
  } catch (err: unknown) {
    payoutActionError.value = getApiErrorMessage(err, "We couldn't release this payout.")
  } finally {
    singleReleaseBusyId.value = null
  }
}

function openExternal(line: Record<string, any>) {
  externalTarget.value = line
  externalError.value = ''
  externalSheetOpen.value = true
}

function closeExternal() {
  if (externalBusy.value) return
  externalSheetOpen.value = false
  externalError.value = ''
}

async function submitExternal(reference: string) {
  if (externalBusy.value) return
  const target = externalTarget.value
  if (!target) return
  const id = Number(target.id ?? target.payout_id)
  if (!Number.isFinite(id) || id <= 0) return
  externalBusy.value = true
  externalError.value = ''
  try {
    await api(API.admin.payoutRunMarkPaidExternally, {
      method: 'POST',
      body: { payout_ids: [id], reference },
    })
    externalSheetOpen.value = false
    payoutActionError.value = ''
    payoutActionMessage.value = `Marked paid externally to ${payoutName(target)}. Status updated from the server.`
    await load(true)
    await Promise.allSettled([admin.fetchHome(), admin.fetchReporting()])
  } catch (err: unknown) {
    externalError.value = getApiErrorMessage(err, "We couldn't mark this payout paid externally.")
  } finally {
    externalBusy.value = false
  }
}

function openRelease() {
  actionError.value = ''
  actionSuccess.value = ''
  releaseReason.value = ''
  releaseOpen.value = true
}
function closeRelease() {
  if (actionBusy.value) return
  releaseOpen.value = false
  actionError.value = ''
}
async function confirmRelease() {
  if (actionBusy.value) return
  actionBusy.value = true
  actionError.value = ''
  try {
    await api(API.admin.custodyRelease(jobId.value), {
      method: 'POST',
      body: { reason: releaseReason.value.trim() },
    })
    releaseOpen.value = false
    actionSuccess.value = 'Custody released. Payouts have been recorded.'
    await load(true)
    await Promise.allSettled([admin.fetchHome(), admin.fetchReporting()])
  } catch (err: unknown) {
    actionError.value = getApiErrorMessage(err, "We couldn't release custody for this job.")
  } finally {
    actionBusy.value = false
  }
}
</script>

<template>
  <AdminShell :crumbs="crumbs" :busy="loading || refreshing" @refresh="refresh">
    <div class="mb-4">
      <NuxtLink :to="backTo" class="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-2 hover:text-ink">
        <ArrowLeft class="h-3.5 w-3.5" aria-hidden="true" /> Back to managed jobs
      </NuxtLink>
    </div>

    <AdminStateBlock v-if="loading" kind="loading" />
    <AdminStateBlock v-else-if="notFound" kind="not-found" title="Job not found" :message="`No managed job exists with ID ${jobId}.`">
      <template #action>
        <NuxtLink :to="backTo" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-4 text-[13px] font-semibold text-ink hover:bg-paper-2">Back to managed jobs</NuxtLink>
      </template>
    </AdminStateBlock>
    <AdminStateBlock v-else-if="forbidden" kind="forbidden" :message="error" />
    <AdminStateBlock v-else-if="error" kind="error" :message="error" @retry="retry" />
    <template v-else-if="data">
      <AdminPageHeader eyebrow="Job details" :title="title" :description="data.title || 'Printy managed job'">
        <template #actions>
          <AdminStatusBadge :status="data.status" :label="data.status_label" />
          <AdminStatusBadge :status="data.payment_status" :label="data.payment_status_label" />
          <AdminStatusBadge v-if="data.dispute_open" status="disputed" label="Dispute open" />
          <AdminStatusBadge v-if="data.payout_hold" status="on_hold" label="Payout hold" />
        </template>
      </AdminPageHeader>

      <div class="mt-5 space-y-4">
        <AdminSection title="Job overview" eyebrow="Overview">
          <AdminDetailList :items="overviewItems" :columns="3" />
        </AdminSection>

        <AdminSection title="Parties and source" eyebrow="People">
          <AdminDetailList :items="partyItems" />
        </AdminSection>

        <AdminSection
          title="Job items"
          eyebrow="Items"
          :description="sourceRequestId ? `Requested print items from quote request #${sourceRequestId}.` : 'Requested print items for this job.'"
        >
          <div v-if="jobItemsLoading" class="text-[13px] text-ink-2" role="status">Loading job items…</div>
          <div v-else-if="jobItemsError" class="rounded-xl border border-red/30 bg-red-soft px-3 py-2 text-[13px] text-red" role="alert">{{ jobItemsError }}</div>
          <div v-else-if="jobItems.length" class="space-y-3">
            <article v-for="item in jobItems" :key="item.id" class="rounded-xl border border-line bg-paper-2/25 p-4">
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div class="min-w-0">
                  <h3 class="text-sm font-bold text-ink">{{ item.title || item.product_name || 'Print item' }}</h3>
                  <p class="mt-0.5 font-mono text-[11px] text-ink-3">{{ humanizeKey(item.item_type) }} · Quantity {{ item.quantity }}</p>
                </div>
                <p v-if="item.line_total" class="font-mono text-sm font-semibold text-ink">{{ formatKSh(item.line_total) }}</p>
              </div>
              <dl class="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3">
                <div v-if="item.product_name"><dt class="font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-3">Product</dt><dd class="text-[12.5px] text-ink">{{ item.product_name }}</dd></div>
                <div v-if="item.paper_name"><dt class="font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-3">Paper</dt><dd class="text-[12.5px] text-ink">{{ item.paper_name }}</dd></div>
                <div v-if="item.machine_name"><dt class="font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-3">Machine</dt><dd class="text-[12.5px] text-ink">{{ item.machine_name }}</dd></div>
                <div v-if="item.sides"><dt class="font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-3">Sides</dt><dd class="text-[12.5px] text-ink">{{ humanizeKey(item.sides) }}</dd></div>
                <div v-if="item.color_mode"><dt class="font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-3">Colour</dt><dd class="text-[12.5px] text-ink">{{ item.color_mode === 'BW' ? 'Black & white' : humanizeKey(item.color_mode) }}</dd></div>
                <div v-if="item.chosen_width_mm || item.chosen_height_mm"><dt class="font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-3">Size</dt><dd class="text-[12.5px] text-ink">{{ item.chosen_width_mm }} × {{ item.chosen_height_mm }} mm</dd></div>
                <div v-if="item.spec_text" class="col-span-2 sm:col-span-3"><dt class="font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-3">Specifications</dt><dd class="whitespace-pre-wrap text-[12.5px] text-ink">{{ item.spec_text }}</dd></div>
                <div v-if="item.special_instructions" class="col-span-2 sm:col-span-3"><dt class="font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-3">Special instructions</dt><dd class="whitespace-pre-wrap text-[12.5px] text-ink">{{ item.special_instructions }}</dd></div>
              </dl>
            </article>
          </div>
          <p v-else class="text-[13px] text-ink-2">No print items are recorded for this job's source request.</p>
          <div v-if="sourceRequestId" class="mt-4">
            <NuxtLink :to="adminDetailPath('quote-requests', sourceRequestId)" class="text-[13px] font-semibold text-role-deep underline-offset-2 hover:underline">Open source quote request</NuxtLink>
          </div>
        </AdminSection>

        <AdminSection title="Production status" eyebrow="Production">
          <div class="space-y-4">
            <AdminDetailList
              :items="[
                { label: 'Current stage', value: cardJob.stage?.label || ticket?.current_stage_key || humanizeKey(data.current_stage) },
                { label: 'Stage owner', value: cardJob.owner?.label || ticket?.owner?.label },
                { label: 'Next action', value: cardJob.next_action?.label || ticket?.next_action?.label },
                { label: 'Waiting since', value: formatAdminDateTime(ticket?.waiting_since) },
                { label: 'Ticket due', value: formatAdminDateTime(ticket?.due_at) },
                { label: 'Overdue state', value: humanizeKey(ticket?.overdue_level) },
                { label: 'Progress', value: ticket?.progress?.percent !== undefined ? `${ticket.progress.percent}%` : '' },
                { label: 'Progress mode', value: humanizeKey(ticket?.progress?.mode) },
                { label: 'Intake path', value: humanizeKey(cardJob.intake_path) },
                { label: 'Internal status', value: cardJob.internal_status_label || humanizeKey(cardJob.internal_status) },
              ]"
              :columns="3"
            />
            <div v-if="Array.isArray(ticket?.stages) && ticket.stages.length">
              <p class="mb-2 font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">Ticket stages</p>
              <ol class="divide-y divide-line/70 rounded-xl border border-line bg-paper-2/20">
                <li v-for="stage in ticket.stages" :key="stage.key" class="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                  <div class="flex min-w-0 items-center gap-2">
                    <span class="font-mono text-[10px] text-ink-3">{{ ticket.stages.indexOf(stage) + 1 }}</span>
                    <span class="text-[13px] font-semibold text-ink">{{ stage.label || humanizeKey(stage.key) }}</span>
                    <AdminStatusBadge :status="stage.state" :label="humanizeKey(stage.state)" />
                  </div>
                  <div class="text-right font-mono text-[10px] text-ink-3">
                    <span v-if="stage.entered_at">In {{ formatAdminDate(stage.entered_at) }}</span>
                    <span v-if="stage.exited_at"> · Out {{ formatAdminDate(stage.exited_at) }}</span>
                  </div>
                </li>
              </ol>
            </div>
            <div class="grid gap-3 sm:grid-cols-2">
              <AdminJsonDetails :value="cardJob.workflow" summary="Workflow projection" />
              <AdminJsonDetails :value="cardJob.delivery" summary="Delivery details" />
              <AdminJsonDetails :value="data.operational_snapshot" summary="Operational snapshot" />
              <AdminJsonDetails :value="data.workflow_metadata" summary="Workflow metadata" />
              <AdminJsonDetails :value="data.relationship_snapshot" summary="Relationship snapshot" />
            </div>
          </div>
        </AdminSection>

        <AdminSection title="Money and custody" eyebrow="Financials">
          <div class="space-y-4">
            <DesignAlert v-if="actionSuccess" kind="success">{{ actionSuccess }}</DesignAlert>
            <div>
              <p class="mb-2 font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">Money summary</p>
              <AdminDetailList :items="moneySummaryItems" :columns="3" />
            </div>
            <div class="border-t border-line pt-4">
              <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">Custody</p>
                <button
                  v-if="data.custody?.can_release"
                  type="button"
                  class="inline-flex h-9 items-center rounded-xl bg-ink px-3.5 text-[13px] font-semibold text-white hover:bg-ink-2 disabled:opacity-50"
                  :disabled="actionBusy"
                  @click="openRelease"
                >
                  Release custody
                </button>
              </div>
              <AdminDetailList :items="custodyItems" :columns="2" />
              <p v-if="data.custody?.payout_hold" class="mt-2 text-xs text-amber">Custody release is blocked while the payout hold is active.</p>
            </div>
          </div>
          <AdminConfirmModal
            :open="releaseOpen"
            title="Release custody for this job?"
            description="Releasing custody creates and releases payouts for the completed job's recipients. This cannot be undone. The decision is recorded in the admin audit log."
            confirm-label="Release custody"
            tone="danger"
            :busy="actionBusy"
            :error="actionError"
            @confirm="confirmRelease"
            @cancel="closeRelease"
          >
            <label class="block">
              <span class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">Reason (optional)</span>
              <textarea v-model="releaseReason" rows="3" :disabled="actionBusy" placeholder="Optional note for the audit log" class="mt-1 w-full rounded-xl border border-line bg-card px-3 py-2 text-sm text-ink placeholder:text-ink-3 disabled:opacity-60" />
            </label>
          </AdminConfirmModal>
        </AdminSection>

        <AdminSection v-if="data.is_dispute" title="Dispute" eyebrow="Dispute">
          <AdminDetailList
            :items="[
              { label: 'Dispute state', badge: data.dispute_open ? 'disputed' : 'resolved', badgeLabel: data.dispute_open ? 'Open' : 'Resolved' },
              { label: 'Reason', value: data.dispute?.reason || 'No reason recorded' },
              { label: 'Disputed at', value: formatAdminDateTime(data.disputed_at) },
              { label: 'Payout hold', value: Boolean(data.payout_hold) },
            ]"
          />
          <div class="mt-4">
            <NuxtLink :to="adminDetailPath('disputes', data.id)" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-3.5 text-[13px] font-semibold text-ink hover:bg-paper-2">
              Open dispute record
            </NuxtLink>
          </div>
        </AdminSection>

        <AdminSection title="Payments" eyebrow="Money">
          <AdminTable v-if="payments.length" :columns="paymentColumns" :rows="payments" :row-key="(row) => row.id" :row-to="paymentTo">
            <template #cell-reference="{ row }">{{ row.reference }}</template>
            <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" :label="row.status_label" /></template>
          </AdminTable>
          <p v-else class="text-[13px] text-ink-2">No canonical payments are linked to this job.</p>
        </AdminSection>

        <AdminSection title="Payouts" eyebrow="Money">
          <div class="space-y-4">
            <div class="grid grid-cols-2 gap-3">
              <div class="min-w-0 rounded-xl border border-line bg-paper-2/30 p-3" data-testid="payout-split-shop">
                <p class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">Shop</p>
                <p class="mt-1 break-words font-mono text-sm font-semibold text-ink">{{ formatKSh(payoutSplit.shop) || '—' }}</p>
              </div>
              <div class="min-w-0 rounded-xl border border-line bg-paper-2/30 p-3" data-testid="payout-split-manager">
                <p class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">Manager</p>
                <p class="mt-1 break-words font-mono text-sm font-semibold text-ink">{{ formatKSh(payoutSplit.manager) || '—' }}</p>
              </div>
              <div class="min-w-0 rounded-xl border border-line bg-paper-2/30 p-3" data-testid="payout-split-retained">
                <p class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">Retained by Printy</p>
                <p class="mt-1 break-words font-mono text-sm font-semibold text-ink">{{ formatKSh(payoutSplit.retained) || '—' }}</p>
              </div>
              <div class="min-w-0 rounded-xl border border-line bg-paper-2/30 p-3" data-testid="payout-split-client-total">
                <p class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">Client total</p>
                <p class="mt-1 break-words font-mono text-sm font-semibold text-ink">{{ formatKSh(payoutSplit.clientTotal) || '—' }}</p>
              </div>
            </div>

            <DesignAlert v-if="payoutActionMessage" kind="success">{{ payoutActionMessage }}</DesignAlert>
            <DesignAlert v-if="payoutActionError" kind="error">{{ payoutActionError }}</DesignAlert>

            <ul v-if="payouts.length" class="space-y-3">
              <li
                v-for="line in payouts"
                :key="line.id ?? line.payout_id"
                class="min-w-0 rounded-xl border border-line bg-card p-4"
                data-testid="payout-line"
              >
                <div class="flex flex-wrap items-start justify-between gap-2">
                  <div class="min-w-0">
                    <p class="break-words text-sm font-bold text-ink">{{ payoutName(line) }}</p>
                    <p class="mt-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-3">{{ humanizeKey(line.role || line.recipient_role) }} · Payout #{{ line.id ?? line.payout_id }}</p>
                  </div>
                  <AdminStatusBadge :status="line.status" :label="humanizeKey(line.status)" />
                </div>
                <p class="mt-2 font-mono text-base font-semibold text-ink">{{ formatKSh(line.amount) || '—' }}</p>
                <p v-if="String(line.status || '').toLowerCase() === 'released' && payoutReceipt(line)" class="mt-1 break-all font-mono text-xs text-ink-2">
                  Receipt: {{ payoutReceipt(line) }}
                </p>
                <p v-if="payoutLineBlockedText(line)" class="mt-2 break-words rounded-lg border border-red/25 bg-red-soft px-2.5 py-2 text-xs text-red" role="status">
                  {{ payoutLineBlockedText(line) }}
                </p>

                <div v-if="canActOnPayout(line)" class="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <div class="min-w-0 sm:flex-1">
                    <button
                      type="button"
                      class="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-ink px-4 text-sm font-semibold text-white hover:bg-ink-2 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                      :disabled="singleReleaseBusyId === Number(line.id ?? line.payout_id)"
                      :data-testid="`payout-release-${line.id ?? line.payout_id}`"
                      @click="releaseSinglePayout(line)"
                    >
                      {{ singleReleaseBusyId === Number(line.id ?? line.payout_id) ? 'Sending…' : `Release to ${payoutName(line)}` }}
                    </button>
                    <p class="mt-1 text-[11px] text-ink-3">Sends one payment now (a fee applies per send)</p>
                  </div>
                  <button
                    type="button"
                    class="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-line bg-card px-4 text-sm font-semibold text-ink hover:bg-paper-2 disabled:opacity-50 sm:w-auto"
                    :disabled="externalBusy && externalTarget === line"
                    :data-testid="`payout-external-${line.id ?? line.payout_id}`"
                    @click="openExternal(line)"
                  >
                    Mark paid externally
                  </button>
                </div>
              </li>
            </ul>
            <p v-else class="text-[13px] text-ink-2">No payout records exist for this job yet.</p>
          </div>

          <AdminPayoutExternalSheet
            :open="externalSheetOpen"
            :recipient-label="externalTargetLabel"
            :busy="externalBusy"
            :error="externalError"
            sheet-id="job-payout-external-sheet"
            @close="closeExternal"
            @submit="submitExternal"
          />
        </AdminSection>

        <AdminSection title="Files" eyebrow="Artwork and proofs">
          <ul v-if="files.length" class="divide-y divide-line/70">
            <li v-for="file in files" :key="file.id" class="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
              <div class="min-w-0">
                <p class="truncate text-[13px] font-semibold text-ink">{{ file.original_filename || 'Job file' }}</p>
                <p class="mt-0.5 font-mono text-[10px] text-ink-3">
                  {{ humanizeKey(file.file_type) }} · {{ humanizeKey(file.status) }} · v{{ file.version }} · {{ formatAdminDateTime(file.created_at) }}
                </p>
                <p v-if="file.notes" class="mt-1 text-xs text-ink-2">{{ file.notes }}</p>
              </div>
              <a
                v-if="file.download_url"
                :href="file.download_url"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 text-xs font-semibold text-ink hover:bg-paper-2"
              >
                <Download class="h-3.5 w-3.5" aria-hidden="true" /> Download
              </a>
            </li>
          </ul>
          <p v-else class="text-[13px] text-ink-2">No files have been uploaded for this job.</p>
        </AdminSection>

        <AdminSection title="Activity thread" eyebrow="History" description="Messages, files, payments, stage changes and admin notes for this job.">
          <AdminEventTimeline :items="thread" empty-text="No activity has been recorded for this job." />
        </AdminSection>

        <AdminSection title="Status events" eyebrow="History">
          <AdminEventTimeline :items="events" empty-text="No job status events have been recorded." />
        </AdminSection>

        <AdminSection title="Admin audit history" eyebrow="History">
          <AdminEventTimeline :items="data.audit_history ?? []" empty-text="No admin decisions have been recorded for this job." />
        </AdminSection>
      </div>
    </template>
  </AdminShell>
</template>
