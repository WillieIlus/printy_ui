<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowLeft } from 'lucide-vue-next'
import AdminShell from '~/components/admin/Shell.vue'
import AdminPageHeader from '~/components/admin/PageHeader.vue'
import AdminSection from '~/components/admin/Section.vue'
import AdminDetailList from '~/components/admin/DetailList.vue'
import AdminStateBlock from '~/components/admin/StateBlock.vue'
import AdminStatusBadge from '~/components/admin/StatusBadge.vue'
import AdminEventTimeline from '~/components/admin/EventTimeline.vue'
import AdminConfirmModal from '~/components/admin/ConfirmModal.vue'
import AdminJsonDetails from '~/components/admin/JsonDetails.vue'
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
const payoutId = computed(() => String(route.params.id ?? ''))
const backTo = computed(() => adminBackPath(route.query, ADMIN_LIST_PATHS.payouts))

const { data, loading, refreshing, error, notFound, forbidden, load, refresh, retry } = useAdminDetail<Record<string, any>>({
  path: () => API.admin.payout(payoutId.value),
  watchKey: () => payoutId.value,
})

const title = computed(() => `Payout #${payoutId.value}`)
useHead({ title: computed(() => `${title.value} · Payouts · Admin desk`) })

const crumbs = computed<AdminCrumb[]>(() => [
  { label: 'Admin desk', to: ADMIN_ROOT },
  { label: 'Payouts', to: backTo.value },
  { label: title.value },
])

const overviewItems = computed<AdminDetailItem[]>(() => {
  const payout = data.value ?? {}
  const recipient = payout.recipient ?? {}
  return [
    { label: 'Payout ID', value: payout.id, mono: true },
    { label: 'Status', badge: payout.status, badgeLabel: humanizeKey(payout.status) },
    { label: 'Amount', value: formatKSh(payout.amount), mono: true },
    { label: 'Currency', value: payout.currency },
    { label: 'Recipient role', value: humanizeKey(payout.recipient_role) },
    { label: 'Recipient', value: recipient.name || payout.recipient_name || '—', href: recipient.id ? adminDetailPath('users', recipient.id) : null },
    { label: 'Recipient email', value: recipient.email || payout.recipient_email },
    { label: 'Recipient phone', value: recipient.phone || payout.recipient_phone },
    { label: 'Related job', value: payout.job_reference || payout.job?.managed_reference, href: payout.job_id ? adminDetailPath('jobs', payout.job_id) : null },
    { label: 'Job title', value: payout.job?.title },
    { label: 'Job status', badge: payout.job?.status, badgeLabel: payout.job?.status_label || humanizeKey(payout.job?.status) },
    { label: 'Job payment status', badge: payout.job?.payment_status, badgeLabel: payout.job?.payment_status_label || humanizeKey(payout.job?.payment_status) },
    { label: 'Disbursement mode', value: humanizeKey(payout.disbursement_mode) },
    { label: 'Transfer reference', value: payout.transfer_reference, mono: true },
    { label: 'Release reference', value: payout.release_reference, mono: true },
    { label: 'Failure reason', value: payout.failure_reason, wide: true },
    { label: 'Failed at', value: formatAdminDateTime(payout.failed_at) },
    { label: 'Waiting reason', value: payout.waiting_reason },
    { label: 'Waiting detail', value: payout.waiting_detail, wide: true },
    { label: 'Attempt count', value: payout.attempt_count },
    { label: 'Next attempt at', value: formatAdminDateTime(payout.next_attempt_at) },
    { label: 'Sent at', value: formatAdminDateTime(payout.sent_at) },
    { label: 'Released at', value: formatAdminDateTime(payout.released_at) },
    { label: 'Released by', value: payout.released_by },
    { label: 'Reviewed at', value: formatAdminDateTime(payout.reviewed_at) },
    { label: 'Reviewed by', value: payout.reviewed_by_name },
    { label: 'B2C conversation ID', value: payout.b2c_conversation_id, mono: true },
    { label: 'Idempotency key', value: payout.idempotency_key, mono: true, wide: true },
    { label: 'Created', value: formatAdminDateTime(payout.created_at) },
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

// Retry
const retryOpen = ref(false)
const retryReason = ref('')
const retryBusy = ref(false)
const retryError = ref('')
const actionSuccess = ref('')

function openRetry() {
  retryError.value = ''
  actionSuccess.value = ''
  retryReason.value = ''
  retryOpen.value = true
}
function closeRetry() {
  if (retryBusy.value) return
  retryOpen.value = false
  retryError.value = ''
}
async function confirmRetry() {
  if (retryBusy.value) return
  if (!retryReason.value.trim()) {
    retryError.value = 'A reason is required.'
    return
  }
  retryBusy.value = true
  retryError.value = ''
  try {
    await api(API.admin.payoutRetry(payoutId.value), { method: 'POST', body: { reason: retryReason.value.trim() } })
    retryOpen.value = false
    actionSuccess.value = 'Payout queued for retry.'
    await load(true)
    await Promise.allSettled([admin.fetchHome(), admin.fetchReporting()])
  } catch (err: unknown) {
    retryError.value = getApiErrorMessage(err, "We couldn't retry this payout.")
  } finally {
    retryBusy.value = false
  }
}

// Approve review
const approveOpen = ref(false)
const approveAmount = ref('')
const approveReason = ref('')
const approveNotPaid = ref(false)
const approveBusy = ref(false)
const approveError = ref('')

function openApprove() {
  approveError.value = ''
  actionSuccess.value = ''
  approveAmount.value = String(data.value?.amount || '')
  approveReason.value = ''
  approveNotPaid.value = false
  approveOpen.value = true
}
function closeApprove() {
  if (approveBusy.value) return
  approveOpen.value = false
  approveError.value = ''
}
async function confirmApprove() {
  if (approveBusy.value) return
  if (!approveReason.value.trim()) {
    approveError.value = 'A reason is required.'
    return
  }
  if (!approveAmount.value.trim()) {
    approveError.value = 'Type the payout amount to confirm it.'
    return
  }
  approveBusy.value = true
  approveError.value = ''
  try {
    await api(API.admin.payoutApprove(payoutId.value), {
      method: 'POST',
      body: {
        confirm_amount: approveAmount.value.trim(),
        reason: approveReason.value.trim(),
        confirm_not_paid: approveNotPaid.value,
      },
    })
    approveOpen.value = false
    actionSuccess.value = 'Payout review approved and returned to the queue.'
    await load(true)
    await Promise.allSettled([admin.fetchHome(), admin.fetchReporting()])
  } catch (err: unknown) {
    approveError.value = getApiErrorMessage(err, "We couldn't approve this payout review.")
  } finally {
    approveBusy.value = false
  }
}
</script>

<template>
  <AdminShell :crumbs="crumbs" :busy="loading || refreshing" @refresh="refresh">
    <div class="mb-4">
      <NuxtLink :to="backTo" class="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-2 hover:text-ink">
        <ArrowLeft class="h-3.5 w-3.5" aria-hidden="true" /> Back to payouts
      </NuxtLink>
    </div>

    <AdminStateBlock v-if="loading" kind="loading" />
    <AdminStateBlock v-else-if="notFound" kind="not-found" title="Payout not found" :message="`No payout exists with ID ${payoutId}.`">
      <template #action>
        <NuxtLink :to="backTo" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-4 text-[13px] font-semibold text-ink hover:bg-paper-2">Back to payouts</NuxtLink>
      </template>
    </AdminStateBlock>
    <AdminStateBlock v-else-if="forbidden" kind="forbidden" :message="error" />
    <AdminStateBlock v-else-if="error" kind="error" :message="error" @retry="retry" />
    <template v-else-if="data">
      <AdminPageHeader eyebrow="Payout details" :title="title" :description="data.description || 'Payout record'">
        <template #actions>
          <AdminStatusBadge :status="data.status" :label="humanizeKey(data.status)" />
        </template>
      </AdminPageHeader>

      <div class="mt-5 space-y-4">
        <DesignAlert v-if="actionSuccess" kind="success">{{ actionSuccess }}</DesignAlert>

        <AdminSection title="Payout overview" eyebrow="Overview">
          <AdminDetailList :items="overviewItems" />
        </AdminSection>

        <AdminSection v-if="data.can_retry || data.can_approve" title="Administrative actions" eyebrow="Actions" description="Actions use the existing super-admin payout endpoints and are written to the admin audit log.">
          <div class="space-y-3">
            <div v-if="data.can_retry" class="rounded-xl border border-red/30 bg-red-soft/50 p-4">
              <p class="text-sm font-semibold text-ink">Failed payout</p>
              <p class="mt-1 text-xs text-ink-2">{{ data.failure_reason || 'This payout failed and can be queued for another round of attempts.' }}</p>
              <button type="button" class="mt-3 inline-flex h-10 items-center rounded-xl bg-ink px-4 text-sm font-semibold text-white hover:bg-ink-2 disabled:opacity-50" :disabled="retryBusy" @click="openRetry">
                Retry payout
              </button>
            </div>
            <div v-if="data.can_approve" class="rounded-xl border border-amber/30 bg-amber-soft/50 p-4">
              <p class="text-sm font-semibold text-ink">Payout needs review</p>
              <p class="mt-1 text-xs text-ink-2">{{ data.waiting_detail || humanizeKey(data.waiting_reason) || 'Review this payout before any further money moves.' }}</p>
              <button type="button" class="mt-3 inline-flex h-10 items-center rounded-xl bg-ink px-4 text-sm font-semibold text-white hover:bg-ink-2 disabled:opacity-50" :disabled="approveBusy" @click="openApprove">
                Approve payout review
              </button>
            </div>
          </div>

          <AdminConfirmModal
            :open="retryOpen"
            title="Retry this declined payout?"
            description="The payout moves back to pending for a fresh round of bounded attempts. A reason is required and recorded in the audit log."
            confirm-label="Retry payout"
            :busy="retryBusy"
            :error="retryError"
            :confirm-disabled="!retryReason.trim()"
            @confirm="confirmRetry"
            @cancel="closeRetry"
          >
            <label class="block">
              <span class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">Reason (required)</span>
              <textarea v-model="retryReason" rows="3" :disabled="retryBusy" placeholder="Why should this payout be retried?" class="mt-1 w-full rounded-xl border border-line bg-card px-3 py-2 text-sm text-ink placeholder:text-ink-3 disabled:opacity-60" />
            </label>
          </AdminConfirmModal>

          <AdminConfirmModal
            :open="approveOpen"
            title="Approve payout review"
            description="Approving waives the reviewed block for this payout only and returns it to pending. Confirm the exact amount and record a reason."
            confirm-label="Approve review"
            :busy="approveBusy"
            :error="approveError"
            :confirm-disabled="!approveReason.trim() || !approveAmount.trim()"
            @confirm="confirmApprove"
            @cancel="closeApprove"
          >
            <div class="space-y-3">
              <label class="block">
                <span class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">Confirm payout amount (required)</span>
                <input v-model="approveAmount" type="text" inputmode="decimal" :disabled="approveBusy" class="mt-1 h-10 w-full rounded-xl border border-line bg-card px-3 font-mono text-sm text-ink disabled:opacity-60">
              </label>
              <label class="block">
                <span class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">Reason (required)</span>
                <textarea v-model="approveReason" rows="2" :disabled="approveBusy" placeholder="Why is this payout safe to send?" class="mt-1 w-full rounded-xl border border-line bg-card px-3 py-2 text-sm text-ink placeholder:text-ink-3 disabled:opacity-60" />
              </label>
              <label class="flex items-start gap-2 text-[13px] text-ink-2">
                <input v-model="approveNotPaid" type="checkbox" :disabled="approveBusy" class="mt-0.5 h-4 w-4 rounded border-line">
                <span>I checked the M-Pesa statement and confirmed the money has <strong class="font-semibold text-ink">not</strong> already been paid (required when the money may have moved).</span>
              </label>
            </div>
          </AdminConfirmModal>
        </AdminSection>
        <AdminSection v-else title="Administrative actions" eyebrow="Actions">
          <p class="text-[13px] text-ink-2">No administrative actions are available for a payout with status “{{ humanizeKey(data.status) }}”.</p>
        </AdminSection>

        <AdminSection title="Job money summary" eyebrow="Job">
          <AdminDetailList :items="moneyItems" :columns="2" />
          <div class="mt-3">
            <NuxtLink v-if="data.job_id" :to="adminDetailPath('jobs', data.job_id)" class="text-[13px] font-semibold text-role-deep underline-offset-2 hover:underline">Open related job</NuxtLink>
          </div>
        </AdminSection>

        <AdminSection title="Payout audit log" eyebrow="History">
          <AdminEventTimeline :items="Array.isArray(data.audit_log) ? data.audit_log : []" empty-text="No payout state transitions have been recorded." />
        </AdminSection>

        <AdminSection title="Admin audit history" eyebrow="History">
          <AdminEventTimeline :items="data.audit_history ?? []" empty-text="No admin decisions have been recorded for this payout." />
        </AdminSection>

        <AdminSection title="Provider response" eyebrow="Raw data">
          <AdminJsonDetails :value="data.provider_response" summary="View provider response" />
          <AdminJsonDetails :value="data.metadata" summary="View payout metadata" class="mt-2" />
        </AdminSection>
      </div>
    </template>
  </AdminShell>
</template>
