<script setup lang="ts">
import { computed } from 'vue'
import { ArrowLeft } from 'lucide-vue-next'
import AdminShell from '~/components/admin/Shell.vue'
import AdminPageHeader from '~/components/admin/PageHeader.vue'
import AdminSection from '~/components/admin/Section.vue'
import AdminDetailList from '~/components/admin/DetailList.vue'
import AdminTable from '~/components/admin/Table.vue'
import AdminStateBlock from '~/components/admin/StateBlock.vue'
import AdminStatusBadge from '~/components/admin/StatusBadge.vue'
import AdminEventTimeline from '~/components/admin/EventTimeline.vue'
import AdminVerificationActions from '~/components/admin/VerificationActions.vue'
import { useAdminDetail } from '~/composables/useAdminDetail'
import { useAdminStore } from '~/stores/admin'
import { API } from '~/shared/api-paths'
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
const managerId = computed(() => String(route.params.id ?? ''))
const backTo = computed(() => adminBackPath(route.query, ADMIN_LIST_PATHS.managers))

const { data, loading, refreshing, error, notFound, forbidden, load, refresh, retry } = useAdminDetail<Record<string, any>>({
  path: () => API.admin.managerDetail(managerId.value),
  watchKey: () => managerId.value,
})

const title = computed(() => String(data.value?.name || data.value?.email || `Manager #${managerId.value}`))
useHead({ title: computed(() => `${title.value} · Managers · Admin desk`) })

const crumbs = computed<AdminCrumb[]>(() => [
  { label: 'Admin desk', to: ADMIN_ROOT },
  { label: 'Managers', to: backTo.value },
  { label: title.value },
])

const applicantItems = computed<AdminDetailItem[]>(() => {
  const manager = data.value ?? {}
  const origin = manager.origin_manager ?? {}
  return [
    { label: 'Applicant name', value: manager.name },
    { label: 'Email', value: manager.email },
    { label: 'Phone', value: manager.phone },
    { label: 'City', value: manager.city },
    { label: 'Speciality', value: manager.speciality },
    { label: 'Business name', value: manager.manager_business_name },
    { label: 'Public display name', value: manager.public_display_name },
    { label: 'Public profile opt-in', value: Boolean(manager.manager_public_opt_in) },
    { label: 'Areas served', value: Array.isArray(manager.manager_areas) ? manager.manager_areas.join(', ') : '' },
    { label: 'Specialties', value: Array.isArray(manager.manager_specialties) ? manager.manager_specialties.join(', ') : '' },
    { label: 'Languages', value: Array.isArray(manager.manager_languages) ? manager.manager_languages.join(', ') : '' },
    { label: 'Delivery options', value: Array.isArray(manager.manager_delivery_options) ? manager.manager_delivery_options.join(', ') : '' },
    { label: 'Years in print', value: manager.manager_years_in_print },
    { label: 'Turnaround (hours)', value: manager.manager_turnaround_hours },
    { label: 'Availability', value: manager.manager_availability },
    { label: 'WhatsApp', value: manager.manager_whatsapp },
    { label: 'Origin manager', value: origin.name, href: origin.id ? adminDetailPath('users', origin.id) : null },
    { label: 'Bio', value: manager.bio, wide: true },
    { label: 'User account', value: `User #${manager.user_id}`, href: adminDetailPath('users', manager.user_id) },
  ]
})

const verificationItems = computed<AdminDetailItem[]>(() => {
  const manager = data.value ?? {}
  const decision = manager.last_decision
  return [
    { label: 'Verification status', badge: manager.status, badgeLabel: humanizeKey(manager.status) },
    { label: 'Manager verified', value: Boolean(manager.manager_verified) },
    { label: 'Verified at', value: formatAdminDateTime(manager.manager_verified_at) },
    { label: 'Broker profile active', value: Boolean(manager.broker_profile_active) },
    { label: 'Accepts new jobs', value: Boolean(manager.accepts_new_jobs) },
    { label: 'Max concurrent jobs', value: manager.max_concurrent_jobs },
    { label: 'Default markup rate', value: manager.default_markup_rate, mono: true },
    { label: 'Last decision', value: decision?.reason || (decision?.action ? humanizeKey(decision.action) : 'No admin decision recorded'), wide: true },
    { label: 'Last decision at', value: formatAdminDateTime(decision?.at) },
  ]
})

const jobColumns: AdminColumn<Record<string, any>>[] = [
  { key: 'managed_reference', label: 'Job', primary: true },
  { key: 'title', label: 'Title', hideOnMobile: true },
  { key: 'status', label: 'Status' },
  { key: 'payment_status', label: 'Payment' },
  { key: 'client_total', label: 'Client total', align: 'right', format: (row) => formatKSh(row.client_total) },
  { key: 'created_at', label: 'Created', format: (row) => formatAdminDate(row.created_at) },
]
const quoteColumns: AdminColumn<Record<string, any>>[] = [
  { key: 'reference', label: 'Quote', primary: true },
  { key: 'status', label: 'Status' },
  { key: 'customer_name', label: 'Buyer', hideOnMobile: true },
  { key: 'total', label: 'Total', align: 'right', format: (row) => formatKSh(row.client_total ?? row.total) },
  { key: 'created_at', label: 'Created', format: (row) => formatAdminDate(row.created_at) },
]
const requestColumns: AdminColumn<Record<string, any>>[] = [
  { key: 'reference', label: 'Request', primary: true },
  { key: 'status', label: 'Status' },
  { key: 'customer_name', label: 'Buyer', hideOnMobile: true },
  { key: 'created_at', label: 'Created', format: (row) => formatAdminDate(row.created_at) },
]
const payoutColumns: AdminColumn<Record<string, any>>[] = [
  { key: 'reference', label: 'Payout', primary: true, format: (row) => `Payout #${row.id}` },
  { key: 'status', label: 'Status' },
  { key: 'amount', label: 'Amount', align: 'right', format: (row) => formatKSh(row.amount) },
  { key: 'job_reference', label: 'Job', hideOnMobile: true },
]

function jobTo(row: Record<string, any>) { return adminDetailLocation('jobs', row.id, route.fullPath) }
function quoteTo(row: Record<string, any>) { return adminDetailLocation('quotes', row.id, route.fullPath) }
function requestTo(row: Record<string, any>) { return adminDetailLocation('quote-requests', row.id, route.fullPath) }
function payoutTo(row: Record<string, any>) { return adminDetailLocation('payouts', row.id, route.fullPath) }

async function onDecision() {
  await load(true)
  await Promise.allSettled([admin.fetchHome(), admin.fetchReporting()])
}
</script>

<template>
  <AdminShell :crumbs="crumbs" :busy="loading || refreshing" @refresh="refresh">
    <div class="mb-4">
      <NuxtLink :to="backTo" class="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-2 hover:text-ink">
        <ArrowLeft class="h-3.5 w-3.5" aria-hidden="true" /> Back to managers
      </NuxtLink>
    </div>

    <AdminStateBlock v-if="loading" kind="loading" />
    <AdminStateBlock v-else-if="notFound" kind="not-found" title="Manager not found" :message="`No manager application exists with ID ${managerId}.`">
      <template #action>
        <NuxtLink :to="backTo" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-4 text-[13px] font-semibold text-ink hover:bg-paper-2">Back to managers</NuxtLink>
      </template>
    </AdminStateBlock>
    <AdminStateBlock v-else-if="forbidden" kind="forbidden" :message="error" />
    <AdminStateBlock v-else-if="error" kind="error" :message="error" @retry="retry" />
    <template v-else-if="data">
      <AdminPageHeader eyebrow="Manager verification details" :title="title" :description="data.email || 'Manager application'">
        <template #actions>
          <AdminStatusBadge :status="data.status" :label="humanizeKey(data.status)" />
        </template>
      </AdminPageHeader>

      <div class="mt-5 space-y-4">
        <AdminSection title="Applicant information" eyebrow="Applicant">
          <AdminDetailList :items="applicantItems" />
        </AdminSection>

        <AdminSection title="Verification information" eyebrow="Verification">
          <AdminDetailList :items="verificationItems" />
        </AdminSection>

        <AdminSection title="Review actions" eyebrow="Actions" description="Approve or reject this manager application. Decisions require confirmation and are written to the admin audit log.">
          <AdminVerificationActions v-if="data.can_decide !== false" kind="manager" :target-id="data.user_id" :status="data.status" @updated="onDecision" />
          <p v-else class="text-[13px] text-ink-2">Your account cannot record a verification decision for this manager.</p>
        </AdminSection>

        <AdminSection title="Verification history" eyebrow="History">
          <AdminEventTimeline :items="data.audit_history ?? []" empty-text="No verification decisions have been recorded for this manager." />
        </AdminSection>

        <AdminSection title="Managed jobs" eyebrow="Activity">
          <AdminTable v-if="data.managed_jobs?.length" :columns="jobColumns" :rows="data.managed_jobs" :row-key="(row) => row.id" :row-to="jobTo">
            <template #cell-managed_reference="{ row }">{{ row.managed_reference }}</template>
            <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" :label="row.status_label" /></template>
            <template #cell-payment_status="{ row }"><AdminStatusBadge :status="row.payment_status" :label="row.payment_status_label" /></template>
          </AdminTable>
          <p v-else class="text-[13px] text-ink-2">No managed jobs are assigned to this manager.</p>
        </AdminSection>

        <AdminSection title="Quotes" eyebrow="Activity">
          <AdminTable v-if="data.quotes?.length" :columns="quoteColumns" :rows="data.quotes" :row-key="(row) => row.id" :row-to="quoteTo">
            <template #cell-reference="{ row }">{{ row.reference }}</template>
            <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" :label="row.status_label" /></template>
          </AdminTable>
          <p v-else class="text-[13px] text-ink-2">No quotes are attributed to this manager.</p>
        </AdminSection>

        <AdminSection title="Assigned quote requests" eyebrow="Activity">
          <AdminTable v-if="data.quote_requests?.length" :columns="requestColumns" :rows="data.quote_requests" :row-key="(row) => row.id" :row-to="requestTo">
            <template #cell-reference="{ row }">{{ row.reference }}</template>
            <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" :label="row.status_label" /></template>
          </AdminTable>
          <p v-else class="text-[13px] text-ink-2">No quote requests are assigned to this manager.</p>
        </AdminSection>

        <AdminSection title="Payouts" eyebrow="Activity">
          <AdminTable v-if="data.payouts?.length" :columns="payoutColumns" :rows="data.payouts" :row-key="(row) => row.id" :row-to="payoutTo">
            <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" :label="humanizeKey(row.status)" /></template>
          </AdminTable>
          <p v-else class="text-[13px] text-ink-2">No payouts are recorded for this manager.</p>
        </AdminSection>
      </div>
    </template>
  </AdminShell>
</template>
