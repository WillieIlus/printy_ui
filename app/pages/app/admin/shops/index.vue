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
import { ADMIN_LIST_PATHS, ADMIN_ROOT, adminDetailLocation, formatAdminDate, type AdminColumn, type AdminCrumb } from '~/shared/admin'

definePageMeta({ layout: false, middleware: 'proto-role' })
useHead({ title: 'Shops · Admin desk' })

interface ShopRow {
  id: number
  name: string
  slug: string
  owner_name: string
  owner_email: string
  city: string
  phone_number: string
  is_active: boolean
  is_public: boolean
  is_confirmed: boolean
  status: string
  next_step: string
  created_at: string
}

const route = useRoute()
const {
  items, count, totalPages, page, pageSize, searchInput, filters,
  loading, refreshing, error, forbidden, hasActiveFilters,
  setFilter, setPage, setPageSize, submitSearch, clearSearch, clearAllFilters, refresh, retry,
} = useAdminList<ShopRow>({
  path: API.admin.shops,
  filterKeys: ['status', 'is_active', 'is_public', 'date_from', 'date_to'],
})

const crumbs = computed<AdminCrumb[]>(() => [
  { label: 'Admin desk', to: ADMIN_ROOT },
  { label: 'Shops' },
])

const statusOptions = [
  { value: '', label: 'Any verification' },
  { value: 'verified', label: 'Verified' },
  { value: 'pending', label: 'Pending' },
  { value: 'rejected', label: 'Rejected' },
]
const activeOptions = [
  { value: '', label: 'Any activity' },
  { value: 'true', label: 'Active' },
  { value: 'false', label: 'Inactive' },
]
const publicOptions = [
  { value: '', label: 'Any visibility' },
  { value: 'true', label: 'Public' },
  { value: 'false', label: 'Not public' },
]

const columns: AdminColumn<ShopRow>[] = [
  { key: 'name', label: 'Shop', primary: true },
  { key: 'owner', label: 'Owner' },
  { key: 'city', label: 'Location' },
  { key: 'status', label: 'Verification' },
  { key: 'active', label: 'Active' },
  { key: 'public', label: 'Visibility' },
  { key: 'created_at', label: 'Registered', format: (row) => formatAdminDate(row.created_at) },
]

function rowTo(row: ShopRow) {
  return adminDetailLocation('shops', row.id, route.fullPath)
}
</script>

<template>
  <AdminShell :crumbs="crumbs" :busy="loading || refreshing" @refresh="refresh">
    <AdminPageHeader
      title="Shops"
      description="Every print partner on Printy. Open a shop to inspect its profile, verification setup and production history."
      :count="loading ? null : count"
      :loading="loading"
    >
      <template #actions>
        <NuxtLink :to="`${ADMIN_LIST_PATHS.printers}?status=pending`" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-3.5 text-[13px] font-semibold text-ink hover:bg-paper-2">
          Review pending shops
        </NuxtLink>
      </template>
    </AdminPageHeader>

    <form role="search" class="mt-5 rounded-2xl border border-line bg-card p-3.5 shadow-card" @submit.prevent="submitSearch">
      <div class="flex flex-wrap items-end gap-3">
        <label class="relative min-w-[220px] flex-1">
          <span class="sr-only">Search shops</span>
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <input
            v-model="searchInput"
            type="text"
            placeholder="Search shop, owner, city or phone"
            class="h-10 w-full rounded-xl border border-line bg-card pl-9 pr-9 text-sm text-ink placeholder:text-ink-3"
            aria-label="Search shops by name, owner, city or phone"
          >
          <button v-if="searchInput" type="button" class="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-ink-3 hover:bg-paper-2 hover:text-ink" aria-label="Clear search" @click="clearSearch">
            <X class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </label>
        <AdminSelect :model-value="filters.status" :options="statusOptions" label="Verification" @update:model-value="setFilter('status', $event)" />
        <AdminSelect :model-value="filters.is_active" :options="activeOptions" label="Account" @update:model-value="setFilter('is_active', $event)" />
        <AdminSelect :model-value="filters.is_public" :options="publicOptions" label="Visibility" @update:model-value="setFilter('is_public', $event)" />
        <label class="flex flex-col gap-1">
          <span class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">Registered from</span>
          <input type="date" :value="filters.date_from" aria-label="Registered from date" class="h-10 rounded-xl border border-line bg-card px-2.5 text-[13px] text-ink" @change="setFilter('date_from', ($event.target as HTMLInputElement).value)">
        </label>
        <label class="flex flex-col gap-1">
          <span class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">Registered to</span>
          <input type="date" :value="filters.date_to" aria-label="Registered to date" class="h-10 rounded-xl border border-line bg-card px-2.5 text-[13px] text-ink" @change="setFilter('date_to', ($event.target as HTMLInputElement).value)">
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
        :title="hasActiveFilters ? 'No matching shops' : 'No shops found'"
        :message="hasActiveFilters ? 'No shops match the current search and filters.' : 'No print partners were returned by the API.'"
      >
        <template v-if="hasActiveFilters" #action>
          <button type="button" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-4 text-[13px] font-semibold text-ink hover:bg-paper-2" @click="clearAllFilters">Clear filters</button>
        </template>
      </AdminStateBlock>
      <template v-else>
        <AdminTable :columns="columns" :rows="items" :row-key="(row) => row.id" :row-to="rowTo" :dimmed="refreshing">
          <template #cell-name="{ row }">
            <span class="font-semibold text-ink">{{ row.name || `Shop #${row.id}` }}</span>
          </template>
          <template #cell-owner="{ row }">
            <span class="block truncate">{{ row.owner_name || '—' }}</span>
            <span class="block truncate text-[11.5px] text-ink-3">{{ row.owner_email }}</span>
          </template>
          <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" /></template>
          <template #cell-active="{ row }"><AdminStatusBadge :status="row.is_active ? 'active' : 'inactive'" :label="row.is_active ? 'Active' : 'Inactive'" /></template>
          <template #cell-public="{ row }">{{ row.is_public ? 'Public' : 'Not public' }}</template>
        </AdminTable>
        <AdminPagination :page="page" :page-size="pageSize" :total="count" :total-pages="totalPages" :loading="refreshing" @update:page="setPage" @update:page-size="setPageSize" />
      </template>
    </div>
  </AdminShell>
</template>
