<script setup lang="ts">
import { computed } from 'vue'
import { Search, X } from 'lucide-vue-next'
import AdminShell from '~/components/admin/Shell.vue'
import AdminPageHeader from '~/components/admin/PageHeader.vue'
import AdminSelect from '~/components/admin/Select.vue'
import AdminTable from '~/components/admin/Table.vue'
import AdminPagination from '~/components/admin/Pagination.vue'
import AdminStateBlock from '~/components/admin/StateBlock.vue'
import AdminStatusBadge from '~/components/admin/StatusBadge.vue'
import { useAdminList } from '~/composables/useAdminList'
import { API } from '~/shared/api-paths'
import { formatKSh } from '~/utils/money'
import { ADMIN_ROOT, adminDetailLocation, formatAdminDate, type AdminColumn, type AdminCrumb } from '~/shared/admin'

definePageMeta({ layout: false, middleware: 'proto-role' })
useHead({ title: 'Managed jobs · Admin desk' })

interface JobRow {
  id: number
  managed_reference: string
  title: string
  status: string
  status_label: string
  payment_status: string
  payment_status_label: string
  client_name: string
  manager_name: string
  shop_name: string
  client_total: string | null
  dispute_open: boolean
  payout_hold: boolean
  created_at: string
}

const route = useRoute()
const {
  items, count, totalPages, page, pageSize, searchInput, filters,
  loading, refreshing, error, forbidden, hasActiveFilters,
  setFilter, setPage, setPageSize, submitSearch, clearSearch, clearAllFilters, refresh, retry,
} = useAdminList<JobRow>({
  path: API.admin.jobs,
  filterKeys: ['status', 'payment_status', 'disputed', 'date_from', 'date_to'],
})

const crumbs = computed<AdminCrumb[]>(() => [
  { label: 'Admin desk', to: ADMIN_ROOT },
  { label: 'Managed jobs' },
])

const statusOptions = [
  { value: '', label: 'Any stage' },
  { value: 'active', label: 'Active (not completed/cancelled)' },
  { value: 'completed', label: 'Completed' },
  { value: 'draft', label: 'Draft' },
  { value: 'quoted', label: 'Quoted' },
  { value: 'awaiting_payment', label: 'Awaiting payment' },
  { value: 'payment_confirmed', label: 'Payment confirmed' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'in_production', label: 'In production' },
  { value: 'finishing', label: 'Finishing' },
  { value: 'ready', label: 'Ready' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'disputed', label: 'Disputed' },
  { value: 'cancelled', label: 'Cancelled' },
]
const paymentOptions = [
  { value: '', label: 'Any payment' },
  { value: 'pending', label: 'Pending' },
  { value: 'confirmation_pending', label: 'Confirmation pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'release_ready', label: 'Release ready' },
  { value: 'payout_on_hold', label: 'Payout on hold' },
  { value: 'released', label: 'Released' },
  { value: 'refunded', label: 'Refunded' },
]
const disputedOptions = [
  { value: '', label: 'Any dispute state' },
  { value: 'true', label: 'Open dispute' },
  { value: 'false', label: 'No open dispute' },
]

const columns: AdminColumn<JobRow>[] = [
  { key: 'reference', label: 'Job', primary: true },
  { key: 'buyer', label: 'Buyer' },
  { key: 'manager', label: 'Manager', hideOnMobile: true },
  { key: 'shop', label: 'Shop', hideOnMobile: true },
  { key: 'status', label: 'Stage' },
  { key: 'payment', label: 'Payment' },
  { key: 'amount', label: 'Client total', align: 'right' },
  { key: 'created_at', label: 'Date', format: (row) => formatAdminDate(row.created_at) },
]

function rowTo(row: JobRow) {
  return adminDetailLocation('jobs', row.id, route.fullPath)
}
</script>

<template>
  <AdminShell :crumbs="crumbs" :busy="loading || refreshing" @refresh="refresh">
    <AdminPageHeader
      title="Managed jobs"
      description="Every Printy managed job. Open a job to inspect its production status, pricing, payments, payouts and history."
      :count="loading ? null : count"
      :loading="loading"
    />

    <form role="search" class="mt-5 rounded-2xl border border-line bg-card p-3.5 shadow-card" @submit.prevent="submitSearch">
      <div class="flex flex-wrap items-end gap-3">
        <label class="relative min-w-[220px] flex-1">
          <span class="sr-only">Search managed jobs</span>
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <input
            v-model="searchInput"
            type="text"
            placeholder="Search job, buyer, manager, shop or quote"
            class="h-10 w-full rounded-xl border border-line bg-card pl-9 pr-9 text-sm text-ink placeholder:text-ink-3"
            aria-label="Search managed jobs"
          >
          <button v-if="searchInput" type="button" class="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-ink-3 hover:bg-paper-2 hover:text-ink" aria-label="Clear search" @click="clearSearch">
            <X class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </label>
        <AdminSelect :model-value="filters.status" :options="statusOptions" label="Job stage" @update:model-value="setFilter('status', $event)" />
        <AdminSelect :model-value="filters.payment_status" :options="paymentOptions" label="Payment status" @update:model-value="setFilter('payment_status', $event)" />
        <AdminSelect :model-value="filters.disputed" :options="disputedOptions" label="Dispute" @update:model-value="setFilter('disputed', $event)" />
        <label class="flex flex-col gap-1">
          <span class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">From</span>
          <input type="date" :value="filters.date_from" aria-label="Jobs from date" class="h-10 rounded-xl border border-line bg-card px-2.5 text-[13px] text-ink" @change="setFilter('date_from', ($event.target as HTMLInputElement).value)">
        </label>
        <label class="flex flex-col gap-1">
          <span class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">To</span>
          <input type="date" :value="filters.date_to" aria-label="Jobs to date" class="h-10 rounded-xl border border-line bg-card px-2.5 text-[13px] text-ink" @change="setFilter('date_to', ($event.target as HTMLInputElement).value)">
        </label>
        <button type="button" class="h-10 rounded-xl border border-line bg-card px-3 text-xs font-semibold text-ink-2 hover:bg-paper-2 disabled:cursor-not-allowed disabled:opacity-40" :disabled="!hasActiveFilters" @click="clearAllFilters">Clear filters</button>
      </div>
    </form>

    <div class="mt-4">
      <AdminStateBlock v-if="loading" kind="loading" />
      <AdminStateBlock v-else-if="forbidden" kind="forbidden" :message="error" />
      <AdminStateBlock v-else-if="error" kind="error" :message="error" @retry="retry" />
      <AdminStateBlock
        v-else-if="!items.length"
        kind="empty"
        :title="hasActiveFilters ? 'No matching jobs' : 'No managed jobs found'"
        :message="hasActiveFilters ? 'No managed jobs match the current search and filters.' : 'No managed jobs were returned by the API.'"
      >
        <template v-if="hasActiveFilters" #action>
          <button type="button" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-4 text-[13px] font-semibold text-ink hover:bg-paper-2" @click="clearAllFilters">Clear filters</button>
        </template>
      </AdminStateBlock>
      <template v-else>
        <AdminTable :columns="columns" :rows="items" :row-key="(row) => row.id" :row-to="rowTo" :dimmed="refreshing">
          <template #cell-reference="{ row }">
            <span class="block font-mono text-[12.5px] font-semibold text-ink">{{ row.managed_reference }}</span>
            <span class="mt-0.5 block truncate text-[11.5px] font-normal text-ink-3">{{ row.title || '—' }}</span>
          </template>
          <template #cell-buyer="{ row }">{{ row.client_name || '—' }}</template>
          <template #cell-manager="{ row }">{{ row.manager_name || '—' }}</template>
          <template #cell-shop="{ row }">{{ row.shop_name || '—' }}</template>
          <template #cell-status="{ row }">
            <div class="flex flex-wrap gap-1">
              <AdminStatusBadge :status="row.status" :label="row.status_label" />
              <AdminStatusBadge v-if="row.dispute_open" status="disputed" label="Dispute open" />
              <AdminStatusBadge v-if="row.payout_hold" status="on_hold" label="Payout hold" />
            </div>
          </template>
          <template #cell-payment="{ row }"><AdminStatusBadge :status="row.payment_status" :label="row.payment_status_label" /></template>
          <template #cell-amount="{ row }">
            <span class="font-mono text-[12.5px] font-semibold text-ink">{{ formatKSh(row.client_total) || '—' }}</span>
          </template>
        </AdminTable>
        <AdminPagination :page="page" :page-size="pageSize" :total="count" :total-pages="totalPages" :loading="refreshing" @update:page="setPage" @update:page-size="setPageSize" />
      </template>
    </div>
  </AdminShell>
</template>
