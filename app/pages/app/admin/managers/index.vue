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
import { ADMIN_ROOT, adminDetailLocation, formatAdminDate, humanizeKey, type AdminColumn, type AdminCrumb } from '~/shared/admin'

definePageMeta({ layout: false, middleware: 'proto-role' })
useHead({ title: 'Managers · Admin desk' })

interface ManagerRow {
  id: number
  user_id: number
  name: string
  email: string
  phone: string
  city: string
  speciality: string
  status: string
  manager_verified: boolean
  manager_verified_at: string | null
  broker_profile_active: boolean
  last_decision: Record<string, any> | null
}

const route = useRoute()
const {
  items, count, totalPages, page, pageSize, searchInput, filters,
  loading, refreshing, error, forbidden, hasActiveFilters,
  setFilter, setPage, setPageSize, submitSearch, clearSearch, clearAllFilters, refresh, retry,
} = useAdminList<ManagerRow>({
  path: API.admin.verificationManagers,
  filterKeys: ['status'],
  defaultFilters: { status: 'all' },
  clearValues: { status: 'all' },
})

const crumbs = computed<AdminCrumb[]>(() => [
  { label: 'Admin desk', to: ADMIN_ROOT },
  { label: 'Managers' },
])

const statusOptions = [
  { value: 'all', label: 'All managers' },
  { value: 'pending', label: 'Pending' },
  { value: 'verified', label: 'Verified' },
  { value: 'rejected', label: 'Rejected' },
]

const columns: AdminColumn<ManagerRow>[] = [
  { key: 'name', label: 'Manager', primary: true },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone', hideOnMobile: true },
  { key: 'city', label: 'City' },
  { key: 'speciality', label: 'Speciality', hideOnMobile: true },
  { key: 'status', label: 'Verification' },
  { key: 'verified_at', label: 'Verified', hideOnMobile: true, format: (row) => formatAdminDate(row.manager_verified_at) },
  { key: 'review', label: 'Action' },
]

function rowTo(row: ManagerRow) {
  return adminDetailLocation('managers', row.user_id, route.fullPath)
}
</script>

<template>
  <AdminShell :crumbs="crumbs" :busy="loading || refreshing" @refresh="refresh">
    <AdminPageHeader
      title="Managers"
      description="Manager verification queue. Open a manager to review their application, verification history and decide."
      :count="loading ? null : count"
      :loading="loading"
    />

    <form role="search" class="mt-5 rounded-2xl border border-line bg-card p-3.5 shadow-card" @submit.prevent="submitSearch">
      <div class="flex flex-wrap items-end gap-3">
        <label class="relative min-w-[220px] flex-1">
          <span class="sr-only">Search managers</span>
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <input
            v-model="searchInput"
            type="text"
            placeholder="Search name, email, phone, city or speciality"
            class="h-10 w-full rounded-xl border border-line bg-card pl-9 pr-9 text-sm text-ink placeholder:text-ink-3"
            aria-label="Search managers"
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
        :title="hasActiveFilters ? 'No matching managers' : 'No managers found'"
        :message="hasActiveFilters ? 'No managers match the current search and filters.' : 'No manager accounts were returned by the API.'"
      >
        <template v-if="hasActiveFilters" #action>
          <button type="button" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-4 text-[13px] font-semibold text-ink hover:bg-paper-2" @click="clearAllFilters">Clear filters</button>
        </template>
      </AdminStateBlock>
      <template v-else>
        <AdminTable :columns="columns" :rows="items" :row-key="(row) => row.user_id" :row-to="rowTo" :dimmed="refreshing">
          <template #cell-name="{ row }">
            <span class="block font-semibold text-ink">{{ row.name || row.email || `Manager #${row.user_id}` }}</span>
            <span class="mt-0.5 block text-[11.5px] font-normal text-ink-3">{{ row.email }}</span>
          </template>
          <template #cell-speciality="{ row }">{{ row.speciality || '—' }}</template>
          <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" :label="humanizeKey(row.status)" /></template>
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
