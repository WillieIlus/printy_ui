<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import UiButton from '~/components/UiButton.vue'
import { jobDisplayTitle, orderBySection } from '~/shared/job-progress'
import ReorderButton from '~/components/job/ReorderButton.vue'
import JobRow from '~/components/job/JobRow.vue'
import { useClientJobsStore } from '~/stores/client-jobs'
import { useCalculatorStore } from '~/stores/calculator'
import { useLiveDeskStore } from '~/stores/live-desk'
import { useShopStore } from '~/stores/shop'
import { useApi } from '~/composables/useApi'
import { API } from '~/shared/api-paths'
import { formatKShTotal } from '~/utils/money'
import { quoteManagerLabel } from '~/shared/quote-flow'
import { jobStatusView } from '~/shared/job-status'
import type { AttentionProjection, BuyerQuoteItem, ClientJobRecord, JobTicketProjection, NextStep } from '~/shared/types'

definePageMeta({ layout: 'buyer', middleware: 'proto-role' })
useHead({ title: 'Your orders' })

const FILTERS = ['All', 'Needs you', 'In progress', 'Quotes', 'Completed'] as const
type Filter = (typeof FILTERS)[number]

interface OrderRow {
  key: string
  jobId?: number
  quoteId?: number
  reorderId?: number
  href: string
  title: string
  code: string
  counterpart: string
  subState: string
  pillLabel: string
  dueLabel: string
  amount: string
  status: string
  attention: AttentionProjection | null
  completed: boolean
  late: boolean
  group: 'needs' | 'progress' | 'quotes' | 'completed'
  /** Law 7.5 section from the server (quotes count as "new"). */
  section: string
  muted: boolean
  unread: boolean
  nextStep?: NextStep | null
  ticket?: JobTicketProjection | null
}

const clientJobs = useClientJobsStore()
const calculator = useCalculatorStore()
const liveDesk = useLiveDeskStore()
const shop = useShopStore()
const { api } = useApi()
/* Hidden until buyer-to-printer switching is approved. Keep the implementation
 * here so the card can be restored by flipping this flag. */
const SHOW_BUYER_SHOP_CTA = false
const shopsLoaded = ref(false)
const query = ref('')
const filter = ref<Filter>('All')
const quoteItems = computed(() => calculator.buyerQuotes)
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

function jobCompleted(job: ClientJobRecord): boolean {
  if (job.muted || job.section === 'completed') return true
  if (job.next_step?.completed) return true
  const status = String(job.status || '').toLowerCase()
  return status === 'completed' || status === 'delivered'
}

function jobLate(job: ClientJobRecord): boolean {
  return job.next_step?.overdue_level === 'late' || Boolean(job.timing?.is_late)
}

function jobCounterpart(job: ClientJobRecord): string {
  const name = readString(job, 'manager_name') || readString(job, 'manager_display_name')
  return name ? `Manager ${name}` : 'Your print manager'
}

function jobDue(job: ClientJobRecord): string {
  const due = job.timing?.due_date
  if (!due) return 'Due date pending'
  const date = new Date(due)
  return Number.isNaN(date.getTime())
    ? 'Due date pending'
    : `Due ${date.toLocaleDateString('en-KE', { day: 'numeric', month: 'short' })}`
}

function jobAmount(job: ClientJobRecord): string {
  const total = job.pricing?.client_total
  return total ? formatKShTotal(total) : '—'
}

type RequestSpec = { quantity: number, product_name?: string | null, title?: string | null }

function specLabel(spec: RequestSpec | null | undefined): string {
  return spec ? `${spec.quantity.toLocaleString('en-KE')} ${spec.product_name || spec.title || 'print job'}` : ''
}

/* QA BUG-027: job rows carry the quote boilerplate as their title; name the job
 * from the spec of the request it came from instead. */
const requestTitles = computed(() => {
  const titles = new Map<number, string>()
  for (const item of quoteItems.value) {
    if (item.item_type !== 'quote_request') continue
    const label = specLabel(item.quote_request.spec_summary?.[0])
    if (label) titles.set(item.quote_request.id, label)
  }
  return titles
})

function toJobRow(job: ClientJobRecord): OrderRow {
  // Status/code formatting stays local; owner, next action and overdue come
  // from the server's next_step projection.
  const view = jobStatusView('buyer', job)
  const completed = jobCompleted(job)
  const late = jobLate(job)
  const attention = job.attention ?? null
  return {
    key: `job-${job.id}`,
    jobId: job.id,
    reorderId: job.status === 'completed' ? job.id : undefined,
    href: `/app/buyer/orders/${job.id}`,
    title: jobDisplayTitle(job.title, null, (job.quote_request_id && requestTitles.value.get(job.quote_request_id)) || 'Print job'),
    code: view.code,
    counterpart: jobCounterpart(job),
    subState: view.label,
    pillLabel: job.next_step?.next_action?.label || view.label,
    dueLabel: jobDue(job),
    amount: jobAmount(job),
    status: String(job.status || ''),
    attention,
    completed,
    late,
    group: completed ? 'completed' : attention?.needs_you ? 'needs' : 'progress',
    section: String(job.section || (completed ? 'completed' : 'in_progress')),
    muted: completed,
    unread: Boolean(job.unread),
    nextStep: job.next_step ?? null,
    ticket: job.ticket ?? null,
  }
}

function toQuoteRow(item: BuyerQuoteItem): OrderRow | null {
  if (item.item_type !== 'quote_request') return null
  const request = item.quote_request
  const response = request.latest_response
  const total = response?.total ?? null
  const code = request.code || request.request_reference
  const spec = request.spec_summary?.[0]
  const step = item.next_step ?? null
  const attention = item.attention ?? request.attention ?? null
  const completed = Boolean(item.muted) || step?.owner_role === 'none'
  return {
    key: `request-${request.id}`,
    quoteId: request.id,
    href: `/app/buyer/orders/${request.id}?type=request`,
    title: specLabel(spec) || 'Quote request',
    code,
    counterpart: quoteManagerLabel(request, true),
    subState: request.status_label || humanize(request.status),
    pillLabel: step?.next_action?.label || item.section_label || request.status_label || humanize(request.status),
    dueLabel: response?.human_ready_text || `Updated ${new Date(request.updated_at).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' })}`,
    amount: total !== null && total !== undefined ? formatKShTotal(total) : '—',
    status: String(request.status || ''),
    attention,
    completed,
    late: step?.overdue_level === 'late',
    group: completed ? 'completed' : attention?.needs_you ? 'needs' : step?.owner_role === 'manager' ? 'quotes' : 'progress',
    section: String(item.section || 'new'),
    muted: completed,
    unread: Boolean(item.unread),
    nextStep: step,
    ticket: request.ticket ?? null,
  }
}

// Completed groups also contain quotes and delivered jobs. Only the server's
// completed status qualifies; later edits do not change the completion date.
const latestCompleted = computed(() => {
  const completed = clientJobs.jobs.filter(item => item.status === 'completed')
  if (completed.length === 1) return toJobRow(completed[0]!)
  const job = completed
    .filter(item => item.completed_at && Number.isFinite(Date.parse(item.completed_at)))
    .sort((a, b) => Date.parse(b.completed_at!) - Date.parse(a.completed_at!))[0]
  return job ? toJobRow(job) : null
})

// Once a request is paid its job row represents it; do not list it twice.
const requestsWithJobs = computed(() => new Set(clientJobs.jobs.map(job => job.quote_request_id).filter(Boolean)))
const allRows = computed<OrderRow[]>(() => [
  ...clientJobs.jobs.map(toJobRow),
  ...quoteItems.value
    .filter(item => item.item_type !== 'quote_request' || !requestsWithJobs.value.has(item.quote_request.id))
    .map(toQuoteRow)
    .filter((row): row is OrderRow => Boolean(row)),
])

// Batch 3 item 4: law 7.5 section order; completed (muted) rows always last.
const filtered = computed(() => {
  const needle = query.value.trim().toLowerCase()
  return orderBySection(allRows.value)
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
      .catch(() => {})
      .finally(() => { quotesLoading.value = false }),
  ])
}

/** Touch a job or quote card: clear its New badge now and persist via the detail endpoint. */
function markRowRead(row: OrderRow) {
  if (row.key.startsWith('job-')) {
    const id = Number(row.key.slice('job-'.length))
    const job = clientJobs.jobs.find(item => item.id === id)
    if (!job) return
    job.unread = false
    void api(API.client.job(id)).catch(() => {})
    return
  }
  if (row.key.startsWith('request-')) {
    const id = Number(row.key.slice('request-'.length))
    const item = quoteItems.value.find(entry => entry.item_type === 'quote_request' && entry.quote_request.id === id)
    if (!item) return
    item.unread = false
    void api(API.client.quote(id)).catch(() => {})
  }
}

onMounted(async () => {
  await load()
  if (SHOW_BUYER_SHOP_CTA) {
    await shop.fetchShops()
  }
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

    <section v-if="latestCompleted?.reorderId" class="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card p-4">
      <NuxtLink :to="latestCompleted.href" class="group min-w-0 flex-1" :aria-label="`Open last completed job ${latestCompleted.code}`">
        <p class="text-sm text-ink-2">Last completed job · {{ latestCompleted.code }}</p>
        <p class="font-semibold group-hover:underline">{{ latestCompleted.title }}</p>
      </NuxtLink>
      <ReorderButton list :job-id="latestCompleted.reorderId" />
    </section>

    <div v-if="SHOW_BUYER_SHOP_CTA && shopsLoaded && !shop.hasShop" class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand/30 bg-mint p-4">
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
      <div v-for="row in filtered" :key="row.key">
        <JobRow
          :href="row.href"
          :title="row.title"
          :code="row.code"
          :counterpart="row.counterpart"
          :sub-state="row.subState"
          :pill-label="row.pillLabel"
          :due-label="row.dueLabel"
          :amount="row.amount"
          :attention="row.attention"
          :status="row.status"
          :completed="row.completed"
          :late="row.late"
          :next-step="row.nextStep"
          :ticket="row.ticket"
          :highlight="liveDesk.isJobHighlighted(row.jobId) || liveDesk.isQuoteHighlighted(row.quoteId)"
          :unread="row.unread"
          role="buyer"
          @read="markRowRead(row)"
        />
        <ReorderButton v-if="row.reorderId" list class="mt-2 text-right" :job-id="row.reorderId" />
      </div>
      <p v-if="!filtered.length" class="rounded-2xl border border-line p-5">No jobs here yet.</p>
    </div>
  </div>
</template>
