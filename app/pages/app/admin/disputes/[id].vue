<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowLeft, Download } from 'lucide-vue-next'
import AdminShell from '~/components/admin/Shell.vue'
import AdminPageHeader from '~/components/admin/PageHeader.vue'
import AdminSection from '~/components/admin/Section.vue'
import AdminDetailList from '~/components/admin/DetailList.vue'
import AdminStateBlock from '~/components/admin/StateBlock.vue'
import AdminStatusBadge from '~/components/admin/StatusBadge.vue'
import AdminEventTimeline from '~/components/admin/EventTimeline.vue'
import AdminConfirmModal from '~/components/admin/ConfirmModal.vue'
import AdminSelect from '~/components/admin/Select.vue'
import DesignAlert from '~/components/design/Alert.vue'
import { useAdminDetail } from '~/composables/useAdminDetail'
import { useAdminStore } from '~/stores/admin'
import { API } from '~/shared/api-paths'
import { getApiErrorMessage } from '~/shared/api'
import { formatKSh } from '~/utils/money'
import {
  ADMIN_LIST_PATHS,
  ADMIN_ROOT,
  adminBackPath,
  adminDetailPath,
  formatAdminDateTime,
  humanizeKey,
  type AdminCrumb,
  type AdminDetailItem,
} from '~/shared/admin'

definePageMeta({ layout: false, middleware: 'proto-role' })

const route = useRoute()
const admin = useAdminStore()
const { api } = useApi()
const jobId = computed(() => String(route.params.id ?? ''))
const backTo = computed(() => adminBackPath(route.query, ADMIN_LIST_PATHS.disputes))

const { data, loading, refreshing, error, notFound, forbidden, load, refresh, retry } = useAdminDetail<Record<string, any>>({
  path: () => API.admin.disputeDetail(jobId.value),
  watchKey: () => jobId.value,
})

const title = computed(() => String(data.value?.code || data.value?.reference || `Dispute #${jobId.value}`))
useHead({ title: computed(() => `${title.value} · Disputes · Admin desk`) })

const crumbs = computed<AdminCrumb[]>(() => [
  { label: 'Admin desk', to: ADMIN_ROOT },
  { label: 'Disputes', to: backTo.value },
  { label: title.value },
])

const overviewItems = computed<AdminDetailItem[]>(() => {
  const dispute = data.value ?? {}
  const client = dispute.client_contact ?? {}
  const manager = dispute.manager_contact ?? {}
  const shop = dispute.shop_contact
  const amounts = dispute.amounts ?? {}
  return [
    { label: 'Job reference', value: dispute.code || dispute.reference, mono: true, href: adminDetailPath('jobs', dispute.job_id) },
    { label: 'Title', value: dispute.title },
    { label: 'Dispute state', badge: dispute.dispute_open ? 'disputed' : 'resolved', badgeLabel: dispute.dispute_open ? 'Open' : 'Closed' },
    { label: 'Job status', badge: dispute.job_status || dispute.status, badgeLabel: dispute.job_status_label || humanizeKey(dispute.status) },
    { label: 'Payment status', badge: dispute.payment_status, badgeLabel: dispute.payment_status_label || humanizeKey(dispute.payment_status) },
    { label: 'Exception status', value: dispute.exception_status_label || humanizeKey(dispute.exception_status) },
    { label: 'Payout hold', badge: dispute.payout_hold ? 'on_hold' : 'active', badgeLabel: dispute.payout_hold ? 'On hold' : 'No hold' },
    { label: 'Disputed at', value: formatAdminDateTime(dispute.disputed_at) },
    { label: 'Last updated', value: formatAdminDateTime(dispute.updated_at) },
    { label: 'Buyer', value: client.name || dispute.client || '—', href: client.id ? adminDetailPath('users', client.id) : null },
    { label: 'Buyer email', value: client.email },
    { label: 'Manager', value: manager.name || dispute.manager || '—', href: manager.id ? adminDetailPath('users', manager.id) : null },
    { label: 'Manager email', value: manager.email },
    { label: 'Shop', value: shop?.name || dispute.shop || '—', href: shop?.id ? adminDetailPath('shops', shop.id) : null },
    { label: 'Shop contact', value: shop ? [shop.phone, shop.email].filter(Boolean).join(' · ') : '' },
    { label: 'Client total', value: formatKSh(amounts.client_total), mono: true },
    { label: 'Manager payout', value: formatKSh(amounts.manager_payout), mono: true },
    { label: 'Shop payout', value: formatKSh(amounts.shop_payout), mono: true },
    { label: 'Printy fee', value: formatKSh(amounts.printy_fee), mono: true },
    { label: 'Dispute reason', value: dispute.reason || 'No reason recorded', wide: true },
    { label: 'Delivery address', value: dispute.delivery_address, wide: true },
  ]
})

const moneyItems = computed<AdminDetailItem[]>(() => {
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
    { label: 'Payout hold', value: Boolean(holds.payout_hold) },
    { label: 'Dispute open', value: Boolean(holds.dispute_open) },
    { label: 'Auto payouts enabled', value: money.auto_payouts_enabled === undefined ? '' : Boolean(money.auto_payouts_enabled) },
  ]
})

const files = computed<Record<string, any>[]>(() => (Array.isArray(data.value?.files) ? data.value!.files : []))
const thread = computed<Record<string, any>[]>(() => {
  const jobs = data.value?.card?.jobs
  return Array.isArray(jobs) && jobs.length && Array.isArray(jobs[0].thread) ? jobs[0].thread : []
})
const events = computed<Record<string, any>[]>(() => (Array.isArray(data.value?.events) ? data.value!.events : []))

// Resolution action
const resolutionOptions = [
  { value: 'dismiss', label: 'Dismiss dispute (clear dispute, keep funds as they are)' },
  { value: 'release', label: 'Release funds to manager and shop' },
  { value: 'refund', label: 'Refund buyer (cancel job, mark payment refunded)' },
]
const resolution = ref('dismiss')
const reason = ref('')
const resolveOpen = ref(false)
const resolveBusy = ref(false)
const resolveError = ref('')
const actionSuccess = ref('')

const reasonRequired = computed(() => resolution.value === 'release' || resolution.value === 'refund')
const confirmDisabled = computed(() => reasonRequired.value && !reason.value.trim())
const resolutionDescription = computed(() => {
  if (resolution.value === 'release') return 'This clears the dispute and releases the job payouts (or clears the hold when automatic payouts are enabled). This moves money and cannot be undone.'
  if (resolution.value === 'refund') return 'This cancels the job and marks its payment status as refunded. This is a destructive resolution and cannot be undone.'
  return 'This clears the dispute and closes it without releasing payouts. The dispute is removed from the open queue.'
})
const confirmLabel = computed(() => {
  if (resolution.value === 'release') return 'Release funds and resolve'
  if (resolution.value === 'refund') return 'Refund buyer and resolve'
  return 'Dismiss dispute'
})

function openResolve() {
  resolveError.value = ''
  actionSuccess.value = ''
  resolveOpen.value = true
}
function closeResolve() {
  if (resolveBusy.value) return
  resolveOpen.value = false
  resolveError.value = ''
}
async function confirmResolve() {
  if (resolveBusy.value || confirmDisabled.value) return
  resolveBusy.value = true
  resolveError.value = ''
  try {
    const result = await api<Record<string, any>>(API.admin.disputeResolve(jobId.value), {
      method: 'POST',
      body: { resolution: resolution.value, reason: reason.value.trim() },
    })
    resolveOpen.value = false
    const released = Array.isArray(result?.released) ? result.released.length : 0
    const parts = [`Dispute resolved: ${humanizeKey(result?.resolution || resolution.value)}.`]
    if (released) parts.push(`${released} payout${released === 1 ? '' : 's'} released.`)
    if (result?.auto_payouts) parts.push(String(result.auto_payouts))
    if (result?.status) parts.push(`Job status: ${humanizeKey(result.status)}.`)
    actionSuccess.value = parts.join(' ')
    reason.value = ''
    await load(true)
    await Promise.allSettled([admin.fetchHome(), admin.fetchReporting()])
  } catch (err: unknown) {
    resolveError.value = getApiErrorMessage(err, "We couldn't resolve this dispute.")
  } finally {
    resolveBusy.value = false
  }
}
</script>

<template>
  <AdminShell :crumbs="crumbs" :busy="loading || refreshing" @refresh="refresh">
    <div class="mb-4">
      <NuxtLink :to="backTo" class="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-2 hover:text-ink">
        <ArrowLeft class="h-3.5 w-3.5" aria-hidden="true" /> Back to disputes
      </NuxtLink>
    </div>

    <AdminStateBlock v-if="loading" kind="loading" />
    <AdminStateBlock v-else-if="notFound" kind="not-found" title="Dispute not found" :message="`No job or dispute exists with ID ${jobId}.`">
      <template #action>
        <NuxtLink :to="backTo" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-4 text-[13px] font-semibold text-ink hover:bg-paper-2">Back to disputes</NuxtLink>
      </template>
    </AdminStateBlock>
    <AdminStateBlock v-else-if="forbidden" kind="forbidden" :message="error" />
    <AdminStateBlock v-else-if="error" kind="error" :message="error" @retry="retry" />
    <template v-else-if="data">
      <AdminPageHeader eyebrow="Dispute details" :title="title" :description="data.title || 'Disputed managed job'">
        <template #actions>
          <AdminStatusBadge :status="data.is_dispute ? 'disputed' : 'resolved'" :label="data.is_dispute ? 'Dispute open' : 'Resolved'" />
          <AdminStatusBadge v-if="data.payout_hold" status="on_hold" label="Payout hold" />
        </template>
      </AdminPageHeader>

      <div class="mt-5 space-y-4">
        <DesignAlert v-if="actionSuccess" kind="success">{{ actionSuccess }}</DesignAlert>

        <AdminSection title="Dispute overview" eyebrow="Overview">
          <AdminDetailList :items="overviewItems" />
          <div class="mt-4 flex flex-wrap gap-2">
            <NuxtLink :to="adminDetailPath('jobs', data.job_id)" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-3.5 text-[13px] font-semibold text-ink hover:bg-paper-2">Open job record</NuxtLink>
          </div>
        </AdminSection>

        <AdminSection v-if="data.is_dispute" title="Resolution actions" eyebrow="Actions" description="Resolving a dispute is a financial decision recorded in the admin audit log. Confirm before submitting.">
          <div class="space-y-3">
            <AdminSelect v-model="resolution" :options="resolutionOptions" label="Resolution" :disabled="resolveBusy" />
            <label class="block">
              <span class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">
                Reason <span v-if="reasonRequired">(required)</span><span v-else>(optional)</span>
              </span>
              <textarea v-model="reason" rows="3" :disabled="resolveBusy" placeholder="Explain the evidence and why this resolution is correct" class="mt-1 w-full rounded-xl border border-line bg-card px-3 py-2 text-sm text-ink placeholder:text-ink-3 disabled:opacity-60" />
            </label>
            <button type="button" class="inline-flex h-10 items-center rounded-xl bg-ink px-4 text-sm font-semibold text-white hover:bg-ink-2 disabled:opacity-50" :disabled="resolveBusy" @click="openResolve">
              Resolve dispute
            </button>
            <p class="text-xs text-ink-2">{{ resolutionDescription }}</p>
          </div>
          <AdminConfirmModal
            :open="resolveOpen"
            :title="`${humanizeKey(resolution)} dispute?`"
            :description="resolutionDescription"
            :confirm-label="confirmLabel"
            :tone="resolution === 'dismiss' ? 'primary' : 'danger'"
            :busy="resolveBusy"
            :error="resolveError"
            :confirm-disabled="confirmDisabled"
            @confirm="confirmResolve"
            @cancel="closeResolve"
          >
            <div class="rounded-xl border border-line bg-paper-2/35 px-3.5 py-2.5 text-[13px] text-ink-2">
              <p><span class="font-semibold text-ink">Job:</span> {{ title }}</p>
              <p class="mt-1"><span class="font-semibold text-ink">Resolution:</span> {{ humanizeKey(resolution) }}</p>
              <p v-if="reason.trim()" class="mt-1"><span class="font-semibold text-ink">Reason:</span> {{ reason.trim() }}</p>
            </div>
          </AdminConfirmModal>
        </AdminSection>
        <AdminSection v-else title="Resolution" eyebrow="Actions">
          <p class="text-[13px] text-ink-2">This dispute is closed. Resolution history is shown below.</p>
        </AdminSection>

        <AdminSection title="Money summary" eyebrow="Financials">
          <AdminDetailList :items="moneyItems" :columns="2" />
        </AdminSection>

        <AdminSection title="Evidence and files" eyebrow="Evidence">
          <ul v-if="files.length" class="divide-y divide-line/70">
            <li v-for="file in files" :key="file.id" class="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
              <div class="min-w-0">
                <p class="truncate text-[13px] font-semibold text-ink">{{ file.original_filename || 'Job file' }}</p>
                <p class="mt-0.5 font-mono text-[10px] text-ink-3">{{ humanizeKey(file.file_type) }} · {{ humanizeKey(file.status) }} · {{ formatAdminDateTime(file.created_at) }}</p>
              </div>
              <a v-if="file.download_url" :href="file.download_url" target="_blank" rel="noopener noreferrer" class="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 text-xs font-semibold text-ink hover:bg-paper-2">
                <Download class="h-3.5 w-3.5" aria-hidden="true" /> Download
              </a>
            </li>
          </ul>
          <p v-else class="text-[13px] text-ink-2">No evidence files have been uploaded for this job.</p>
        </AdminSection>

        <AdminSection title="Messages and activity" eyebrow="History">
          <AdminEventTimeline :items="thread" empty-text="No messages or activity have been recorded for this job." />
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
