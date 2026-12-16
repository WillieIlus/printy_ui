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

definePageMeta({ layout: false, middleware: 'proto-role' })
useHead({ title: 'Disputes · Admin desk' })

interface DisputeRow {
  job_id: number
  code: string
  title: string
  status: string
  payment_status: string
  exception_status: string
  dispute_open: boolean
  disputed_at: string | null
  payout_hold: boolean
  amounts: { client_total: string | null; manager_payout: string | null; shop_payout: string | null; printy_fee: string | null }
  reason: string
  client: string
  manager: string
  shop: string
  updated_at: string
}

const route = useRoute()
const {
  items, count, totalPages, page, pageSize, searchInput, filters,
  loading, refreshing, error, forbidden, hasActiveFilters,
  setFilter, setPage, setPageSize, submitSearch, clearSearch, clearAllFilters, refresh, retry,
} = useAdminList<DisputeRow>({
  path: API.admin.disputes,
  filterKeys: ['payout_hold'],
})

const crumbs = computed<AdminCrumb[]>(() => [
  { label: 'Admin desk', to: ADMIN_ROOT },
  { label: 'Disputes' },
])

const holdOptions = [
  { value: '', label: 'Any hold state' },
  { value: 'true', label: 'Payout on hold' },
  { value: 'false', label: 'No payout hold' },
]

const columns: AdminColumn<DisputeRow>[] = [
  { key: 'code', label: 'Dispute', primary: true },
  { key: 'parties', label: 'Parties' },
  { key: 'reason', label: 'Reason' },
  { key: 'amount', label: 'Client total', align: 'right' },
  { key: 'status', label: 'Status' },
  { key: 'disputed_at', label: 'Disputed', format: (row) => formatAdminDate(row.disputed_at) },
]

function rowTo(row: DisputeRow) {
  return adminDetailLocation('disputes', row.job_id, route.fullPath)
}
</script>

<template>
  <AdminShell :crumbs="crumbs" :busy="loading || refreshing" @refresh="refresh">
    <AdminPageHeader
      title="Disputes"
      description="Jobs with an open dispute. Open a dispute to review evidence, messages, money and resolution actions."
      :count="loading ? null : count"
      :loading="loading"
    />

    <form role="search" class="mt-5 rounded-2xl border border-line bg-card p-3.5 shadow-card" @submit.prevent="submitSearch">
      <div class="flex flex-wrap items-end gap-3">
        <label class="relative min-w-[220px] flex-1">
          <span class="sr-only">Search disputes</span>
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <input
            v-model="searchInput"
            type="text"
            placeholder="Search job, title, buyer, manager or shop"
            class="h-10 w-full rounded-xl border border-line bg-card pl-9 pr-9 text-sm text-ink placeholder:text-ink-3"
            aria-label="Search disputes"
          >
          <button v-if="searchInput" type="button" class="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-ink-3 hover:bg-paper-2 hover:text-ink" aria-label="Clear search" @click="clearSearch">
            <X class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </label>
        <AdminSelect :model-value="filters.payout_hold" :options="holdOptions" label="Payout hold" @update:model-value="setFilter('payout_hold', $event)" />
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
        :title="hasActiveFilters ? 'No matching disputes' : 'No open disputes'"
        :message="hasActiveFilters ? 'No disputes match the current search and filters.' : 'There are no jobs with an open dispute right now.'"
      >
        <template v-if="hasActiveFilters" #action>
          <button type="button" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-4 text-[13px] font-semibold text-ink hover:bg-paper-2" @click="clearAllFilters">Clear filters</button>
        </template>
      </AdminStateBlock>
      <template v-else>
        <AdminTable :columns="columns" :rows="items" :row-key="(row) => row.job_id" :row-to="rowTo" :dimmed="refreshing">
          <template #cell-code="{ row }">
            <span class="block font-mono text-[12.5px] font-semibold text-ink">{{ row.code }}</span>
            <span class="mt-0.5 block truncate text-[11.5px] font-normal text-ink-3">{{ row.title || '—' }}</span>
          </template>
          <template #cell-parties="{ row }">
            <span class="block truncate">Buyer: {{ row.client || '—' }}</span>
            <span class="block truncate text-[11.5px] text-ink-3">Manager: {{ row.manager || '—' }} · Shop: {{ row.shop || '—' }}</span>
          </template>
          <template #cell-reason="{ row }">
            <span class="line-clamp-2 block max-w-xs text-[12.5px]">{{ row.reason || 'No reason recorded' }}</span>
          </template>
          <template #cell-amount="{ row }">
            <span class="font-mono text-[12.5px] font-semibold text-ink">{{ formatKSh(row.amounts?.client_total) || '—' }}</span>
          </template>
          <template #cell-status="{ row }">
            <div class="flex flex-wrap gap-1">
              <AdminStatusBadge :status="row.status" :label="humanizeKey(row.status)" />
              <AdminStatusBadge v-if="row.payout_hold" status="on_hold" label="Payout hold" />
            </div>
          </template>
        </AdminTable>
        <AdminPagination :page="page" :page-size="pageSize" :total="count" :total-pages="totalPages" :loading="refreshing" @update:page="setPage" @update:page-size="setPageSize" />
      </template>
    </div>
  </AdminShell>
</template>
