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
import { ADMIN_ROOT, adminDetailLocation, formatAdminDate, humanizeKey, type AdminColumn, type AdminCrumb } from '~/shared/admin'
import { custodyPayBadge } from '~/shared/payout-run'

definePageMeta({ layout: false, middleware: 'proto-role' })
useHead({ title: 'Custody · Admin desk' })

interface CustodyRow {
  job_id: number
  code: string
  status: string
  payment_status: string
  custody_status: string
  payout_hold: boolean
  can_release: boolean
  release_blockers?: Array<{ code?: string; detail?: string }>
  payout_badge?: string
  custody_badge?: string
  amounts: { client_total: string | null; manager_payout: string | null; shop_payout: string | null; printy_fee: string | null }
  updated_at: string
}

const route = useRoute()
const {
  items, count, totalPages, page, pageSize, searchInput, filters,
  loading, refreshing, error, forbidden, hasActiveFilters,
  setFilter, setPage, setPageSize, submitSearch, clearSearch, clearAllFilters, refresh, retry,
} = useAdminList<CustodyRow>({
  path: API.admin.custody,
  filterKeys: ['status'],
})

const crumbs = computed<AdminCrumb[]>(() => [
  { label: 'Admin desk', to: ADMIN_ROOT },
  { label: 'Custody' },
])

const statusOptions = [
  { value: '', label: 'All custody jobs' },
  { value: 'held', label: 'Held' },
  { value: 'released', label: 'Released' },
  { value: 'awaiting', label: 'Awaiting' },
]

const columns: AdminColumn<CustodyRow>[] = [
  { key: 'code', label: 'Job', primary: true },
  { key: 'payBadge', label: 'Payout' },
  { key: 'jobStatus', label: 'Job status' },
  { key: 'payment', label: 'Payment status' },
  { key: 'custody', label: 'Custody' },
  { key: 'amount', label: 'Client total', align: 'right' },
  { key: 'updated_at', label: 'Updated', format: (row) => formatAdminDate(row.updated_at) },
]

function rowTo(row: CustodyRow) {
  return adminDetailLocation('jobs', row.job_id, route.fullPath)
}
</script>

<template>
  <AdminShell :crumbs="crumbs" :busy="loading || refreshing" @refresh="refresh">
    <AdminPageHeader
      title="Custody"
      description="Funds held in custody for paid jobs. Open a job to release custody when it is completed and eligible."
      :count="loading ? null : count"
      :loading="loading"
    />

    <form role="search" class="mt-5 rounded-2xl border border-line bg-card p-3.5 shadow-card" @submit.prevent="submitSearch">
      <div class="flex flex-wrap items-end gap-3">
        <label class="relative min-w-[220px] flex-1">
          <span class="sr-only">Search custody records</span>
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <input
            v-model="searchInput"
            type="text"
            placeholder="Search job, title, buyer, manager or shop"
            class="h-10 w-full rounded-xl border border-line bg-card pl-9 pr-9 text-sm text-ink placeholder:text-ink-3"
            aria-label="Search custody records"
          >
          <button v-if="searchInput" type="button" class="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-ink-3 hover:bg-paper-2 hover:text-ink" aria-label="Clear search" @click="clearSearch">
            <X class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </label>
        <AdminSelect :model-value="filters.status" :options="statusOptions" label="Custody status" @update:model-value="setFilter('status', $event)" />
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
        :title="hasActiveFilters ? 'No matching custody records' : 'No custody records'"
        :message="hasActiveFilters ? 'No custody records match the current search and filters.' : 'No paid jobs with custody records were returned by the API.'"
      >
        <template v-if="hasActiveFilters" #action>
          <button type="button" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-4 text-[13px] font-semibold text-ink hover:bg-paper-2" @click="clearAllFilters">Clear filters</button>
        </template>
      </AdminStateBlock>
      <template v-else>
        <AdminTable :columns="columns" :rows="items" :row-key="(row) => row.job_id" :row-to="rowTo" :dimmed="refreshing">
          <template #cell-code="{ row }">
            <span class="block font-mono text-[12.5px] font-semibold text-ink">{{ row.code }}</span>
          </template>
          <template #cell-payBadge="{ row }">
            <AdminStatusBadge :status="custodyPayBadge(row).status" :label="custodyPayBadge(row).label" />
          </template>
          <template #cell-jobStatus="{ row }"><AdminStatusBadge :status="row.status" :label="humanizeKey(row.status)" /></template>
          <template #cell-payment="{ row }"><AdminStatusBadge :status="row.payment_status" :label="humanizeKey(row.payment_status)" /></template>
          <template #cell-custody="{ row }">
            <AdminStatusBadge :status="row.custody_status" :label="humanizeKey(row.custody_status)" />
            <span v-if="row.payout_hold" class="mt-1 block text-[11px] text-amber">Payout on hold</span>
            <span v-else-if="row.can_release" class="mt-1 block text-[11px] text-ink-3">Ready to release</span>
          </template>
          <template #cell-amount="{ row }">
            <span class="font-mono text-[12.5px] font-semibold text-ink">{{ formatKSh(row.amounts?.client_total) || '—' }}</span>
            <span class="mt-0.5 block font-mono text-[10px] text-ink-3">shop {{ formatKSh(row.amounts?.shop_payout) || '—' }} · manager {{ formatKSh(row.amounts?.manager_payout) || '—' }}</span>
          </template>
        </AdminTable>
        <AdminPagination :page="page" :page-size="pageSize" :total="count" :total-pages="totalPages" :loading="refreshing" @update:page="setPage" @update:page-size="setPageSize" />
      </template>
    </div>
  </AdminShell>
</template>
