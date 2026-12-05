<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import UiButton from '~/components/UiButton.vue'
import JobRow from '~/components/job/JobRow.vue'
import { useClientJobsStore } from '~/stores/client-jobs'
import { useCalculatorStore } from '~/stores/calculator'
import { useShopStore } from '~/stores/shop'
import { formatKSh } from '~/utils/money'
import { buildJobView } from '~/shared/job-view'
import type { BuyerQuoteItem, ClientJobRecord } from '~/shared/types'

definePageMeta({ layout: 'buyer', middleware: 'proto-role' })
useHead({ title: 'Your orders' })

const FILTERS = ['All', 'Needs you', 'In progress', 'Quotes', 'Completed'] as const
type Filter = (typeof FILTERS)[number]

interface OrderRow {
  key: string
  href: string
  title: string
  code: string
  counterpart: string
  subState: string
  pillLabel: string
  dueLabel: string
  amount: string
  needsAction: boolean
  completed: boolean
  late: boolean
  group: 'needs' | 'progress' | 'quotes' | 'completed'
}

const clientJobs = useClientJobsStore()
const calculator = useCalculatorStore()
const shop = useShopStore()
// Only offer the "open a print shop" card after we know the account has none.
const shopsLoaded = ref(false)
const query = ref('')
const filter = ref<Filter>('All')
const quoteItems = ref<BuyerQuoteItem[]>([])
const quotesLoading = ref(false)

function readString(source: unknown, key: string): string {
  if (!source || typeof source !== 'object') return ''
  const value = (source as Record<string, unknown>)[key]
  return typeof value === 'string' ? value : ''
}

function humanize(value: string): string {
  const text = value.replace(/[_-]+/g, ' ').trim()
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : ''
}

function jobCounterpart(job: ClientJobRecord): string {
  const name = readString(job, 'manager_name') || readString(job, 'manager_display_name')
  return name ? `Manager ${name}` : 'Your print manager'
}

function jobDue(view: ReturnType<typeof buildJobView>): string {
  if (!view.dueAt) return 'Due date pending'
  const date = new Date(view.dueAt)
  return Number.isNaN(date.getTime())
    ? 'Due date pending'
    : `Due ${date.toLocaleDateString('en-KE', { day: 'numeric', month: 'short' })}`
}

function jobAmount(job: ClientJobRecord): string {
  const total = job.pricing?.client_total
  return total ? formatKSh(total) : '—'
}

function toJobRow(job: ClientJobRecord): OrderRow {
  const view = buildJobView({ job: job as unknown as Record<string, unknown>, viewer: 'buyer' })
  const completed = view.completed || view.delivered
  const needsAction = !completed && view.isActionNeeded
  return {
    key: `job-${job.id}`,
    href: `/app/buyer/orders/${job.id}`,
    title: view.title,
    code: view.code,
    counterpart: jobCounterpart(job),
    subState: view.statusLabel,
    pillLabel: view.statusLabel,
    dueLabel: jobDue(view),
    amount: jobAmount(job),
    needsAction,
    completed,
    late: view.late,
    group: completed ? 'completed' : needsAction ? 'needs' : 'progress',
  }
}

function toQuoteRow(item: BuyerQuoteItem): OrderRow | null {
  if (item.item_type !== 'quote_request') return null
  const request = item.quote_request
  const manager = request.assigned_manager?.display_name
  const response = request.latest_response
  const total = response?.total ?? null
  const code = request.code || request.request_reference
  const spec = request.spec_summary?.[0]
  return {
    key: `request-${request.id}`,
    href: `/app/buyer/orders/${request.id}?type=request`,
    title: spec ? `${spec.quantity.toLocaleString('en-KE')} ${spec.product_name || spec.title || 'print job'}` : 'Quote request',
    code,
    counterpart: manager ? `Manager ${manager}` : 'Your print manager',
    subState: request.status_label || humanize(request.status),
    pillLabel: request.status_label || humanize(request.status),
    dueLabel: response?.human_ready_text || `Updated ${new Date(request.updated_at).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' })}`,
    amount: total !== null && total !== undefined ? formatKSh(total) : '—',
    needsAction: false,
    completed: false,
    late: false,
    group: 'quotes',
  }
}

const allRows = computed<OrderRow[]>(() => {
  // Law 23/34: one job is one card. A quote request that already became a job
  // must not appear again as a second card on the buyer desk.
  const seen = new Set<string>()
  const jobRows = clientJobs.jobs.map(toJobRow).filter((row) => {
    const key = row.code || row.key
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  const jobCodes = new Set<string>()
  for (const job of clientJobs.jobs) {
    for (const value of [job.code, job.from_quote_ref, job.quote_reference, job.quote_request_reference]) {
      const code = String(value || '').trim().toLowerCase()
      if (code) jobCodes.add(code)
    }
  }
  const quoteRows = quoteItems.value
    .map(toQuoteRow)
    .filter((row): row is OrderRow => Boolean(row))
    .filter((row) => !jobCodes.has(row.code.trim().toLowerCase()))
  return [...jobRows, ...quoteRows]
})

const filtered = computed(() => {
  const needle = query.value.trim().toLowerCase()
  return allRows.value
    .filter(row => !needle || `${row.title} ${row.code} ${row.counterpart}`.toLowerCase().includes(needle))
    .filter((row) => {
      if (filter.value === 'All') return true
      if (filter.value === 'Needs you') return row.group === 'needs'
      if (filter.value === 'In progress') return row.group === 'progress'
      if (filter.value === 'Quotes') return row.group === 'quotes'
      return row.group === 'completed'
    })
})

const loading = computed(() => (clientJobs.loading && !clientJobs.jobs.length) || (quotesLoading.value && !quoteItems.value.length))

async function load() {
  quotesLoading.value = true
  await Promise.all([
    clientJobs.fetchJobs(),
    calculator.fetchBuyerQuotes()
      .then((items) => { quoteItems.value = Array.isArray(items) ? items : [] })
      .catch(() => { quoteItems.value = [] })
      .finally(() => { quotesLoading.value = false }),
  ])
}

onMounted(async () => {
  await Promise.allSettled([load(), shop.fetchShops()])
  shopsLoaded.value = true
})
</script>

<template>
  <div>
    <p class="eyebrow capitalize">Buyer desk</p>
    <div class="flex flex-wrap justify-between gap-3">
      <h1 class="text-3xl font-bold">Your orders</h1>
      <UiButton to="/app/buyer/new">New quote</UiButton>
    </div>
    <p class="mt-2 text-sm text-ink-2">Review your quotations and follow your orders in one place.</p>

    <div v-if="shopsLoaded && !shop.hasShop" class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand/30 bg-mint p-4">
      <div>
        <p class="font-bold">Run a print shop?</p>
        <p class="text-sm text-ink-2">Open your shop, set your prices in one screen, and get found by managers — about two minutes.</p>
      </div>
      <UiButton to="/app/printer/shop">Open my shop</UiButton>
    </div>

    <input v-model="query" class="mt-5 w-full text-sm" placeholder="Search by job code, title or manager" aria-label="Search orders">

    <div class="my-4 flex flex-wrap gap-2">
      <button v-for="option in FILTERS" :key="option" type="button" class="chip" :aria-pressed="filter === option" @click="filter = option">{{ option }}</button>
    </div>

    <p v-if="clientJobs.error" role="alert" class="mb-4 rounded-xl border border-red/30 bg-red-soft p-3 text-sm text-red">{{ clientJobs.error }}</p>

    <div v-if="loading" class="space-y-3">
      <div v-for="i in 3" :key="i" class="h-24 animate-pulse rounded-2xl border border-line bg-card" />
    </div>

    <div v-else class="space-y-3">
      <JobRow
        v-for="row in filtered"
        :key="row.key"
        :href="row.href"
        :title="row.title"
        :code="row.code"
        :counterpart="row.counterpart"
        :sub-state="row.subState"
        :pill-label="row.pillLabel"
        :due-label="row.dueLabel"
        :amount="row.amount"
        :needs-action="row.needsAction"
        :completed="row.completed"
        :late="row.late"
      />
      <p v-if="!filtered.length" class="rounded-2xl border border-line p-5">No jobs here yet.</p>
    </div>
  </div>
</template>
