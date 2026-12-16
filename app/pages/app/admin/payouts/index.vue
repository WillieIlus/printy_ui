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
useHead({ title: 'Payouts · Admin desk' })

interface PayoutRow {
  id: number
  job_id: number
  job_reference: string
  recipient_role: string
  recipient_name: string
  recipient_email: string
  amount: string
  currency: string
  status: string
  disbursement_mode: string
  waiting_reason: string
  waiting_detail: string
  failure_reason: string
  created_at: string
}

const route = useRoute()
const {
  items, count, totalPages, page, pageSize, searchInput, filters,
  loading, refreshing, error, forbidden, hasActiveFilters,
  setFilter, setPage, setPageSize, submitSearch, clearSearch, clearAllFilters, refresh, retry,
} = useAdminList<PayoutRow>({
  path: API.admin.payouts,
  filterKeys: ['status', 'role'],
})

const crumbs = computed<AdminCrumb[]>(() => [
  { label: 'Admin desk', to: ADMIN_ROOT },
  { label: 'Payouts' },
])

const statusOptions = [
  { value: '', label: 'Any status' },
  { value: 'pending', label: 'Pending' },
  { value: 'processing', label: 'Processing' },
  { value: 'released', label: 'Released' },
  { value: 'failed', label: 'Failed' },
  { value: 'on_hold', label: 'On hold' },
  { value: 'needs_review', label: 'Needs review' },
  { value: 'cancelled', label: 'Cancelled' },
]
const roleOptions = [
  { value: '', label: 'Any recipient' },
  { value: 'manager', label: 'Manager' },
  { value: 'shop', label: 'Shop' },
]

const columns: AdminColumn<PayoutRow>[] = [
  { key: 'reference', label: 'Payout', primary: true },
  { key: 'recipient', label: 'Recipient' },
  { key: 'job', label: 'Related job', hideOnMobile: true },
  { key: 'amount', label: 'Amount', align: 'right' },
  { key: 'status', label: 'Status' },
  { key: 'mode', label: 'Mode', hideOnMobile: true, format: (row) => humanizeKey(row.disbursement_mode) },
  { key: 'created_at', label: 'Date', format: (row) => formatAdminDate(row.created_at) },
]

function rowTo(row: PayoutRow) {
  return adminDetailLocation('payouts', row.id, route.fullPath)
}
</script>

<template>
  <AdminShell :crumbs="crumbs" :busy="loading || refreshing" @refresh="refresh">
    <AdminPageHeader
      title="Payouts"
      description="Manager and shop payout records. Open a payout to inspect failure details, transaction references and retry or review actions."
      :count="loading ? null : count"
      :loading="loading"
    />

    <form role="search" class="mt-5 rounded-2xl border border-line bg-card p-3.5 shadow-card" @submit.prevent="submitSearch">
      <div class="flex flex-wrap items-end gap-3">
        <label class="relative min-w-[220px] flex-1">
          <span class="sr-only">Search payouts</span>
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <input
            v-model="searchInput"
            type="text"
            placeholder="Search job, recipient, transfer reference or failure"
            class="h-10 w-full rounded-xl border border-line bg-card pl-9 pr-9 text-sm text-ink placeholder:text-ink-3"
            aria-label="Search payouts"
          >
          <button v-if="searchInput" type="button" class="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-ink-3 hover:bg-paper-2 hover:text-ink" aria-label="Clear search" @click="clearSearch">
            <X class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </label>
        <AdminSelect :model-value="filters.status" :options="statusOptions" label="Payout status" @update:model-value="setFilter('status', $event)" />
        <AdminSelect :model-value="filters.role" :options="roleOptions" label="Recipient role" @update:model-value="setFilter('role', $event)" />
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
        :title="hasActiveFilters ? 'No matching payouts' : 'No payouts found'"
        :message="hasActiveFilters ? 'No payouts match the current search and filters.' : 'No payout records were returned by the API.'"
      >
        <template v-if="hasActiveFilters" #action>
          <button type="button" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-4 text-[13px] font-semibold text-ink hover:bg-paper-2" @click="clearAllFilters">Clear filters</button>
        </template>
      </AdminStateBlock>
      <template v-else>
        <AdminTable :columns="columns" :rows="items" :row-key="(row) => row.id" :row-to="rowTo" :dimmed="refreshing">
          <template #cell-reference="{ row }">
            <span class="block font-mono text-[12.5px] font-semibold text-ink">Payout #{{ row.id }}</span>
            <span class="mt-0.5 block text-[11.5px] text-ink-3">{{ row.job_reference || `Job #${row.job_id}` }}</span>
          </template>
          <template #cell-recipient="{ row }">
            <span class="block truncate">{{ row.recipient_name || '—' }}</span>
            <span class="block truncate text-[11.5px] text-ink-3">{{ humanizeKey(row.recipient_role) }}<template v-if="row.recipient_email"> · {{ row.recipient_email }}</template></span>
          </template>
          <template #cell-job="{ row }">{{ row.job_reference || `Job #${row.job_id}` }}</template>
          <template #cell-amount="{ row }">
            <span class="font-mono text-[12.5px] font-semibold text-ink">{{ formatKSh(row.amount) }}</span>
          </template>
          <template #cell-status="{ row }">
            <AdminStatusBadge :status="row.status" :label="humanizeKey(row.status)" />
            <span v-if="row.status === 'needs_review' && (row.waiting_detail || row.waiting_reason)" class="mt-1 block text-[11px] text-amber">{{ row.waiting_detail || humanizeKey(row.waiting_reason) }}</span>
            <span v-else-if="row.status === 'failed' && row.failure_reason" class="mt-1 block text-[11px] text-red">{{ row.failure_reason }}</span>
          </template>
        </AdminTable>
        <AdminPagination :page="page" :page-size="pageSize" :total="count" :total-pages="totalPages" :loading="refreshing" @update:page="setPage" @update:page-size="setPageSize" />
      </template>
    </div>
  </AdminShell>
</template>
