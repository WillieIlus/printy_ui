<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowLeft } from 'lucide-vue-next'
import AdminShell from '~/components/admin/Shell.vue'
import AdminPageHeader from '~/components/admin/PageHeader.vue'
import AdminSection from '~/components/admin/Section.vue'
import AdminDetailList from '~/components/admin/DetailList.vue'
import AdminTable from '~/components/admin/Table.vue'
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
const paymentId = computed(() => String(route.params.id ?? ''))
const backTo = computed(() => adminBackPath(route.query, ADMIN_LIST_PATHS.payments))

const { data, loading, refreshing, error, notFound, forbidden, load, refresh, retry } = useAdminDetail<Record<string, any>>({
  path: () => API.admin.payment(paymentId.value),
  watchKey: () => paymentId.value,
})

const title = computed(() => String(data.value?.reference || `Payment #${paymentId.value}`))
useHead({ title: computed(() => `${title.value} · Payments · Admin desk`) })

const crumbs = computed<AdminCrumb[]>(() => [
  { label: 'Admin desk', to: ADMIN_ROOT },
  { label: 'Payments', to: backTo.value },
  { label: title.value },
])

const overviewItems = computed<AdminDetailItem[]>(() => {
  const payment = data.value ?? {}
  const payer = payment.payer ?? {}
  return [
    { label: 'Payment ID', value: payment.id, mono: true },
    { label: 'Reference', value: payment.reference, mono: true },
    { label: 'Status', badge: payment.status, badgeLabel: payment.status_label },
    { label: 'Canonical state', value: payment.state_label || humanizeKey(payment.state) },
    { label: 'Amount', value: formatKSh(payment.amount), mono: true },
    { label: 'Expected amount', value: formatKSh(payment.expected_amount), mono: true },
    { label: 'Received amount', value: formatKSh(payment.received_amount), mono: true },
    { label: 'Currency', value: payment.currency },
    { label: 'Method', value: payment.method_label || humanizeKey(payment.method) },
    { label: 'Provider', value: payment.provider },
    { label: 'Account reference', value: payment.account_reference, mono: true },
    { label: 'M-Pesa receipt', value: payment.mpesa_receipt_number, mono: true },
    { label: 'Payer phone', value: payment.payer_phone || payer.phone, mono: true },
    { label: 'Payer', value: payer.name || payment.payer_name || '—', href: payer.id ? adminDetailPath('users', payer.id) : null },
    { label: 'Payer email', value: payer.email || payment.payer_email },
    { label: 'Related quote', value: payment.quote_reference, href: payment.quote_id ? adminDetailPath('quotes', payment.quote_id) : null },
    { label: 'Related request', value: payment.quote_request_reference, href: payment.quote_request_id ? adminDetailPath('quote-requests', payment.quote_request_id) : null },
    { label: 'Related job', value: payment.managed_job_reference, href: payment.managed_job_id ? adminDetailPath('jobs', payment.managed_job_id) : null },
    { label: 'Created', value: formatAdminDateTime(payment.created_at) },
    { label: 'Updated', value: formatAdminDateTime(payment.updated_at) },
    { label: 'Confirmed', value: formatAdminDateTime(payment.confirmed_at) },
  ]
})

const custodyItems = computed<AdminDetailItem[]>(() => {
  const custody = data.value?.custody
  const job = data.value?.managed_job
  if (!custody || !job) return []
  const amounts = custody.amounts ?? {}
  return [
    { label: 'Job', value: job.managed_reference, href: adminDetailPath('jobs', job.id) },
    { label: 'Job status', badge: job.status, badgeLabel: job.status_label },
    { label: 'Payment status', badge: job.payment_status, badgeLabel: job.payment_status_label },
    { label: 'Custody status', badge: custody.custody_status, badgeLabel: humanizeKey(custody.custody_status) },
    { label: 'Payout hold', value: Boolean(custody.payout_hold) },
    { label: 'Can release', value: Boolean(custody.can_release) },
    { label: 'Client total', value: formatKSh(amounts.client_total), mono: true },
    { label: 'Shop payout', value: formatKSh(amounts.shop_payout), mono: true },
    { label: 'Manager payout', value: formatKSh(amounts.manager_payout), mono: true },
    { label: 'Printy fee', value: formatKSh(amounts.printy_fee), mono: true },
  ]
})

const refundItems = computed<AdminDetailItem[]>(() => {
  const refund = data.value?.refund ?? {}
  return [
    { label: 'Refund recorded on job', value: refund.refunded === undefined ? '—' : Boolean(refund.refunded) },
    { label: 'Job payment status', value: humanizeKey(refund.job_payment_status) },
    { label: 'Job status', value: humanizeKey(refund.job_status) },
    { label: 'Dispute open', value: refund.dispute_open === undefined ? '—' : Boolean(refund.dispute_open) },
    { label: 'Refund API', value: refund.refund_supported === false ? 'Not available through the admin API' : 'Supported', wide: true },
  ]
})

const stkColumns: AdminColumn<Record<string, any>>[] = [
  { key: 'id', label: 'STK request', primary: true, format: (row) => `STK request #${row.id}` },
  { key: 'status', label: 'Status' },
  { key: 'amount', label: 'Amount', align: 'right', format: (row) => formatKSh(row.amount) },
  { key: 'phone_number', label: 'Phone', hideOnMobile: true },
  { key: 'requested_at', label: 'Requested', format: (row) => formatAdminDate(row.requested_at) },
]
const relatedPaymentColumns: AdminColumn<Record<string, any>>[] = [
  { key: 'reference', label: 'Payment', primary: true },
  { key: 'status', label: 'Status' },
  { key: 'amount', label: 'Amount', align: 'right', format: (row) => formatKSh(row.amount) },
  { key: 'created_at', label: 'Date', format: (row) => formatAdminDate(row.created_at) },
]
const payoutColumns: AdminColumn<Record<string, any>>[] = [
  { key: 'reference', label: 'Payout', primary: true, format: (row) => `Payout #${row.id}` },
  { key: 'recipient_role', label: 'Recipient', format: (row) => humanizeKey(row.recipient_role) },
  { key: 'status', label: 'Status' },
  { key: 'amount', label: 'Amount', align: 'right', format: (row) => formatKSh(row.amount) },
]

function paymentTo(row: Record<string, any>) { return adminDetailLocation('payments', row.id, route.fullPath) }
function payoutTo(row: Record<string, any>) { return adminDetailLocation('payouts', row.id, route.fullPath) }

// Resolve payment review
const reviewOpen = ref(false)
const reviewResolution = ref<'confirm_paid' | 'mark_failed'>('confirm_paid')
const reviewReason = ref('')
const reviewReceipt = ref('')
const reviewAmount = ref('')
const reviewOverrideReason = ref('')
const reviewBusy = ref(false)
const reviewError = ref('')
const actionSuccess = ref('')

const reviewOptions = [
  { value: 'confirm_paid', label: 'Confirm paid (money received)' },
  { value: 'mark_failed', label: 'Mark failed (close review as failed)' },
]
const reviewDisabled = computed(() => {
  if (!reviewReason.value.trim()) return true
  if (reviewResolution.value === 'confirm_paid' && (!reviewReceipt.value.trim() || !reviewAmount.value.trim())) return true
  return false
})

function openReview() {
  reviewError.value = ''
  actionSuccess.value = ''
  reviewResolution.value = 'confirm_paid'
  reviewReason.value = ''
  reviewReceipt.value = String(data.value?.mpesa_receipt_number || '')
  reviewAmount.value = String(data.value?.expected_amount || data.value?.amount || '')
  reviewOverrideReason.value = ''
  reviewOpen.value = true
}
function closeReview() {
  if (reviewBusy.value) return
  reviewOpen.value = false
  reviewError.value = ''
}
async function confirmReview() {
  if (reviewBusy.value || reviewDisabled.value) return
  reviewBusy.value = true
  reviewError.value = ''
  try {
    const body: Record<string, unknown> = {
      resolution: reviewResolution.value,
      reason: reviewReason.value.trim(),
    }
    if (reviewResolution.value === 'confirm_paid') {
      body.receipt_number = reviewReceipt.value.trim()
      body.amount = reviewAmount.value.trim()
      if (reviewOverrideReason.value.trim()) body.override_reason = reviewOverrideReason.value.trim()
    }
    await api(API.admin.paymentResolveReview(paymentId.value), { method: 'POST', body })
    reviewOpen.value = false
    actionSuccess.value = reviewResolution.value === 'confirm_paid'
      ? 'Payment review resolved as paid.'
      : 'Payment review resolved as failed.'
    await load(true)
    await Promise.allSettled([admin.fetchHome(), admin.fetchReporting()])
  } catch (err: unknown) {
    reviewError.value = getApiErrorMessage(err, "We couldn't resolve this payment review.")
  } finally {
    reviewBusy.value = false
  }
}

// Recovery query
const recoverOpen = ref(false)
const recoverReason = ref('')
const recoverBusy = ref(false)
const recoverError = ref('')

function openRecover() {
  recoverError.value = ''
  actionSuccess.value = ''
  recoverReason.value = ''
  recoverOpen.value = true
}
function closeRecover() {
  if (recoverBusy.value) return
  recoverOpen.value = false
  recoverError.value = ''
}
async function confirmRecover() {
  if (recoverBusy.value) return
  recoverBusy.value = true
  recoverError.value = ''
  try {
    const result = await api<Record<string, any>>(API.admin.paymentRecover(paymentId.value), {
      method: 'POST',
      body: { reason: recoverReason.value.trim() },
    })
    recoverOpen.value = false
    const outcome = humanizeKey(result?.outcome) || 'Checked'
    actionSuccess.value = `M-Pesa check completed: ${outcome}${result?.detail ? ` — ${result.detail}` : ''}. Current status: ${humanizeKey(result?.payment_status)}.`
    await load(true)
    await Promise.allSettled([admin.fetchHome(), admin.fetchReporting()])
  } catch (err: unknown) {
    recoverError.value = getApiErrorMessage(err, "We couldn't check this payment with M-Pesa.")
  } finally {
    recoverBusy.value = false
  }
}
</script>

<template>
  <AdminShell :crumbs="crumbs" :busy="loading || refreshing" @refresh="refresh">
    <div class="mb-4">
      <NuxtLink :to="backTo" class="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-2 hover:text-ink">
        <ArrowLeft class="h-3.5 w-3.5" aria-hidden="true" /> Back to payments
      </NuxtLink>
    </div>

    <AdminStateBlock v-if="loading" kind="loading" />
    <AdminStateBlock v-else-if="notFound" kind="not-found" title="Payment not found" :message="`No payment exists with ID ${paymentId}.`">
      <template #action>
        <NuxtLink :to="backTo" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-4 text-[13px] font-semibold text-ink hover:bg-paper-2">Back to payments</NuxtLink>
      </template>
    </AdminStateBlock>
    <AdminStateBlock v-else-if="forbidden" kind="forbidden" :message="error" />
    <AdminStateBlock v-else-if="error" kind="error" :message="error" @retry="retry" />
    <template v-else-if="data">
      <AdminPageHeader eyebrow="Payment details" :title="title" :description="data.description || 'Canonical payment record'">
        <template #actions>
          <AdminStatusBadge :status="data.status" :label="data.status_label" />
        </template>
      </AdminPageHeader>

      <div class="mt-5 space-y-4">
        <DesignAlert v-if="actionSuccess" kind="success">{{ actionSuccess }}</DesignAlert>

        <AdminSection title="Payment overview" eyebrow="Overview">
          <AdminDetailList :items="overviewItems" />
        </AdminSection>

        <AdminSection v-if="data.can_review || data.can_recover" title="Administrative actions" eyebrow="Actions" description="These actions call the existing super-admin payment endpoints and are recorded in the admin audit log.">
          <div class="space-y-3">
            <div v-if="data.can_review" class="rounded-xl border border-amber/30 bg-amber-soft/50 p-4">
              <p class="text-sm font-semibold text-ink">Payment needs review</p>
              <p class="mt-1 text-xs text-ink-2">M-Pesa reported activity that could not be verified automatically. Reconcile the receipt and amount before confirming paid.</p>
              <button type="button" class="mt-3 inline-flex h-10 items-center rounded-xl bg-ink px-4 text-sm font-semibold text-white hover:bg-ink-2 disabled:opacity-50" :disabled="reviewBusy" @click="openReview">
                Resolve payment review
              </button>
            </div>
            <div v-if="data.can_recover" class="rounded-xl border border-line bg-paper-2/30 p-4">
              <p class="text-sm font-semibold text-ink">Check with M-Pesa now</p>
              <p class="mt-1 text-xs text-ink-2">Ask Daraja for the latest answer to this payment's STK prompt. A bare query success is not marked paid; it becomes needs review.</p>
              <button type="button" class="mt-3 inline-flex h-10 items-center rounded-xl border border-line-strong bg-card px-4 text-sm font-semibold text-ink hover:bg-paper-2 disabled:opacity-50" :disabled="recoverBusy" @click="openRecover">
                Check with M-Pesa now
              </button>
            </div>
          </div>

          <AdminConfirmModal
            :open="reviewOpen"
            title="Resolve payment review"
            description="Choose how this needs-review payment should be closed. This is an irreversible financial decision recorded in the audit log."
            :confirm-label="reviewResolution === 'confirm_paid' ? 'Confirm payment as paid' : 'Mark payment failed'"
            :tone="reviewResolution === 'confirm_paid' ? 'primary' : 'danger'"
            :busy="reviewBusy"
            :error="reviewError"
            :confirm-disabled="reviewDisabled"
            @confirm="confirmReview"
            @cancel="closeReview"
          >
            <div class="space-y-3">
              <AdminSelect v-model="reviewResolution" :options="reviewOptions" label="Resolution" :disabled="reviewBusy" />
              <label class="block">
                <span class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">Reason (required)</span>
                <textarea v-model="reviewReason" rows="2" :disabled="reviewBusy" placeholder="Why are you resolving this review this way?" class="mt-1 w-full rounded-xl border border-line bg-card px-3 py-2 text-sm text-ink placeholder:text-ink-3 disabled:opacity-60" />
              </label>
              <template v-if="reviewResolution === 'confirm_paid'">
                <div class="grid gap-3 sm:grid-cols-2">
                  <label class="block">
                    <span class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">M-Pesa receipt (required)</span>
                    <input v-model="reviewReceipt" type="text" :disabled="reviewBusy" class="mt-1 h-10 w-full rounded-xl border border-line bg-card px-3 font-mono text-sm text-ink disabled:opacity-60">
                  </label>
                  <label class="block">
                    <span class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">Amount received (required)</span>
                    <input v-model="reviewAmount" type="text" inputmode="decimal" :disabled="reviewBusy" class="mt-1 h-10 w-full rounded-xl border border-line bg-card px-3 font-mono text-sm text-ink disabled:opacity-60">
                  </label>
                </div>
                <label class="block">
                  <span class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">Override reason (only if amount differs from expected)</span>
                  <input v-model="reviewOverrideReason" type="text" :disabled="reviewBusy" placeholder="Required if accepting a different amount" class="mt-1 h-10 w-full rounded-xl border border-line bg-card px-3 text-sm text-ink placeholder:text-ink-3 disabled:opacity-60">
                </label>
              </template>
            </div>
          </AdminConfirmModal>

          <AdminConfirmModal
            :open="recoverOpen"
            title="Check this payment with M-Pesa now?"
            description="Printy will query Daraja for the STK prompt result and apply the answer through the normal payment state machine."
            confirm-label="Check with M-Pesa"
            :busy="recoverBusy"
            :error="recoverError"
            @confirm="confirmRecover"
            @cancel="closeRecover"
          >
            <label class="block">
              <span class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">Reason (optional)</span>
              <textarea v-model="recoverReason" rows="2" :disabled="recoverBusy" placeholder="Optional note for the audit log" class="mt-1 w-full rounded-xl border border-line bg-card px-3 py-2 text-sm text-ink placeholder:text-ink-3 disabled:opacity-60" />
            </label>
          </AdminConfirmModal>
        </AdminSection>
        <AdminSection v-else title="Administrative actions" eyebrow="Actions">
          <p class="text-[13px] text-ink-2">No administrative actions are available for a payment with status “{{ data.status_label }}”.</p>
        </AdminSection>

        <AdminSection v-if="custodyItems.length" title="Related job and custody" eyebrow="Custody">
          <AdminDetailList :items="custodyItems" />
        </AdminSection>

        <AdminSection title="Refund information" eyebrow="Refunds">
          <AdminDetailList :items="refundItems" />
        </AdminSection>

        <AdminSection title="Payouts for this job" eyebrow="Money">
          <AdminTable v-if="data.payouts?.length" :columns="payoutColumns" :rows="data.payouts" :row-key="(row) => row.id" :row-to="payoutTo">
            <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" :label="humanizeKey(row.status)" /></template>
          </AdminTable>
          <p v-else class="text-[13px] text-ink-2">No payouts are linked to this payment's job.</p>
        </AdminSection>

        <AdminSection title="M-Pesa STK requests" eyebrow="Transactions">
          <AdminTable v-if="data.stk_requests?.length" :columns="stkColumns" :rows="data.stk_requests" :row-key="(row) => row.id">
            <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" :label="row.status_label" /></template>
            <template #cell-requested_at="{ row }">
              <span class="block">{{ formatAdminDateTime(row.requested_at) }}</span>
              <span v-if="row.response_description" class="mt-0.5 block text-[11px] text-ink-3">{{ row.response_description }}</span>
            </template>
          </AdminTable>
          <p v-else class="text-[13px] text-ink-2">No STK requests are recorded for this payment.</p>
        </AdminSection>

        <AdminSection v-if="data.related_payments?.length" title="Other payments for this job" eyebrow="Transactions">
          <AdminTable :columns="relatedPaymentColumns" :rows="data.related_payments" :row-key="(row) => row.id" :row-to="paymentTo">
            <template #cell-reference="{ row }">{{ row.reference }}</template>
            <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" :label="row.status_label" /></template>
          </AdminTable>
        </AdminSection>

        <AdminSection title="Admin audit history" eyebrow="History">
          <AdminEventTimeline :items="data.audit_history ?? []" empty-text="No admin decisions have been recorded for this payment." />
        </AdminSection>
      </div>
    </template>
  </AdminShell>
</template>
