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
import {
  ADMIN_ROOT,
  adminDetailLocation,
  formatAdminDate,
  type AdminColumn,
  type AdminCrumb,
} from '~/shared/admin'

definePageMeta({ layout: false, middleware: 'proto-role' })
useHead({ title: 'Users · Admin desk' })

interface UserRow {
  id: number
  name: string
  email: string
  phone: string
  role: string
  role_label: string
  is_active: boolean
  verification_status: string | null
  city: string
  date_joined: string
  last_login: string | null
}

const route = useRoute()

const {
  items, count, totalPages, page, pageSize, searchInput, filters,
  loading, refreshing, error, forbidden, hasActiveFilters,
  setFilter, setPage, setPageSize, submitSearch, clearSearch, clearAllFilters, refresh, retry,
} = useAdminList<UserRow>({
  path: API.admin.users,
  filterKeys: ['role', 'is_active', 'verification_status', 'date_from', 'date_to'],
})

const crumbs = computed<AdminCrumb[]>(() => [
  { label: 'Admin desk', to: ADMIN_ROOT },
  { label: 'Users' },
])

const roleOptions = [
  { value: '', label: 'All roles' },
  { value: 'client', label: 'Client' },
  { value: 'partner', label: 'Partner' },
  { value: 'broker', label: 'Broker' },
  { value: 'production', label: 'Production' },
  { value: 'shop_owner', label: 'Shop owner' },
  { value: 'printer', label: 'Printer' },
  { value: 'staff', label: 'Staff' },
  { value: 'admin', label: 'Admin' },
  { value: 'super_admin', label: 'Super admin' },
]

const statusOptions = [
  { value: '', label: 'Any status' },
  { value: 'true', label: 'Active' },
  { value: 'false', label: 'Inactive' },
]

const verificationOptions = [
  { value: '', label: 'Any verification' },
  { value: 'verified', label: 'Verified' },
  { value: 'pending', label: 'Pending' },
  { value: 'rejected', label: 'Rejected' },
]

const columns: AdminColumn<UserRow>[] = [
  { key: 'name', label: 'Name', primary: true },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone', hideOnMobile: true },
  { key: 'role', label: 'Role' },
  { key: 'account', label: 'Account status' },
  { key: 'verification', label: 'Verification' },
  { key: 'date_joined', label: 'Registered', format: (row) => formatAdminDate(row.date_joined) },
]

function rowTo(row: UserRow) {
  return adminDetailLocation('users', row.id, route.fullPath)
}
</script>

<template>
  <AdminShell :crumbs="crumbs" :busy="loading || refreshing" @refresh="refresh">
    <AdminPageHeader
      title="Users"
      description="Every registered Printy account. Open a user to see their profile, activity and linked records."
      :count="loading ? null : count"
      :loading="loading"
    />

    <form role="search" class="mt-5 rounded-2xl border border-line bg-card p-3.5 shadow-card" @submit.prevent="submitSearch">
      <div class="flex flex-wrap items-end gap-3">
        <label class="relative min-w-[220px] flex-1">
          <span class="sr-only">Search users</span>
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <input
            v-model="searchInput"
            type="text"
            placeholder="Search name, email or phone"
            class="h-10 w-full rounded-xl border border-line bg-card pl-9 pr-9 text-sm text-ink placeholder:text-ink-3"
            aria-label="Search users by name, email or phone"
          >
          <button
            v-if="searchInput"
            type="button"
            class="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-ink-3 hover:bg-paper-2 hover:text-ink"
            aria-label="Clear search"
            @click="clearSearch"
          >
            <X class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </label>
        <AdminSelect :model-value="filters.role" :options="roleOptions" label="Role" @update:model-value="setFilter('role', $event)" />
        <AdminSelect :model-value="filters.is_active" :options="statusOptions" label="Account" @update:model-value="setFilter('is_active', $event)" />
        <AdminSelect :model-value="filters.verification_status" :options="verificationOptions" label="Verification" @update:model-value="setFilter('verification_status', $event)" />
        <label class="flex flex-col gap-1">
          <span class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">Joined from</span>
          <input
            type="date"
            :value="filters.date_from"
            aria-label="Joined from date"
            class="h-10 rounded-xl border border-line bg-card px-2.5 text-[13px] text-ink"
            @change="setFilter('date_from', ($event.target as HTMLInputElement).value)"
          >
        </label>
        <label class="flex flex-col gap-1">
          <span class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">Joined to</span>
          <input
            type="date"
            :value="filters.date_to"
            aria-label="Joined to date"
            class="h-10 rounded-xl border border-line bg-card px-2.5 text-[13px] text-ink"
            @change="setFilter('date_to', ($event.target as HTMLInputElement).value)"
          >
        </label>
        <button
          type="button"
          class="h-10 rounded-xl border border-line bg-card px-3 text-xs font-semibold text-ink-2 hover:bg-paper-2 disabled:cursor-not-allowed disabled:opacity-40"
          :disabled="!hasActiveFilters"
          @click="clearAllFilters"
        >
          Clear filters
        </button>
      </div>
    </form>

    <div class="mt-4">
      <AdminStateBlock v-if="loading" kind="loading" />
      <AdminStateBlock v-else-if="forbidden" kind="forbidden" :message="error">
        <template #action>
          <NuxtLink :to="ADMIN_ROOT" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-4 text-[13px] font-semibold text-ink hover:bg-paper-2">Back to overview</NuxtLink>
        </template>
      </AdminStateBlock>
      <AdminStateBlock v-else-if="error" kind="error" :message="error" @retry="retry" />
      <AdminStateBlock
        v-else-if="!items.length"
        kind="empty"
        :title="hasActiveFilters ? 'No matching users' : 'No users found'"
        :message="hasActiveFilters ? 'No users match the current search and filters.' : 'No registered accounts were returned by the API.'"
      >
        <template v-if="hasActiveFilters" #action>
          <button type="button" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-4 text-[13px] font-semibold text-ink hover:bg-paper-2" @click="clearAllFilters">Clear filters</button>
        </template>
      </AdminStateBlock>
      <template v-else>
        <AdminTable
          :columns="columns"
          :rows="items"
          :row-key="(row) => row.id"
          :row-to="rowTo"
          :dimmed="refreshing"
        >
          <template #cell-name="{ row }">
            <span class="font-semibold text-ink">{{ row.name || row.email || `User #${row.id}` }}</span>
          </template>
          <template #cell-role="{ row }">
            {{ row.role_label || row.role }}
          </template>
          <template #cell-account="{ row }">
            <AdminStatusBadge :status="row.is_active ? 'active' : 'inactive'" :label="row.is_active ? 'Active' : 'Inactive'" />
          </template>
          <template #cell-verification="{ row }">
            <AdminStatusBadge v-if="row.verification_status" :status="row.verification_status" />
            <span v-else class="text-ink-3">—</span>
          </template>
        </AdminTable>
        <AdminPagination
          :page="page"
          :page-size="pageSize"
          :total="count"
          :total-pages="totalPages"
          :loading="refreshing"
          @update:page="setPage"
          @update:page-size="setPageSize"
        />
      </template>
    </div>
  </AdminShell>
</template>
