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
import AdminConfirmModal from '~/components/admin/ConfirmModal.vue'
import AdminEventTimeline from '~/components/admin/EventTimeline.vue'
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
  adminDetailLocation,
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

const userId = computed(() => String(route.params.id ?? ''))
const backTo = computed(() => adminBackPath(route.query, ADMIN_LIST_PATHS.users))

const { data, loading, refreshing, error, notFound, forbidden, load, refresh, retry } = useAdminDetail<Record<string, any>>({
  path: () => API.admin.user(userId.value),
  watchKey: () => userId.value,
})

const displayName = computed(() => String(data.value?.name || data.value?.email || `User #${userId.value}`))
useHead({ title: computed(() => `${displayName.value} · Users · Admin desk`) })

const crumbs = computed<AdminCrumb[]>(() => [
  { label: 'Admin desk', to: ADMIN_ROOT },
  { label: 'Users', to: backTo.value },
  { label: displayName.value },
])

const accountItems = computed<AdminDetailItem[]>(() => {
  const user = data.value ?? {}
  return [
    { label: 'Full name', value: user.name },
    { label: 'Email', value: user.email },
    { label: 'Phone', value: user.phone },
    { label: 'Username', value: user.username },
    { label: 'Primary role', value: user.role_label || humanizeKey(user.role) },
    { label: 'Canonical role', value: user.primary_role },
    { label: 'Held roles', value: Array.isArray(user.roles) ? user.roles.join(', ') : '' },
    { label: 'Account status', badge: user.is_active ? 'active' : 'inactive', badgeLabel: user.is_active ? 'Active' : 'Inactive' },
    { label: 'Email verified', value: Boolean(user.is_email_verified) },
    { label: 'Phone verified', value: Boolean(user.is_phone_verified) },
    { label: 'Staff account', value: Boolean(user.is_staff) },
    { label: 'Superuser', value: Boolean(user.is_superuser) },
    { label: 'System account', value: Boolean(user.is_system_account) },
    { label: 'Partner profile enabled', value: Boolean(user.partner_profile_enabled) },
    { label: 'Preferred language', value: user.preferred_language },
    { label: 'Registered', value: formatAdminDateTime(user.date_joined) },
    { label: 'Last login', value: formatAdminDateTime(user.last_login) },
  ]
})

const profileItems = computed<AdminDetailItem[]>(() => {
  const user = data.value ?? {}
  const profile = user.profile ?? {}
  const address = [profile.address, profile.city, profile.state, profile.country, profile.postal_code].filter(Boolean).join(', ')
  return [
    { label: 'Verification status', badge: user.verification_status, badgeLabel: user.verification_status ? humanizeKey(user.verification_status) : null },
    { label: 'Manager verified', value: Boolean(profile.manager_verified) },
    { label: 'Manager verified at', value: formatAdminDateTime(profile.manager_verified_at) },
    { label: 'Broker profile active', value: Boolean(profile.broker_profile_active) },
    { label: 'Speciality', value: profile.manager_speciality },
    { label: 'Business name', value: profile.manager_business_name },
    { label: 'Public profile opt-in', value: Boolean(profile.manager_public_opt_in) },
    { label: 'Accepts new jobs', value: Boolean(profile.accepts_new_jobs) },
    { label: 'Max concurrent jobs', value: profile.max_concurrent_jobs },
    { label: 'Address', value: address, wide: true },
    { label: 'Bio', value: profile.bio, wide: true },
  ]
})

const shopColumns: AdminColumn<Record<string, any>>[] = [
  { key: 'name', label: 'Shop', primary: true },
  { key: 'status', label: 'Verification' },
  { key: 'city', label: 'City' },
  { key: 'is_active', label: 'Active' },
  { key: 'is_public', label: 'Public' },
]

const requestColumns: AdminColumn<Record<string, any>>[] = [
  { key: 'reference', label: 'Request', primary: true },
  { key: 'status', label: 'Status' },
  { key: 'customer_name', label: 'Buyer', hideOnMobile: true },
  { key: 'shop_name', label: 'Shop', hideOnMobile: true },
  { key: 'created_at', label: 'Created', format: (row) => formatAdminDate(row.created_at) },
]

const quoteColumns: AdminColumn<Record<string, any>>[] = [
  { key: 'reference', label: 'Quote', primary: true },
  { key: 'status', label: 'Status' },
  { key: 'customer_name', label: 'Buyer', hideOnMobile: true },
  { key: 'total', label: 'Total', align: 'right', format: (row) => formatKSh(row.client_total ?? row.total) },
  { key: 'created_at', label: 'Created', format: (row) => formatAdminDate(row.created_at) },
]

const jobColumns: AdminColumn<Record<string, any>>[] = [
  { key: 'managed_reference', label: 'Job', primary: true },
  { key: 'status', label: 'Status' },
  { key: 'payment_status', label: 'Payment' },
  { key: 'shop_name', label: 'Shop', hideOnMobile: true },
  { key: 'created_at', label: 'Created', format: (row) => formatAdminDate(row.created_at) },
]

const paymentColumns: AdminColumn<Record<string, any>>[] = [
  { key: 'reference', label: 'Payment', primary: true },
  { key: 'status', label: 'Status' },
  { key: 'amount', label: 'Amount', align: 'right', format: (row) => formatKSh(row.amount) },
  { key: 'managed_job_reference', label: 'Job', hideOnMobile: true },
  { key: 'created_at', label: 'Date', format: (row) => formatAdminDate(row.created_at) },
]

const payoutColumns: AdminColumn<Record<string, any>>[] = [
  { key: 'reference', label: 'Payout', primary: true, format: (row) => `Payout #${row.id}` },
  { key: 'status', label: 'Status' },
  { key: 'amount', label: 'Amount', align: 'right', format: (row) => formatKSh(row.amount) },
  { key: 'job_reference', label: 'Job', hideOnMobile: true },
  { key: 'recipient_role', label: 'Role', format: (row) => humanizeKey(row.recipient_role) },
]

const actionBusy = ref(false)
const actionError = ref('')
const actionSuccess = ref('')
const confirmOpen = ref(false)
const nextBrokerActive = computed(() => !data.value?.broker_profile_active)

function shopTo(row: Record<string, any>) {
  return adminDetailLocation('shops', row.id, route.fullPath)
}
function requestTo(row: Record<string, any>) {
  return adminDetailLocation('quote-requests', row.id, route.fullPath)
}
function quoteTo(row: Record<string, any>) {
  return adminDetailLocation('quotes', row.id, route.fullPath)
}
function jobTo(row: Record<string, any>) {
  return adminDetailLocation('jobs', row.id, route.fullPath)
}
function paymentTo(row: Record<string, any>) {
  return adminDetailLocation('payments', row.id, route.fullPath)
}
function payoutTo(row: Record<string, any>) {
  return adminDetailLocation('payouts', row.id, route.fullPath)
}

function openBrokerToggle() {
  actionError.value = ''
  actionSuccess.value = ''
  confirmOpen.value = true
}

function closeBrokerToggle() {
  if (actionBusy.value) return
  confirmOpen.value = false
  actionError.value = ''
}

async function confirmBrokerToggle() {
  if (actionBusy.value) return
  actionBusy.value = true
  actionError.value = ''
  actionSuccess.value = ''
  try {
    await api(API.admin.brokerActive(userId.value), {
      method: 'POST',
      body: { is_active: nextBrokerActive.value },
    })
    confirmOpen.value = false
    actionSuccess.value = nextBrokerActive.value
      ? 'Broker profile activated.'
      : 'Broker profile deactivated.'
    await load(true)
    await Promise.allSettled([admin.fetchHome(), admin.fetchReporting()])
  } catch (err: unknown) {
    actionError.value = getApiErrorMessage(err, "We couldn't update the broker profile.")
  } finally {
    actionBusy.value = false
  }
}
</script>

<template>
  <AdminShell :crumbs="crumbs" :busy="loading || refreshing" @refresh="refresh">
    <div class="mb-4">
      <NuxtLink :to="backTo" class="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-2 hover:text-ink">
        <ArrowLeft class="h-3.5 w-3.5" aria-hidden="true" /> Back to users
      </NuxtLink>
    </div>

    <AdminStateBlock v-if="loading" kind="loading" />
    <AdminStateBlock v-else-if="notFound" kind="not-found" title="User not found" :message="`No user exists with ID ${userId}.`">
      <template #action>
        <NuxtLink :to="backTo" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-4 text-[13px] font-semibold text-ink hover:bg-paper-2">Back to users</NuxtLink>
      </template>
    </AdminStateBlock>
    <AdminStateBlock v-else-if="forbidden" kind="forbidden" :message="error" />
    <AdminStateBlock v-else-if="error" kind="error" :message="error" @retry="retry" />
    <template v-else-if="data">
      <AdminPageHeader
        eyebrow="User details"
        :title="displayName"
        :description="data.email || 'Registered Printy account'"
      >
        <template #actions>
          <AdminStatusBadge :status="data.role" :label="data.role_label || humanizeKey(data.role)" />
          <AdminStatusBadge :status="data.is_active ? 'active' : 'inactive'" :label="data.is_active ? 'Active' : 'Inactive'" />
        </template>
      </AdminPageHeader>

      <div class="mt-5 space-y-4">
        <AdminSection title="Account information" eyebrow="Profile">
          <AdminDetailList :items="accountItems" />
          <div class="mt-4">
            <AdminJsonDetails :value="data.capabilities" summary="Account capabilities" />
          </div>
        </AdminSection>

        <AdminSection title="Verification and profile details" eyebrow="Verification">
          <AdminDetailList :items="profileItems" />
        </AdminSection>

        <AdminSection
          v-if="data.can_toggle_broker_active"
          title="Administrative actions"
          eyebrow="Actions"
          description="The backend supports toggling the broker/partner active flag for this account type."
        >
          <div class="space-y-3">
            <p class="text-[13px] text-ink-2">
              Broker profile is currently
              <span class="font-semibold text-ink">{{ data.broker_profile_active ? 'active' : 'inactive' }}</span>.
            </p>
            <button
              type="button"
              class="inline-flex h-10 items-center rounded-xl px-4 text-sm font-semibold disabled:opacity-50"
              :class="data.broker_profile_active ? 'border border-red/30 bg-red-soft text-red hover:bg-red-soft/80' : 'bg-ink text-white hover:bg-ink-2'"
              :disabled="actionBusy"
              @click="openBrokerToggle"
            >
              {{ data.broker_profile_active ? 'Deactivate broker profile' : 'Activate broker profile' }}
            </button>
            <DesignAlert v-if="actionSuccess" kind="success">{{ actionSuccess }}</DesignAlert>
            <DesignAlert v-if="actionError && !confirmOpen" kind="error">{{ actionError }}</DesignAlert>
          </div>
          <AdminConfirmModal
            :open="confirmOpen"
            :title="nextBrokerActive ? 'Activate broker profile?' : 'Deactivate broker profile?'"
            :description="nextBrokerActive ? 'This lets the account act as an active broker/partner again.' : 'This removes the account’s active broker/partner flag. Existing records are not deleted.'"
            :confirm-label="nextBrokerActive ? 'Activate profile' : 'Deactivate profile'"
            :tone="nextBrokerActive ? 'primary' : 'danger'"
            :busy="actionBusy"
            :error="actionError"
            @confirm="confirmBrokerToggle"
            @cancel="closeBrokerToggle"
          />
        </AdminSection>
        <AdminSection v-else title="Administrative actions" eyebrow="Actions">
          <p class="text-[13px] text-ink-2">No administrative actions are available for this account type through the admin API.</p>
        </AdminSection>

        <AdminSection v-if="data.shops?.length" title="Owned shops" eyebrow="Shops">
          <AdminTable :columns="shopColumns" :rows="data.shops" :row-key="(row) => row.id" :row-to="shopTo">
            <template #cell-name="{ row }">{{ row.name }}</template>
            <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" /></template>
            <template #cell-is_active="{ row }"><AdminStatusBadge :status="row.is_active ? 'active' : 'inactive'" :label="row.is_active ? 'Active' : 'Inactive'" /></template>
            <template #cell-is_public="{ row }">{{ row.is_public ? 'Public' : 'Private' }}</template>
          </AdminTable>
        </AdminSection>

        <AdminSection title="Quote requests" eyebrow="Activity">
          <AdminTable v-if="data.quote_requests?.length" :columns="requestColumns" :rows="data.quote_requests" :row-key="(row) => row.id" :row-to="requestTo">
            <template #cell-reference="{ row }">{{ row.reference }}</template>
            <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" :label="row.status_label" /></template>
          </AdminTable>
          <p v-else class="text-[13px] text-ink-2">No quote requests are associated with this account.</p>
        </AdminSection>

        <AdminSection title="Quotes" eyebrow="Activity">
          <AdminTable v-if="data.quotes?.length" :columns="quoteColumns" :rows="data.quotes" :row-key="(row) => row.id" :row-to="quoteTo">
            <template #cell-reference="{ row }">{{ row.reference }}</template>
            <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" :label="row.status_label" /></template>
          </AdminTable>
          <p v-else class="text-[13px] text-ink-2">No quotes are associated with this account.</p>
        </AdminSection>

        <AdminSection title="Managed jobs" eyebrow="Activity">
          <AdminTable v-if="data.managed_jobs?.length" :columns="jobColumns" :rows="data.managed_jobs" :row-key="(row) => row.id" :row-to="jobTo">
            <template #cell-managed_reference="{ row }">{{ row.managed_reference }}</template>
            <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" :label="row.status_label" /></template>
            <template #cell-payment_status="{ row }"><AdminStatusBadge :status="row.payment_status" :label="row.payment_status_label" /></template>
          </AdminTable>
          <p v-else class="text-[13px] text-ink-2">No managed jobs are associated with this account.</p>
        </AdminSection>

        <AdminSection title="Payments" eyebrow="Money">
          <AdminTable v-if="data.payments?.length" :columns="paymentColumns" :rows="data.payments" :row-key="(row) => row.id" :row-to="paymentTo">
            <template #cell-reference="{ row }">{{ row.reference }}</template>
            <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" :label="row.status_label" /></template>
          </AdminTable>
          <p v-else class="text-[13px] text-ink-2">No payments are associated with this account.</p>
        </AdminSection>

        <AdminSection title="Payouts" eyebrow="Money">
          <AdminTable v-if="data.payouts?.length" :columns="payoutColumns" :rows="data.payouts" :row-key="(row) => row.id" :row-to="payoutTo">
            <template #cell-status="{ row }">
              <AdminStatusBadge :status="row.status" :label="humanizeKey(row.status)" />
            </template>
          </AdminTable>
          <p v-else class="text-[13px] text-ink-2">No payouts are associated with this account.</p>
        </AdminSection>

        <AdminSection title="Admin audit history" eyebrow="History">
          <AdminEventTimeline :items="data.audit_history ?? []" empty-text="No admin decisions have been recorded for this account." />
        </AdminSection>
      </div>
    </template>
  </AdminShell>
</template>
