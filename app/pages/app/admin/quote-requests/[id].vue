<script setup lang="ts">
import { computed } from 'vue'
import { ArrowLeft, Paperclip } from 'lucide-vue-next'
import AdminShell from '~/components/admin/Shell.vue'
import AdminPageHeader from '~/components/admin/PageHeader.vue'
import AdminSection from '~/components/admin/Section.vue'
import AdminDetailList from '~/components/admin/DetailList.vue'
import AdminTable from '~/components/admin/Table.vue'
import AdminStateBlock from '~/components/admin/StateBlock.vue'
import AdminStatusBadge from '~/components/admin/StatusBadge.vue'
import AdminEventTimeline from '~/components/admin/EventTimeline.vue'
import AdminJsonDetails from '~/components/admin/JsonDetails.vue'
import { useAdminDetail } from '~/composables/useAdminDetail'
import { API } from '~/shared/api-paths'
import { formatKSh } from '~/utils/money'
import {
  ADMIN_LIST_PATHS,
  ADMIN_ROOT,
  adminBackPath,
  adminDetailLocation,
  adminDetailPath,
  formatAdminDate,
  formatAdminDateTime,
  humanizeKey,
  type AdminColumn,
  type AdminCrumb,
  type AdminDetailItem,
} from '~/shared/admin'

definePageMeta({ layout: false, middleware: 'proto-role' })

const route = useRoute()
const { getMediaUrl } = useApi()
const requestId = computed(() => String(route.params.id ?? ''))
const backTo = computed(() => adminBackPath(route.query, ADMIN_LIST_PATHS['quote-requests']))

const { data, loading, refreshing, error, notFound, forbidden, refresh, retry } = useAdminDetail<Record<string, any>>({
  path: () => API.admin.quoteRequest(requestId.value),
  watchKey: () => requestId.value,
})

const title = computed(() => String(data.value?.reference || `Quote request #${requestId.value}`))
useHead({ title: computed(() => `${title.value} · Quote requests · Admin desk`) })

const crumbs = computed<AdminCrumb[]>(() => [
  { label: 'Admin desk', to: ADMIN_ROOT },
  { label: 'Quote requests', to: backTo.value },
  { label: title.value },
])

const overviewItems = computed<AdminDetailItem[]>(() => {
  const qr = data.value ?? {}
  const snapshot = qr.request_snapshot && typeof qr.request_snapshot === 'object' ? qr.request_snapshot : {}
  const details = snapshot.request_details && typeof snapshot.request_details === 'object' ? snapshot.request_details : {}
  return [
    { label: 'Request reference', value: qr.reference, mono: true },
    { label: 'Status', badge: qr.status, badgeLabel: qr.status_label },
    { label: 'Buyer', value: qr.customer_name || '—' },
    { label: 'Buyer email', value: qr.customer_email },
    { label: 'Buyer phone', value: qr.customer_phone },
    { label: 'Created by account', value: qr.created_by_name || qr.created_by_email, href: qr.created_by_id ? adminDetailPath('users', qr.created_by_id) : null },
    { label: 'On behalf of', value: qr.on_behalf_of_name, href: qr.on_behalf_of_id ? adminDetailPath('users', qr.on_behalf_of_id) : null },
    { label: 'Assigned manager', value: qr.assigned_manager_name || '—', href: qr.assigned_manager_id ? adminDetailPath('users', qr.assigned_manager_id) : null },
    { label: 'Created by manager', value: qr.created_by_manager_id ? `User #${qr.created_by_manager_id}` : '', href: qr.created_by_manager_id ? adminDetailPath('users', qr.created_by_manager_id) : null },
    { label: 'Shop', value: qr.shop_name, href: qr.shop_id ? adminDetailPath('shops', qr.shop_id) : null },
    { label: 'Request date', value: formatAdminDateTime(qr.created_at) },
    { label: 'Last updated', value: formatAdminDateTime(qr.updated_at) },
    { label: 'Delivery preference', value: qr.delivery_preference || details.delivery_method || details.delivery_option || '' },
    { label: 'Delivery address', value: qr.delivery_address || details.delivery_address || details.address || '', wide: true },
    { label: 'Manager response state', value: qr.manager_response_state },
    { label: 'Expected manager response by', value: formatAdminDateTime(qr.expected_manager_response_by) },
    { label: 'Manager responded at', value: formatAdminDateTime(qr.manager_responded_at) },
    { label: 'Manager response note', value: qr.manager_response_note, wide: true },
    { label: 'Notes', value: qr.notes, wide: true },
  ]
})

const quoteColumns: AdminColumn<Record<string, any>>[] = [
  { key: 'reference', label: 'Quote', primary: true },
  { key: 'status', label: 'Status' },
  { key: 'shop_name', label: 'Shop', hideOnMobile: true },
  { key: 'total', label: 'Total', align: 'right', format: (row) => formatKSh(row.client_total ?? row.total) },
  { key: 'created_at', label: 'Created', format: (row) => formatAdminDate(row.created_at) },
]
const jobColumns: AdminColumn<Record<string, any>>[] = [
  { key: 'managed_reference', label: 'Job', primary: true },
  { key: 'title', label: 'Title', hideOnMobile: true },
  { key: 'status', label: 'Status' },
  { key: 'payment_status', label: 'Payment' },
  { key: 'created_at', label: 'Created', format: (row) => formatAdminDate(row.created_at) },
]

function quoteTo(row: Record<string, any>) { return adminDetailLocation('quotes', row.id, route.fullPath) }
function jobTo(row: Record<string, any>) { return adminDetailLocation('jobs', row.id, route.fullPath) }

const items = computed<Record<string, any>[]>(() => (Array.isArray(data.value?.items) ? data.value!.items : []))
const attachments = computed<Record<string, any>[]>(() => (Array.isArray(data.value?.attachments) ? data.value!.attachments : []))
const timeline = computed<Record<string, any>[]>(() => (Array.isArray(data.value?.timeline) ? data.value!.timeline : []))
</script>

<template>
  <AdminShell :crumbs="crumbs" :busy="loading || refreshing" @refresh="refresh">
    <div class="mb-4">
      <NuxtLink :to="backTo" class="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-2 hover:text-ink">
        <ArrowLeft class="h-3.5 w-3.5" aria-hidden="true" /> Back to quote requests
      </NuxtLink>
    </div>

    <AdminStateBlock v-if="loading" kind="loading" />
    <AdminStateBlock v-else-if="notFound" kind="not-found" title="Quote request not found" :message="`No quote request exists with ID ${requestId}.`">
      <template #action>
        <NuxtLink :to="backTo" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-4 text-[13px] font-semibold text-ink hover:bg-paper-2">Back to quote requests</NuxtLink>
      </template>
    </AdminStateBlock>
    <AdminStateBlock v-else-if="forbidden" kind="forbidden" :message="error" />
    <AdminStateBlock v-else-if="error" kind="error" :message="error" @retry="retry" />
    <template v-else-if="data">
      <AdminPageHeader eyebrow="Quote request details" :title="title" :description="data.customer_name ? `Requested by ${data.customer_name}` : 'Buyer quote request'">
        <template #actions>
          <AdminStatusBadge :status="data.status" :label="data.status_label" />
        </template>
      </AdminPageHeader>

      <div class="mt-5 space-y-4">
        <AdminSection title="Request overview" eyebrow="Overview">
          <AdminDetailList :items="overviewItems" />
        </AdminSection>

        <AdminSection title="Requested print products" eyebrow="Items" :description="`${items.length} ${items.length === 1 ? 'item' : 'items'} requested`">
          <div v-if="items.length" class="space-y-3">
            <article v-for="item in items" :key="item.id" class="rounded-xl border border-line bg-paper-2/25 p-4">
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div class="min-w-0">
                  <h3 class="text-sm font-bold text-ink">{{ item.title || item.product_name || 'Print item' }}</h3>
                  <p class="mt-0.5 font-mono text-[11px] text-ink-3">{{ humanizeKey(item.item_type) }} · Quantity {{ item.quantity }}</p>
                </div>
                <p v-if="item.line_total" class="font-mono text-sm font-semibold text-ink">{{ formatKSh(item.line_total) }}</p>
              </div>
              <dl class="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3">
                <div v-if="item.product_name"><dt class="font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-3">Product</dt><dd class="text-[12.5px] text-ink">{{ item.product_name }}</dd></div>
                <div v-if="item.paper_name"><dt class="font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-3">Paper</dt><dd class="text-[12.5px] text-ink">{{ item.paper_name }}</dd></div>
                <div v-if="item.sides"><dt class="font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-3">Sides</dt><dd class="text-[12.5px] text-ink">{{ humanizeKey(item.sides) }}</dd></div>
                <div v-if="item.color_mode"><dt class="font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-3">Colour</dt><dd class="text-[12.5px] text-ink">{{ item.color_mode === 'BW' ? 'Black & white' : humanizeKey(item.color_mode) }}</dd></div>
                <div v-if="item.chosen_width_mm || item.chosen_height_mm"><dt class="font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-3">Size</dt><dd class="text-[12.5px] text-ink">{{ item.chosen_width_mm }} × {{ item.chosen_height_mm }} mm</dd></div>
                <div v-if="item.unit_price"><dt class="font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-3">Unit price</dt><dd class="text-[12.5px] text-ink">{{ formatKSh(item.unit_price) }}</dd></div>
                <div v-if="item.spec_text" class="col-span-2 sm:col-span-3"><dt class="font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-3">Specifications</dt><dd class="whitespace-pre-wrap text-[12.5px] text-ink">{{ item.spec_text }}</dd></div>
                <div v-if="item.special_instructions" class="col-span-2 sm:col-span-3"><dt class="font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-3">Special instructions</dt><dd class="whitespace-pre-wrap text-[12.5px] text-ink">{{ item.special_instructions }}</dd></div>
              </dl>
              <AdminJsonDetails v-if="item.pricing_snapshot" :value="item.pricing_snapshot" summary="Pricing snapshot" class="mt-3" />
            </article>
          </div>
          <p v-else class="text-[13px] text-ink-2">No items are recorded for this request.</p>
        </AdminSection>

        <AdminSection title="Artwork and files" eyebrow="Attachments">
          <ul v-if="attachments.length" class="divide-y divide-line/70">
            <li v-for="file in attachments" :key="file.id" class="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
              <span class="inline-flex min-w-0 items-center gap-2 text-[13px] font-medium text-ink">
                <Paperclip class="h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden="true" />
                <span class="truncate">{{ file.name || 'Attachment' }}</span>
              </span>
              <div class="flex items-center gap-3">
                <span class="font-mono text-[10px] text-ink-3">{{ formatAdminDate(file.created_at) }}</span>
                <a
                  v-if="file.file_url"
                  :href="getMediaUrl(file.file_url) || file.file_url"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="text-xs font-semibold text-role-deep underline-offset-2 hover:underline"
                >
                  Open file
                </a>
              </div>
            </li>
          </ul>
          <p v-else class="text-[13px] text-ink-2">No artwork or attachments were uploaded with this request.</p>
          <div class="mt-3">
            <AdminJsonDetails :value="data.request_snapshot" summary="View request snapshot" />
          </div>
        </AdminSection>

        <AdminSection title="Related quotes" eyebrow="Quotes">
          <AdminTable v-if="data.quotes?.length" :columns="quoteColumns" :rows="data.quotes" :row-key="(row) => row.id" :row-to="quoteTo">
            <template #cell-reference="{ row }">{{ row.reference }}</template>
            <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" :label="row.status_label" /></template>
          </AdminTable>
          <p v-else class="text-[13px] text-ink-2">No quotes have been issued for this request yet.</p>
        </AdminSection>

        <AdminSection title="Linked managed jobs" eyebrow="Jobs">
          <AdminTable v-if="data.managed_jobs?.length" :columns="jobColumns" :rows="data.managed_jobs" :row-key="(row) => row.id" :row-to="jobTo">
            <template #cell-managed_reference="{ row }">{{ row.managed_reference }}</template>
            <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" :label="row.status_label" /></template>
            <template #cell-payment_status="{ row }"><AdminStatusBadge :status="row.payment_status" :label="row.payment_status_label" /></template>
          </AdminTable>
          <p v-else class="text-[13px] text-ink-2">No managed job has been created from this request.</p>
        </AdminSection>

        <AdminSection title="Request history" eyebrow="Timeline">
          <AdminEventTimeline :items="timeline" empty-text="No timeline events have been recorded for this request." />
        </AdminSection>
      </div>
    </template>
  </AdminShell>
</template>
