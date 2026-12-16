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
import { ADMIN_LIST_PATHS, ADMIN_ROOT, adminDetailLocation, humanizeKey, type AdminColumn, type AdminCrumb } from '~/shared/admin'

definePageMeta({ layout: false, middleware: 'proto-role' })
useHead({ title: 'Shop verification · Admin desk' })

interface PrinterRow {
  id: number
  name: string
  slug: string
  owner_id: number
  owner_email: string
  city: string
  is_active: boolean
  is_public: boolean
  is_confirmed: boolean
  status: string
  next_step: string
  missing_steps: string[]
}

const route = useRoute()
const {
  items, count, totalPages, page, pageSize, searchInput, filters,
  loading, refreshing, error, forbidden, hasActiveFilters,
  setFilter, setPage, setPageSize, submitSearch, clearSearch, clearAllFilters, refresh, retry,
} = useAdminList<PrinterRow>({
  path: API.admin.verificationPrinters,
  filterKeys: ['status'],
  defaultFilters: { status: 'pending' },
  clearValues: { status: 'all' },
})

const crumbs = computed<AdminCrumb[]>(() => [
  { label: 'Admin desk', to: ADMIN_ROOT },
  { label: 'Shop verification' },
])

const statusOptions = [
  { value: 'all', label: 'All shops' },
  { value: 'pending', label: 'Pending' },
  { value: 'verified', label: 'Verified' },
  { value: 'rejected', label: 'Rejected' },
]

const columns: AdminColumn<PrinterRow>[] = [
  { key: 'name', label: 'Shop', primary: true },
  { key: 'owner', label: 'Owner' },
  { key: 'city', label: 'City' },
  { key: 'status', label: 'Verification' },
  { key: 'setup', label: 'Setup', hideOnMobile: true },
  { key: 'review', label: 'Action' },
]

function rowTo(row: PrinterRow) {
  return adminDetailLocation('printers', row.id, route.fullPath)
}
</script>

<template>
  <AdminShell :crumbs="crumbs" :busy="loading || refreshing" @refresh="refresh">
    <AdminPageHeader
      title="Shop verification"
      description="Review print shop applications awaiting verification. Open a shop record to inspect its setup and approve or reject it."
      :count="loading ? null : count"
      :loading="loading"
    >
      <template #actions>
        <NuxtLink :to="ADMIN_LIST_PATHS.shops" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-3.5 text-[13px] font-semibold text-ink hover:bg-paper-2">
          View all shops
        </NuxtLink>
      </template>
    </AdminPageHeader>

    <form role="search" class="mt-5 rounded-2xl border border-line bg-card p-3.5 shadow-card" @submit.prevent="submitSearch">
      <div class="flex flex-wrap items-end gap-3">
        <label class="relative min-w-[220px] flex-1">
          <span class="sr-only">Search shop applications</span>
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <input
            v-model="searchInput"
            type="text"
            placeholder="Search shop, owner, email, city or phone"
            class="h-10 w-full rounded-xl border border-line bg-card pl-9 pr-9 text-sm text-ink placeholder:text-ink-3"
            aria-label="Search shop applications"
          >
          <button v-if="searchInput" type="button" class="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-ink-3 hover:bg-paper-2 hover:text-ink" aria-label="Clear search" @click="clearSearch">
            <X class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </label>
        <AdminSelect :model-value="filters.status" :options="statusOptions" label="Verification status" @update:model-value="setFilter('status', $event)" />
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
        :title="hasActiveFilters ? 'No matching shops' : 'No shops in this queue'"
        :message="hasActiveFilters ? 'No shops match the current search and verification filter.' : (filters.status === 'pending' ? 'No shops are awaiting verification.' : 'No shops were returned by the API.')"
      >
        <template v-if="hasActiveFilters" #action>
          <button type="button" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-4 text-[13px] font-semibold text-ink hover:bg-paper-2" @click="clearAllFilters">Clear filters</button>
        </template>
      </AdminStateBlock>
      <template v-else>
        <AdminTable :columns="columns" :rows="items" :row-key="(row) => row.id" :row-to="rowTo" :dimmed="refreshing">
          <template #cell-name="{ row }">
            <span class="block font-semibold text-ink">{{ row.name || `Shop #${row.id}` }}</span>
            <span class="mt-0.5 block text-[11.5px] font-normal text-ink-3">{{ row.slug }}</span>
          </template>
          <template #cell-owner="{ row }">
            <span class="block truncate">{{ row.owner_email || '—' }}</span>
            <span v-if="row.owner_id" class="block truncate font-mono text-[11px] text-ink-3">Owner #{{ row.owner_id }}</span>
          </template>
          <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" :label="humanizeKey(row.status)" /></template>
          <template #cell-setup="{ row }">
            <span class="block">{{ row.is_confirmed ? 'Rate card confirmed' : 'Rate card incomplete' }}</span>
            <span class="block text-[11.5px] text-ink-3">{{ row.next_step ? humanizeKey(row.next_step) : '—' }}</span>
          </template>
          <template #cell-review="{ row }">
            <NuxtLink
              :to="rowTo(row)"
              class="inline-flex h-8 items-center rounded-lg border border-line bg-card px-2.5 text-xs font-semibold text-ink hover:bg-paper-2"
              @click.stop
            >
              Review
            </NuxtLink>
          </template>
        </AdminTable>
        <AdminPagination :page="page" :page-size="pageSize" :total="count" :total-pages="totalPages" :loading="refreshing" @update:page="setPage" @update:page-size="setPageSize" />
      </template>
    </div>
  </AdminShell>
</template>
