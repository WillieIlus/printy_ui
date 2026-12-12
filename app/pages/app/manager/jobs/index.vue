<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Search } from 'lucide-vue-next'
import DesignChip from '~/components/design/Chip.vue'
import DesignEmptyNote from '~/components/design/EmptyNote.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import JobRow from '~/components/job/JobRow.vue'
import { useManagerStore } from '~/stores/manager'
import { formatKSh, formatKShTotal } from '~/utils/money'
import type { ManagerJobRow } from '~/shared/types'
import { jobDisplayTitle, orderBySection, type SpecSummaryLike } from '~/shared/job-progress'
import { jobStatusView } from '~/shared/job-status'
import { jobPayoutChip } from '~/shared/manager-quote'

definePageMeta({ layout: 'manager', middleware: 'proto-role' })
useHead({ title: 'Jobs' })

const FILTERS = ['All', 'New', 'Paid', 'In progress', 'Finished', 'Completed'] as const
type Filter = (typeof FILTERS)[number]

const manager = useManagerStore()
const query = ref('')
const filter = ref<Filter>('All')

type Group = 'new' | 'paid' | 'progress' | 'finished' | 'completed'

function statusOf(job: ManagerJobRow): string {
  return String(job.status || '').toLowerCase()
}

const SERVER_SECTION: Record<string, Group> = { new: 'new', paid: 'paid', in_progress: 'progress', finished: 'finished', completed: 'completed' }

/** Batch 3 item 4 (law 7.5): the server's section wins; status is only a fallback. */
function groupOf(job: ManagerJobRow): Group {
  const server = SERVER_SECTION[String(job.section || '')]
  if (server) return server
  if (job.muted) return 'completed'
  const status = statusOf(job)
  if (status === 'completed') return 'completed'
  if (status === 'delivered') return 'finished'
  if (!job.payment_confirmed) return 'new'
  if (!job.dispatched_at) return 'paid'
  return 'progress'
}

function late(job: ManagerJobRow): boolean {
  return Boolean(job.is_late || job.timing?.is_late)
}

function needsAction(job: ManagerJobRow): boolean {
  if (groupOf(job) === 'completed' || job.muted) return false
  if (typeof job.needs_attention === 'boolean') return job.needs_attention || Boolean(job.next_step?.is_mine)
  return Boolean(job.next_step?.is_mine)
}

function rowTitle(job: ManagerJobRow): string {
  const canonical = job.canonical as { spec_summary?: SpecSummaryLike } | null | undefined
  const snapshot = (job.request_snapshot ?? {}) as Record<string, unknown>
  const details = (snapshot.request_details ?? {}) as Record<string, unknown>
  const product = String(job.product_label || snapshot.product_label || details.product_label || details.product_type || '')
  const spec = canonical?.spec_summary
    ?? (product ? { product_name: product.replace(/[_-]+/g, ' ') } as SpecSummaryLike : null)
  return jobDisplayTitle(job.title, spec, 'Print job')
}

function pillFor(job: ManagerJobRow): { kind: 'ontrack' | 'amber' | 'red' | 'delivered' | 'gray' | 'role'; icon: 'gauge' | 'clock' | 'warn' | 'check' } {
  if (groupOf(job) === 'completed') return { kind: 'gray', icon: 'check' }
  if (late(job)) return { kind: 'red', icon: 'warn' }
  const payout = jobPayoutChip(job)
  if (payout) return payout
  if (needsAction(job)) return { kind: 'amber', icon: 'clock' }
  return { kind: 'role', icon: 'gauge' }
}

function pillLabel(job: ManagerJobRow): string {
  if (late(job) && groupOf(job) !== 'completed') {
    return `Running late · ${jobStatusView('manager', job).ownerLabel}`
  }
  return jobPayoutChip(job)?.label ?? jobStatusView('manager', job).ownerLabel
}

function dueLabel(job: ManagerJobRow): string {
  const due = job.timing?.due_date || job.requested_deadline
  if (!due) return 'Due date pending'
  const date = new Date(due)
  return Number.isNaN(date.getTime()) ? 'Due date pending' : `Due ${date.toLocaleDateString('en-KE', { day: 'numeric', month: 'short' })}`
}

function amount(job: ManagerJobRow): string {
  const total = Number(job.pricing?.client_total)
  const base = Number.isFinite(total) && total ? formatKShTotal(total) : '—'
  const production = Number(job.pricing?.production_cost)
  const fee = Number(job.pricing?.printy_fee ?? 0)
  if (Number.isFinite(total) && total && Number.isFinite(production) && production) {
    const earnings = total - production - (Number.isFinite(fee) ? fee : 0)
    return `${base} · You earn ${formatKSh(earnings)}`
  }
  return base
}

const searched = computed(() => {
  const needle = query.value.trim().toLowerCase()
  return orderBySection(manager.jobs).filter((job) => {
    if (!needle) return true
    return `${jobStatusView('manager', job).code} ${rowTitle(job)} ${job.client_name || ''}`.toLowerCase().includes(needle)
  })
})

const filtered = computed(() => searched.value.filter((job) => {
  if (filter.value === 'All') return true
  const group = groupOf(job)
  if (filter.value === 'New') return group === 'new'
  if (filter.value === 'Paid') return group === 'paid'
  if (filter.value === 'In progress') return group === 'progress'
  if (filter.value === 'Finished') return group === 'finished'
  return group === 'completed'
}))

const groups = [
  { name: 'New', key: 'new' },
  { name: 'Paid', key: 'paid' },
  { name: 'In progress', key: 'progress' },
  { name: 'Finished', key: 'finished' },
  { name: 'Completed and paid', key: 'completed' },
] as const

onMounted(() => { manager.fetchJobs() })
</script>

<template>
  <div>
    <DesignSectionLabel>Manager desk</DesignSectionLabel>
    <h1 class="mt-1 text-3xl font-bold tracking-tight md:text-4xl">Jobs</h1>

    <div class="mt-6 flex items-center gap-2 rounded-xl border border-line bg-card px-3 focus-within:border-role">
      <Search class="h-4 w-4 text-ink-3" aria-hidden="true" />
      <input v-model="query" placeholder="Search by code, client or product" aria-label="Search jobs" class="h-11 w-full bg-transparent text-sm outline-none placeholder:text-ink-3">
    </div>

    <div class="mt-4 flex gap-2 overflow-x-auto pb-1">
      <DesignChip v-for="option in FILTERS" :key="option" :selected="filter === option" @click="filter = option">{{ option }}</DesignChip>
    </div>

    <p v-if="manager.error" role="alert" class="mt-5 rounded-xl border border-red/30 bg-red-soft px-4 py-3 text-sm text-red">{{ manager.error }}</p>
    <div v-if="manager.loading && !manager.jobs.length" class="mt-6 flex flex-col gap-3">
      <div v-for="i in 3" :key="i" class="h-24 animate-pulse rounded-2xl border border-line bg-card" />
    </div>

    <div v-else class="mt-6 flex flex-col gap-8">
      <section v-for="group in groups" :key="group.key" :aria-label="group.name">
        <DesignSectionLabel>{{ group.name }} · {{ filtered.filter(job => groupOf(job) === group.key).length }}</DesignSectionLabel>
        <div class="mt-3 flex flex-col gap-3">
          <JobRow
            v-for="job in filtered.filter(item => groupOf(item) === group.key)"
            :key="job.id"
            :href="`/app/manager/jobs/${job.id}`"
            :title="rowTitle(job)"
            :code="jobStatusView('manager', job).code"
            :counterpart="`Client ${job.client_name || '—'}${job.is_test_job ? ' · Test' : ''}${job.assigned_shop_name ? ` · ${job.assigned_shop_name}` : ''}`"
            :sub-state="jobStatusView('manager', job).label"
            :pill-kind="pillFor(job).kind"
            :pill-icon="pillFor(job).icon"
            :pill-label="pillLabel(job)"
            :due-label="dueLabel(job)"
            :amount="amount(job)"
            :needs-action="needsAction(job)"
            :completed="groupOf(job) === 'completed' || Boolean(job.muted)"
            :late="late(job)"
          />
          <DesignEmptyNote v-if="!filtered.some(item => groupOf(item) === group.key)">No jobs here.</DesignEmptyNote>
        </div>
      </section>
    </div>
  </div>
</template>
