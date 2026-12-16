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
import DesignAlert from '~/components/design/Alert.vue'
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
const shopId = computed(() => String(route.params.id ?? ''))
const backTo = computed(() => adminBackPath(route.query, ADMIN_LIST_PATHS.shops))

const { data, loading, refreshing, error, notFound, forbidden, load, refresh, retry } = useAdminDetail<Record<string, any>>({
  path: () => API.admin.shop(shopId.value),
  watchKey: () => shopId.value,
})

const title = computed(() => String(data.value?.name || `Shop #${shopId.value}`))
useHead({ title: computed(() => `${title.value} · Shops · Admin desk`) })

const crumbs = computed<AdminCrumb[]>(() => [
  { label: 'Admin desk', to: ADMIN_ROOT },
  { label: 'Shops', to: backTo.value },
  { label: title.value },
])

const profileItems = computed<AdminDetailItem[]>(() => {
  const shop = data.value ?? {}
  return [
    { label: 'Shop name', value: shop.name },
    { label: 'Slug', value: shop.slug, mono: true },
    { label: 'Description', value: shop.description, wide: true },
    { label: 'Service area', value: shop.service_area },
    { label: 'Turnaround statement', value: shop.turnaround_statement },
    { label: 'Standard turnaround (hours)', value: shop.standard_turnaround_hours },
    { label: 'Opening hours', value: shop.opening_hours_text },
    { label: 'Phone', value: shop.phone_number },
    { label: 'Business email', value: shop.business_email },
    { label: 'Public email', value: shop.public_email },
    { label: 'Public WhatsApp', value: shop.public_whatsapp_number },
    { label: 'Address', value: [shop.address_line, shop.city, shop.state, shop.country, shop.zip_code].filter(Boolean).join(', '), wide: true },
    { label: 'Currency', value: shop.currency },
    { label: 'VAT enabled', value: Boolean(shop.is_vat_enabled) },
    { label: 'VAT rate', value: shop.vat_rate ? `${shop.vat_rate}% (${shop.vat_mode || ''})` : '' },
    { label: 'Latitude / longitude', value: shop.latitude || shop.longitude ? `${shop.latitude ?? '—'}, ${shop.longitude ?? '—'}` : '' },
  ]
})

const verificationItems = computed<AdminDetailItem[]>(() => {
  const shop = data.value ?? {}
  const setup = shop.setup_status ?? {}
  const decision = shop.last_decision
  const missing = Array.isArray(shop.missing_steps) ? shop.missing_steps.join(', ') : ''
  return [
    { label: 'Verification status', badge: shop.status, badgeLabel: humanizeKey(shop.status) },
    { label: 'Active', badge: shop.is_active ? 'active' : 'inactive', badgeLabel: shop.is_active ? 'Active' : 'Inactive' },
    { label: 'Publicly listed', value: Boolean(shop.is_public) },
    { label: 'Rate card confirmed', value: Boolean(shop.is_confirmed) },
    { label: 'Setup next step', value: shop.next_step || setup.next_step },
    { label: 'Missing steps', value: missing || 'None' },
    { label: 'Last decision', value: decision?.action ? `${humanizeKey(decision.action)}${decision.reason ? ` — ${decision.reason}` : ''}` : 'No admin decision recorded', wide: true },
    { label: 'Last decision at', value: formatAdminDateTime(decision?.at) },
    { label: 'Registered', value: formatAdminDateTime(shop.created_at) },
    { label: 'Last updated', value: formatAdminDateTime(shop.updated_at) },
  ]
})

const ownerItems = computed<AdminDetailItem[]>(() => {
  const owner = data.value?.owner_detail ?? {}
  const contact = data.value?.owner ?? {}
  return [
    { label: 'Owner name', value: owner.name || contact.name, href: owner.id ? adminDetailPath('users', owner.id) : null },
    { label: 'Email', value: owner.email || contact.email },
    { label: 'Phone', value: contact.phone },
    { label: 'Role', value: owner.role_label || humanizeKey(owner.role) },
    { label: 'Account status', badge: owner.is_active === undefined ? null : (owner.is_active ? 'active' : 'inactive'), badgeLabel: owner.is_active === false ? 'Inactive' : owner.is_active ? 'Active' : null },
    { label: 'Joined', value: formatAdminDateTime(owner.date_joined) },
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

function jobTo(row: Record<string, any>) { return adminDetailLocation('jobs', row.id, route.fullPath) }
function quoteTo(row: Record<string, any>) { return adminDetailLocation('quotes', row.id, route.fullPath) }
function requestTo(row: Record<string, any>) { return adminDetailLocation('quote-requests', row.id, route.fullPath) }

async function onDecision(updated: Record<string, any>) {
  await load(true)
  void updated
  await Promise.allSettled([admin.fetchHome(), admin.fetchReporting()])
}
</script>

<template>
  <AdminShell :crumbs="crumbs" :busy="loading || refreshing" @refresh="refresh">
    <div class="mb-4">
      <NuxtLink :to="backTo" class="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-2 hover:text-ink">
        <ArrowLeft class="h-3.5 w-3.5" aria-hidden="true" /> Back to shops
      </NuxtLink>
    </div>

    <AdminStateBlock v-if="loading" kind="loading" />
    <AdminStateBlock v-else-if="notFound" kind="not-found" title="Shop not found" :message="`No shop exists with ID ${shopId}.`">
      <template #action>
        <NuxtLink :to="backTo" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-4 text-[13px] font-semibold text-ink hover:bg-paper-2">Back to shops</NuxtLink>
      </template>
    </AdminStateBlock>
    <AdminStateBlock v-else-if="forbidden" kind="forbidden" :message="error" />
    <AdminStateBlock v-else-if="error" kind="error" :message="error" @retry="retry" />
    <template v-else-if="data">
      <AdminPageHeader eyebrow="Shop details" :title="title" :description="data.slug ? `printy.ke/shops/${data.slug}` : 'Print partner profile'">
        <template #actions>
          <AdminStatusBadge :status="data.status" :label="humanizeKey(data.status)" />
          <AdminStatusBadge :status="data.is_active ? 'active' : 'inactive'" :label="data.is_active ? 'Active' : 'Inactive'" />
        </template>
      </AdminPageHeader>

      <div class="mt-5 space-y-4">
        <AdminSection title="Shop profile" eyebrow="Profile">
          <AdminDetailList :items="profileItems" />
          <div class="mt-4">
            <AdminJsonDetails :value="data.setup_status" summary="Rate card setup status" />
          </div>
        </AdminSection>

        <AdminSection title="Verification" eyebrow="Verification">
          <AdminDetailList :items="verificationItems" />
        </AdminSection>

        <AdminSection title="Verification decisions" eyebrow="Actions" description="Approve or reject this shop. Decisions require confirmation and are written to the admin audit log.">
          <AdminVerificationActions v-if="data.can_decide !== false" kind="printer" :target-id="data.id" :status="data.status" @updated="onDecision" />
          <p v-else class="text-[13px] text-ink-2">Your account cannot record a verification decision for this shop.</p>
          <div class="mt-4">
            <NuxtLink :to="adminDetailPath('printers', data.id)" class="text-[13px] font-semibold text-role-deep underline-offset-2 hover:underline">Open verification record</NuxtLink>
          </div>
        </AdminSection>

        <AdminSection title="Owner" eyebrow="People">
          <AdminDetailList :items="ownerItems" />
        </AdminSection>

        <AdminSection v-if="data.managers?.length" title="Managers linked to this shop" eyebrow="People">
          <ul class="divide-y divide-line/70">
            <li v-for="manager in data.managers" :key="manager.id" class="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
              <div class="min-w-0">
                <NuxtLink :to="adminDetailPath('users', manager.id)" class="text-[13px] font-semibold text-ink underline-offset-2 hover:text-role hover:underline">{{ manager.name || manager.email }}</NuxtLink>
                <p class="text-xs text-ink-3">{{ manager.email }}</p>
              </div>
            </li>
          </ul>
        </AdminSection>

        <AdminSection title="Production history" eyebrow="Jobs">
          <AdminTable v-if="data.managed_jobs?.length" :columns="jobColumns" :rows="data.managed_jobs" :row-key="(row) => row.id" :row-to="jobTo">
            <template #cell-managed_reference="{ row }">{{ row.managed_reference }}</template>
            <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" :label="row.status_label" /></template>
            <template #cell-payment_status="{ row }"><AdminStatusBadge :status="row.payment_status" :label="row.payment_status_label" /></template>
          </AdminTable>
          <p v-else class="text-[13px] text-ink-2">No managed jobs have been assigned to this shop.</p>
        </AdminSection>

        <AdminSection title="Quotes" eyebrow="Activity">
          <AdminTable v-if="data.quotes?.length" :columns="quoteColumns" :rows="data.quotes" :row-key="(row) => row.id" :row-to="quoteTo">
            <template #cell-reference="{ row }">{{ row.reference }}</template>
            <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" :label="row.status_label" /></template>
          </AdminTable>
          <p v-else class="text-[13px] text-ink-2">No quotes have been issued by this shop.</p>
        </AdminSection>

        <AdminSection title="Quote requests" eyebrow="Activity">
          <AdminTable v-if="data.quote_requests?.length" :columns="requestColumns" :rows="data.quote_requests" :row-key="(row) => row.id" :row-to="requestTo">
            <template #cell-reference="{ row }">{{ row.reference }}</template>
            <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" :label="row.status_label" /></template>
          </AdminTable>
          <p v-else class="text-[13px] text-ink-2">No quote requests are routed to this shop.</p>
        </AdminSection>

        <AdminSection title="Admin audit history" eyebrow="History">
          <AdminEventTimeline :items="data.audit_history ?? []" empty-text="No admin decisions have been recorded for this shop." />
        </AdminSection>
      </div>
    </template>
  </AdminShell>
</template>
