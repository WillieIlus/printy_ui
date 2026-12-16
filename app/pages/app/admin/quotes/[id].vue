<script setup lang="ts">
import { computed } from 'vue'
import { ArrowLeft } from 'lucide-vue-next'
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
const quoteId = computed(() => String(route.params.id ?? ''))
const backTo = computed(() => adminBackPath(route.query, ADMIN_LIST_PATHS.quotes))

const { data, loading, refreshing, error, notFound, forbidden, refresh, retry } = useAdminDetail<Record<string, any>>({
  path: () => API.admin.quote(quoteId.value),
  watchKey: () => quoteId.value,
})

const title = computed(() => String(data.value?.reference || `Quote #${quoteId.value}`))
useHead({ title: computed(() => `${title.value} · Quotes · Admin desk`) })

const crumbs = computed<AdminCrumb[]>(() => [
  { label: 'Admin desk', to: ADMIN_ROOT },
  { label: 'Quotes', to: backTo.value },
  { label: title.value },
])

const overviewItems = computed<AdminDetailItem[]>(() => {
  const quote = data.value ?? {}
  return [
    { label: 'Quote reference', value: quote.reference, mono: true },
    { label: 'Status', badge: quote.status, badgeLabel: quote.status_label },
    { label: 'Revision', value: quote.revision_number },
    { label: 'Quote request', value: quote.quote_request_reference || `Request #${quote.quote_request_id}`, href: adminDetailPath('quote-requests', quote.quote_request_id) },
    { label: 'Buyer', value: quote.customer_name || '—' },
    { label: 'Buyer email', value: quote.customer_email },
    { label: 'Shop', value: quote.shop_name, href: quote.shop_id ? adminDetailPath('shops', quote.shop_id) : null },
    { label: 'Created by', value: quote.created_by_name, href: quote.created_by_id ? adminDetailPath('users', quote.created_by_id) : null },
    { label: 'Quote total', value: formatKSh(quote.total), mono: true },
    { label: 'Client total', value: formatKSh(quote.client_total), mono: true },
    { label: 'Currency', value: quote.currency },
    { label: 'Turnaround', value: [quote.turnaround_days ? `${quote.turnaround_days} days` : '', quote.turnaround_hours ? `${quote.turnaround_hours} hours` : '', quote.turnaround_label].filter(Boolean).join(' · ') },
    { label: 'Human ready text', value: quote.human_ready_text },
    { label: 'Created', value: formatAdminDateTime(quote.created_at) },
    { label: 'Sent', value: formatAdminDateTime(quote.sent_at) },
    { label: 'Pricing locked at', value: formatAdminDateTime(quote.pricing_locked_at) },
    { label: 'Accepted', value: formatAdminDateTime(quote.accepted_at) },
    { label: 'Rejected', value: formatAdminDateTime(quote.rejected_at) },
    { label: 'Expires', value: formatAdminDateTime(quote.expires_at) },
    { label: 'Estimated ready', value: formatAdminDateTime(quote.estimated_ready_at) },
    { label: 'Expired', badge: quote.is_expired ? 'expired' : 'active', badgeLabel: quote.is_expired ? 'Expired' : 'Not expired' },
    { label: 'Client quote status', value: quote.client_quote_status },
    { label: 'Rejection reason', value: quote.rejection_reason, wide: true },
    { label: 'Rejection message', value: quote.rejection_message, wide: true },
    { label: 'Note', value: quote.note, wide: true },
  ]
})

const splitItems = computed<AdminDetailItem[]>(() => {
  const split = data.value?.financial_split
  if (!split) return []
  const money = (key: string) => (split[key] !== null && split[key] !== undefined ? formatKSh(split[key]) : '—')
  return [
    { label: 'Production cost', value: money('production_cost'), mono: true },
    { label: 'Manager markup', value: money('manager_markup'), mono: true },
    { label: 'Broker client price', value: money('broker_client_price'), mono: true },
    { label: 'Gross margin', value: money('gross_margin'), mono: true },
    { label: 'Production fee component', value: money('production_fee_component'), mono: true },
    { label: 'Markup fee component', value: money('markup_fee_component'), mono: true },
    { label: 'Printer side fee', value: money('printer_side_fee'), mono: true },
    { label: 'Broker margin fee', value: money('broker_margin_fee'), mono: true },
    { label: 'Printy fee', value: money('printy_fee'), mono: true },
    { label: 'Fee waived', value: Boolean(split.fee_waived) },
    { label: 'Shop payout', value: money('shop_payout'), mono: true },
    { label: 'Manager payout', value: money('manager_payout'), mono: true },
    { label: 'Broker payout', value: money('broker_payout'), mono: true },
    { label: 'Client total', value: money('client_total'), mono: true },
    { label: 'Currency', value: split.currency },
    { label: 'Pricing tier', value: split.pricing_tier },
    { label: 'Policy version', value: split.applied_policy_version },
    { label: 'Markup multiple', value: split.applied_markup_multiple, mono: true },
    { label: 'Locked', value: Boolean(split.locked) },
    { label: 'Calculated at', value: formatAdminDateTime(split.calculated_at) },
  ]
})

const paymentColumns: AdminColumn<Record<string, any>>[] = [
  { key: 'reference', label: 'Payment', primary: true },
  { key: 'status', label: 'Status' },
  { key: 'amount', label: 'Amount', align: 'right', format: (row) => formatKSh(row.amount) },
  { key: 'managed_job_reference', label: 'Job', hideOnMobile: true },
  { key: 'created_at', label: 'Date', format: (row) => formatAdminDate(row.created_at) },
]
const jobColumns: AdminColumn<Record<string, any>>[] = [
  { key: 'managed_reference', label: 'Job', primary: true },
  { key: 'title', label: 'Title', hideOnMobile: true },
  { key: 'status', label: 'Status' },
  { key: 'payment_status', label: 'Payment' },
  { key: 'created_at', label: 'Created', format: (row) => formatAdminDate(row.created_at) },
]

function paymentTo(row: Record<string, any>) { return adminDetailLocation('payments', row.id, route.fullPath) }
function jobTo(row: Record<string, any>) { return adminDetailLocation('jobs', row.id, route.fullPath) }

const items = computed<Record<string, any>[]>(() => (Array.isArray(data.value?.items) ? data.value!.items : []))
const timeline = computed<Record<string, any>[]>(() => (Array.isArray(data.value?.timeline) ? data.value!.timeline : []))
</script>

<template>
  <AdminShell :crumbs="crumbs" :busy="loading || refreshing" @refresh="refresh">
    <div class="mb-4">
      <NuxtLink :to="backTo" class="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-2 hover:text-ink">
        <ArrowLeft class="h-3.5 w-3.5" aria-hidden="true" /> Back to quotes
      </NuxtLink>
    </div>

    <AdminStateBlock v-if="loading" kind="loading" />
    <AdminStateBlock v-else-if="notFound" kind="not-found" title="Quote not found" :message="`No quote exists with ID ${quoteId}.`">
      <template #action>
        <NuxtLink :to="backTo" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-4 text-[13px] font-semibold text-ink hover:bg-paper-2">Back to quotes</NuxtLink>
      </template>
    </AdminStateBlock>
    <AdminStateBlock v-else-if="forbidden" kind="forbidden" :message="error" />
    <AdminStateBlock v-else-if="error" kind="error" :message="error" @retry="retry" />
    <template v-else-if="data">
      <AdminPageHeader eyebrow="Quote details" :title="title" :description="data.customer_name ? `Quote for ${data.customer_name}` : 'Shop quote'">
        <template #actions>
          <AdminStatusBadge :status="data.status" :label="data.status_label" />
        </template>
      </AdminPageHeader>

      <div class="mt-5 space-y-4">
        <AdminSection title="Quote overview" eyebrow="Overview">
          <AdminDetailList :items="overviewItems" />
        </AdminSection>

        <AdminSection title="Pricing breakdown" eyebrow="Financials" description="Internal pricing and split data is visible to platform administrators only.">
          <AdminDetailList v-if="splitItems.length" :items="splitItems" :columns="3" />
          <p v-else class="text-[13px] text-ink-2">No financial split has been recorded for this quote.</p>
        </AdminSection>

        <AdminSection title="Items and quantities" eyebrow="Items">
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
                <div v-if="item.machine_name"><dt class="font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-3">Machine</dt><dd class="text-[12.5px] text-ink">{{ item.machine_name }}</dd></div>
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
          <p v-else class="text-[13px] text-ink-2">No quote items are recorded. The request items may not have been attached to this quote revision.</p>
        </AdminSection>

        <AdminSection title="Related quote request" eyebrow="Request">
          <AdminDetailList
            v-if="data.quote_request"
            :items="[
              { label: 'Request reference', value: data.quote_request.reference, href: adminDetailPath('quote-requests', data.quote_request.id) },
              { label: 'Status', badge: data.quote_request.status, badgeLabel: data.quote_request.status_label },
              { label: 'Buyer', value: data.quote_request.customer_name },
              { label: 'Buyer email', value: data.quote_request.customer_email },
              { label: 'Buyer phone', value: data.quote_request_detail?.customer_phone },
              { label: 'Delivery address', value: data.quote_request_detail?.delivery_address, wide: true },
              { label: 'Request notes', value: data.quote_request_detail?.notes, wide: true },
            ]"
          />
          <div class="mt-3">
            <AdminJsonDetails :value="data.quote_request_detail?.request_snapshot" summary="View request snapshot" />
          </div>
        </AdminSection>

        <AdminSection title="Payments" eyebrow="Money">
          <AdminTable v-if="data.payments?.length" :columns="paymentColumns" :rows="data.payments" :row-key="(row) => row.id" :row-to="paymentTo">
            <template #cell-reference="{ row }">{{ row.reference }}</template>
            <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" :label="row.status_label" /></template>
          </AdminTable>
          <p v-else class="text-[13px] text-ink-2">No payments are recorded against this quote.</p>
        </AdminSection>

        <AdminSection title="Managed jobs" eyebrow="Jobs">
          <AdminTable v-if="data.managed_jobs?.length" :columns="jobColumns" :rows="data.managed_jobs" :row-key="(row) => row.id" :row-to="jobTo">
            <template #cell-managed_reference="{ row }">{{ row.managed_reference }}</template>
            <template #cell-status="{ row }"><AdminStatusBadge :status="row.status" :label="row.status_label" /></template>
            <template #cell-payment_status="{ row }"><AdminStatusBadge :status="row.payment_status" :label="row.payment_status_label" /></template>
          </AdminTable>
          <p v-else class="text-[13px] text-ink-2">No managed job has been created from this quote.</p>
        </AdminSection>

        <AdminSection title="History" eyebrow="Timeline">
          <AdminEventTimeline :items="timeline" empty-text="No timeline events have been recorded for this quote." />
        </AdminSection>

        <AdminSection title="Snapshots and message" eyebrow="Raw data">
          <div class="space-y-3">
            <AdminJsonDetails :value="data.response_snapshot" summary="Response snapshot" />
            <AdminJsonDetails :value="data.revised_pricing_snapshot" summary="Revised pricing snapshot" />
            <div v-if="data.whatsapp_message" class="rounded-xl border border-line bg-paper-2/35 px-3.5 py-2.5">
              <p class="font-mono text-[9.5px] uppercase tracking-[0.12em] text-ink-3">Quote message</p>
              <p class="mt-1.5 whitespace-pre-wrap text-[12.5px] text-ink-2">{{ data.whatsapp_message }}</p>
            </div>
          </div>
        </AdminSection>
      </div>
    </template>
  </AdminShell>
</template>
