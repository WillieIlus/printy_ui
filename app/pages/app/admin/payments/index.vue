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
useHead({ title: 'Payments · Admin desk' })

interface PaymentRow {
  id: number
  reference: string
  status: string
  status_label: string
  amount: string | null
  method: string
  method_label: string
  payer_name: string
  payer_email: string
  managed_job_reference: string
  quote_reference: string
  created_at: string
  can_review: boolean
}

const route = useRoute()
const {
  items, count, totalPages, page, pageSize, searchInput, filters,
  loading, refreshing, error, forbidden, hasActiveFilters,
  setFilter, setPage, setPageSize, submitSearch, clearSearch, clearAllFilters, refresh, retry,
} = useAdminList<PaymentRow>({
  path: API.admin.payments,
  filterKeys: ['status', 'method', 'date_from', 'date_to'],
})

const crumbs = computed<AdminCrumb[]>(() => [
  { label: 'Admin desk', to: ADMIN_ROOT },
  { label: 'Payments' },
])

const statusOptions = [
  { value: '', label: 'Any status' },
  { value: 'pending', label: 'Pending' },
  { value: 'processing', label: 'Processing' },
  { value: 'paid', label: 'Paid' },
  { value: 'failed', label: 'Failed' },
  { value: 'needs_review', label: 'Needs review' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'expired', label: 'Expired' },
]
const methodOptions = [
  { value: '', label: 'Any method' },
  { value: 'mpesa', label: 'M-Pesa' },
  { value: 'cash', label: 'Cash' },
  { value: 'manual', label: 'Manual' },
]

const columns: AdminColumn<PaymentRow>[] = [
  { key: 'reference', label: 'Payment', primary: true },
  { key: 'payer', label: 'Payer' },
  { key: 'job', label: 'Related job', hideOnMobile: true },
  { key: 'amount', label: 'Amount', align: 'right' },
  { key: 'status', label: 'Status' },
  { key: 'method', label: 'Method', hideOnMobile: true },
  { key: 'created_at', label: 'Date', format: (row) => formatAdminDate(row.created_at) },
]

function rowTo(row: PaymentRow) {
  return adminDetailLocation('payments', row.id, route.fullPath)
}
</script>

<template>
  <AdminShell :crumbs="crumbs" :busy="loading || refreshing" @refresh="refresh">
    <AdminPageHeader
      title="Payments"
      description="Canonical payment records. Open a payment to inspect its M-Pesa details, custody position and available review actions."
      :count="loading ? null : count"
      :loading="loading"
    >
      <template #actions>
        <NuxtLink :to="`${ADMIN_ROOT}/payments?status=needs_review`" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-3.5 text-[13px] font-semibold text-ink hover:bg-paper-2">
          Needs review
        </NuxtLink>
      </template>
    </AdminPageHeader>

    <form role="search" class="mt-5 rounded-2xl border border-line bg-card p-3.5 shadow-card" @submit.prevent="submitSearch">
      <div class="flex flex-wrap items-end gap-3">
        <label class="relative min-w-[220px] flex-1">
          <span class="sr-only">Search payments</span>
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <input
            v-model="searchInput"
            type="text"
            placeholder="Search reference, receipt, payer, phone, job or quote"
            class="h-10 w-full rounded-xl border border-line bg-card pl-9 pr-9 text-sm text-ink placeholder:text-ink-3"
            aria-label="Search payments"
          >
          <button v-if="searchInput" type="button" class="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-ink-3 hover:bg-paper-2 hover:text-ink" aria-label="Clear search" @click="clearSearch">
            <X class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </label>
        <AdminSelect :model-value="filters.status" :options="statusOptions" label="Payment status" @update:model-value="setFilter('status', $event)" />
        <AdminSelect :model-value="filters.method" :options="methodOptions" label="Method" @update:model-value="setFilter('method', $event)" />
        <label class="flex flex-col gap-1">
          <span class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">From</span>
          <input type="date" :value="filters.date_from" aria-label="Payments from date" class="h-10 rounded-xl border border-line bg-card px-2.5 text-[13px] text-ink" @change="setFilter('date_from', ($event.target as HTMLInputElement).value)">
        </label>
        <label class="flex flex-col gap-1">
          <span class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">To</span>
          <input type="date" :value="filters.date_to" aria-label="Payments to date" class="h-10 rounded-xl border border-line bg-card px-2.5 text-[13px] text-ink" @change="setFilter('date_to', ($event.target as HTMLInputElement).value)">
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
        :title="hasActiveFilters ? 'No matching payments' : 'No payments found'"
        :message="hasActiveFilters ? 'No payments match the current search and filters.' : 'No payment records were returned by the API.'"
      >
        <template v-if="hasActiveFilters" #action>
          <button type="button" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-4 text-[13px] font-semibold text-ink hover:bg-paper-2" @click="clearAllFilters">Clear filters</button>
        </template>
      </AdminStateBlock>
      <template v-else>
        <AdminTable :columns="columns" :rows="items" :row-key="(row) => row.id" :row-to="rowTo" :dimmed="refreshing">
          <template #cell-reference="{ row }">
            <span class="block font-mono text-[12.5px] font-semibold text-ink">{{ row.reference }}</span>
            <span v-if="row.can_review" class="mt-0.5 block text-[11px] font-semibold text-amber">Needs review</span>
          </template>
          <template #cell-payer="{ row }">
            <span class="block truncate">{{ row.payer_name || '—' }}</span>
            <span class="block truncate text-[11.5px] text-ink-3">{{ row.payer_email }}</span>
          </template>
          <template #cell-job="{ row }">{{ row.managed_job_reference || row.quote_reference || '—' }}</template>
          <template #cell-amount="{ row }">
            <span class="font-mono text-[12.5px] font-semibold text-ink">{{ formatKSh(row.amount) || '—' }}</span>
          </template>
          <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" :label="row.status_label" /></template>
        </AdminTable>
        <AdminPagination :page="page" :page-size="pageSize" :total="count" :total-pages="totalPages" :loading="refreshing" @update:page="setPage" @update:page-size="setPageSize" />
      </template>
    </div>
  </AdminShell>
</template>
