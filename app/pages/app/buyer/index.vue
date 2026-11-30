<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Search } from 'lucide-vue-next'
import DesignButton from '~/components/design/Button.vue'
import DesignChip from '~/components/design/Chip.vue'
import DesignEmptyNote from '~/components/design/EmptyNote.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import JobRow from '~/components/job/JobRow.vue'
import { useClientJobsStore } from '~/stores/client-jobs'
import { useCalculatorStore } from '~/stores/calculator'
import { formatKSh } from '~/utils/money'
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
  pillKind: 'ontrack' | 'amber' | 'red' | 'delivered' | 'gray' | 'role'
  pillIcon: 'gauge' | 'clock' | 'warn' | 'check'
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

function jobCode(job: ClientJobRecord): string {
  return job.code || job.job_reference || job.reference || ''
}

function jobCompleted(job: ClientJobRecord): boolean {
  const status = String(job.status || '').toLowerCase()
  return status === 'completed' || status === 'delivered' || Boolean(job.next_step?.completed)
}

function jobLate(job: ClientJobRecord): boolean {
  return Boolean(job.timing?.is_late || job.next_step?.overdue_level === 'late')
}

function jobNeedsAction(job: ClientJobRecord): boolean {
  if (jobCompleted(job)) return false
  if (job.next_step) return Boolean(job.next_step.is_mine || job.next_step.owner_role === 'buyer')
  return false
}

function jobSubState(job: ClientJobRecord): string {
  return job.timing?.stage_label || job.next_step?.stage_label || humanize(String(job.status || ''))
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
  return total ? formatKSh(total) : '—'
}

function toJobRow(job: ClientJobRecord): OrderRow {
  const completed = jobCompleted(job)
  const late = jobLate(job)
  const needsAction = jobNeedsAction(job)
  const pill = completed
    ? { kind: 'gray' as const, icon: 'check' as const, label: 'Completed' }
    : late
      ? { kind: 'red' as const, icon: 'warn' as const, label: 'Running late' }
      : needsAction
        ? { kind: 'amber' as const, icon: 'clock' as const, label: jobSubState(job) }
        : { kind: 'role' as const, icon: 'gauge' as const, label: jobSubState(job) }
  return {
    key: `job-${job.id}`,
    href: `/app/buyer/orders/${job.id}`,
    title: job.title || 'Print job',
    code: jobCode(job),
    counterpart: jobCounterpart(job),
    subState: jobSubState(job),
    pillKind: pill.kind,
    pillIcon: pill.icon,
    pillLabel: pill.label,
    dueLabel: jobDue(job),
    amount: jobAmount(job),
    needsAction,
    completed,
    late,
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
  return {
    key: `request-${request.id}`,
    href: `/app/buyer/orders/${request.id}?type=request`,
    title: request.spec_summary?.[0]?.product_name || request.spec_summary?.[0]?.title || 'Quote request',
    code,
    counterpart: manager ? `Manager ${manager}` : 'Your print manager',
    subState: request.status_label || humanize(request.status),
    pillKind: 'role',
    pillIcon: 'gauge',
    pillLabel: request.status_label || humanize(request.status),
    dueLabel: response?.human_ready_text || `Updated ${new Date(request.updated_at).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' })}`,
    amount: total !== null && total !== undefined ? formatKSh(total) : '—',
    needsAction: false,
    completed: false,
    late: false,
    group: 'quotes',
  }
}

const allRows = computed<OrderRow[]>(() => [
  ...clientJobs.jobs.map(toJobRow),
  ...quoteItems.value.map(toQuoteRow).filter((row): row is OrderRow => Boolean(row)),
])

const searched = computed(() => {
  const needle = query.value.trim().toLowerCase()
  if (!needle) return allRows.value
  return allRows.value.filter(row =>
    `${row.title} ${row.code} ${row.counterpart}`.toLowerCase().includes(needle),
  )
})

const filtered = computed(() => searched.value.filter((row) => {
  if (filter.value === 'All') return true
  if (filter.value === 'Needs you') return row.group === 'needs'
  if (filter.value === 'In progress') return row.group === 'progress'
  if (filter.value === 'Quotes') return row.group === 'quotes'
  return row.group === 'completed'
}))

const groups = computed(() => [
  { name: 'Needs you', items: filtered.value.filter(row => row.group === 'needs'), accent: true },
  { name: 'In progress', items: filtered.value.filter(row => row.group === 'progress'), accent: false },
  { name: 'Quotes awaiting a reply', items: filtered.value.filter(row => row.group === 'quotes'), accent: false },
  { name: 'Completed', items: filtered.value.filter(row => row.group === 'completed'), accent: false },
])

const loading = computed(() => (clientJobs.loading && !clientJobs.jobs.length) || (quotesLoading.value && !quoteItems.value.length))
const error = computed(() => clientJobs.error)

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

onMounted(load)

function emptyNote(name: string): string {
  if (name === 'Needs you') return 'Nothing needs you right now.'
  if (name === 'Completed') return 'No completed orders yet.'
  if (name === 'Quotes awaiting a reply') return 'No quotes waiting for a reply.'
  return 'No orders here.'
}
</script>

<template>
  <div>
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <DesignSectionLabel>Buyer desk</DesignSectionLabel>
        <h1 class="mt-1 text-3xl font-bold tracking-tight md:text-4xl">Your orders</h1>
        <p class="mt-1 text-sm text-ink-2">Every price is locked after you accept. Every date change needs your OK.</p>
      </div>
      <DesignButton href="/app/buyer/new" tone="primary">New quote</DesignButton>
    </div>

    <div class="mt-6 flex items-center gap-2 rounded-xl border border-line bg-card px-3 focus-within:border-role">
      <Search class="h-4 w-4 text-ink-3" aria-hidden="true" />
      <input
        v-model="query"
        placeholder="Search by job code, title or manager"
        aria-label="Search orders"
        class="h-11 w-full bg-transparent text-sm outline-none placeholder:text-ink-3"
      >
    </div>

    <div class="mt-4 flex gap-2 overflow-x-auto pb-1">
      <DesignChip v-for="option in FILTERS" :key="option" :selected="filter === option" @click="filter = option">{{ option }}</DesignChip>
    </div>

    <p v-if="error" role="alert" class="mt-5 rounded-xl border border-red/30 bg-red-soft px-4 py-3 text-sm text-red">{{ error }}</p>
    <div v-if="loading" class="mt-6 flex flex-col gap-3">
      <div v-for="i in 3" :key="i" class="h-24 animate-pulse rounded-2xl border border-line bg-card" />
    </div>

    <div v-else class="mt-6 flex flex-col gap-8">
      <section v-for="group in groups" :key="group.name" :aria-label="group.name">
        <DesignSectionLabel :class="group.accent && 'text-amber'">{{ group.name }} · {{ group.items.length }}</DesignSectionLabel>
        <div class="mt-3 flex flex-col gap-3">
          <JobRow
            v-for="row in group.items"
            :key="row.key"
            :href="row.href"
            :title="row.title"
            :code="row.code"
            :counterpart="row.counterpart"
            :sub-state="row.subState"
            :pill-kind="row.pillKind"
            :pill-icon="row.pillIcon"
            :pill-label="row.pillLabel"
            :due-label="row.dueLabel"
            :amount="row.amount"
            :needs-action="row.needsAction"
            :completed="row.completed"
            :late="row.late"
          />
          <DesignEmptyNote v-if="group.items.length === 0">
            {{ emptyNote(group.name) }}
            <template v-if="group.name === 'Needs you'" #action>
              <DesignButton href="/app/buyer/new" tone="primary" size="sm">New quote</DesignButton>
            </template>
          </DesignEmptyNote>
        </div>
      </section>
    </div>
  </div>
</template>
