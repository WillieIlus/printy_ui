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
import { ADMIN_ROOT, adminDetailLocation, formatAdminDate, type AdminColumn, type AdminCrumb } from '~/shared/admin'

definePageMeta({ layout: false, middleware: 'proto-role' })
useHead({ title: 'Quote requests · Admin desk' })

interface RequestRow {
  id: number
  reference: string
  status: string
  status_label: string
  customer_name: string
  customer_email: string
  assigned_manager_name: string
  shop_name: string
  item_label: string
  item_count: number
  created_at: string
  managed_job_reference: string
}

const route = useRoute()
const {
  items, count, totalPages, page, pageSize, searchInput, filters,
  loading, refreshing, error, forbidden, hasActiveFilters,
  setFilter, setPage, setPageSize, submitSearch, clearSearch, clearAllFilters, refresh, retry,
} = useAdminList<RequestRow>({
  path: API.admin.quoteRequests,
  filterKeys: ['status', 'date_from', 'date_to'],
})

const crumbs = computed<AdminCrumb[]>(() => [
  { label: 'Admin desk', to: ADMIN_ROOT },
  { label: 'Quote requests' },
])

const statusOptions = [
  { value: '', label: 'Any status' },
  { value: 'draft', label: 'Draft' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'awaiting_shop_action', label: 'Awaiting shop action' },
  { value: 'accepted', label: 'Accepted by shop' },
  { value: 'awaiting_client_reply', label: 'Awaiting client reply' },
  { value: 'viewed', label: 'Viewed' },
  { value: 'quoted', label: 'Quoted' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'expired', label: 'Expired' },
  { value: 'closed', label: 'Closed' },
  { value: 'cancelled', label: 'Cancelled' },
]

const columns: AdminColumn<RequestRow>[] = [
  { key: 'reference', label: 'Request', primary: true },
  { key: 'buyer', label: 'Buyer' },
  { key: 'items', label: 'Requested items' },
  { key: 'status', label: 'Status' },
  { key: 'manager', label: 'Assigned manager', hideOnMobile: true },
  { key: 'shop', label: 'Shop', hideOnMobile: true },
  { key: 'created_at', label: 'Date', format: (row) => formatAdminDate(row.created_at) },
]

function rowTo(row: RequestRow) {
  return adminDetailLocation('quote-requests', row.id, route.fullPath)
}
</script>

<template>
  <AdminShell :crumbs="crumbs" :busy="loading || refreshing" @refresh="refresh">
    <AdminPageHeader
      title="Quote requests"
      description="Buyer requests submitted to Printy. Open a request to inspect its items, artwork and related quotes."
      :count="loading ? null : count"
      :loading="loading"
    />

    <form role="search" class="mt-5 rounded-2xl border border-line bg-card p-3.5 shadow-card" @submit.prevent="submitSearch">
      <div class="flex flex-wrap items-end gap-3">
        <label class="relative min-w-[220px] flex-1">
          <span class="sr-only">Search quote requests</span>
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <input
            v-model="searchInput"
            type="text"
            placeholder="Search reference, buyer, manager, shop or item"
            class="h-10 w-full rounded-xl border border-line bg-card pl-9 pr-9 text-sm text-ink placeholder:text-ink-3"
            aria-label="Search quote requests"
          >
          <button v-if="searchInput" type="button" class="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-ink-3 hover:bg-paper-2 hover:text-ink" aria-label="Clear search" @click="clearSearch">
            <X class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </label>
        <AdminSelect :model-value="filters.status" :options="statusOptions" label="Status" @update:model-value="setFilter('status', $event)" />
        <label class="flex flex-col gap-1">
          <span class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">From</span>
          <input type="date" :value="filters.date_from" aria-label="Requests from date" class="h-10 rounded-xl border border-line bg-card px-2.5 text-[13px] text-ink" @change="setFilter('date_from', ($event.target as HTMLInputElement).value)">
        </label>
        <label class="flex flex-col gap-1">
          <span class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">To</span>
          <input type="date" :value="filters.date_to" aria-label="Requests to date" class="h-10 rounded-xl border border-line bg-card px-2.5 text-[13px] text-ink" @change="setFilter('date_to', ($event.target as HTMLInputElement).value)">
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
        :title="hasActiveFilters ? 'No matching quote requests' : 'No quote requests found'"
        :message="hasActiveFilters ? 'No quote requests match the current search and filters.' : 'No quote requests were returned by the API.'"
      >
        <template v-if="hasActiveFilters" #action>
          <button type="button" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-4 text-[13px] font-semibold text-ink hover:bg-paper-2" @click="clearAllFilters">Clear filters</button>
        </template>
      </AdminStateBlock>
      <template v-else>
        <AdminTable :columns="columns" :rows="items" :row-key="(row) => row.id" :row-to="rowTo" :dimmed="refreshing">
          <template #cell-reference="{ row }">
            <span class="font-mono text-[12.5px] font-semibold text-ink">{{ row.reference }}</span>
          </template>
          <template #cell-buyer="{ row }">
            <span class="block truncate">{{ row.customer_name || '—' }}</span>
            <span class="block truncate text-[11.5px] text-ink-3">{{ row.customer_email }}</span>
          </template>
          <template #cell-items="{ row }">
            <span class="block truncate">{{ row.item_label || '—' }}</span>
            <span class="block text-[11.5px] text-ink-3">{{ row.item_count }} {{ row.item_count === 1 ? 'item' : 'items' }}</span>
          </template>
          <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" :label="row.status_label" /></template>
          <template #cell-manager="{ row }">{{ row.assigned_manager_name || '—' }}</template>
          <template #cell-shop="{ row }">{{ row.shop_name || '—' }}</template>
        </AdminTable>
        <AdminPagination :page="page" :page-size="pageSize" :total="count" :total-pages="totalPages" :loading="refreshing" @update:page="setPage" @update:page-size="setPageSize" />
      </template>
    </div>
  </AdminShell>
</template>
