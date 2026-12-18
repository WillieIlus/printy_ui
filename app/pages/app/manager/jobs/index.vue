<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { Search } from 'lucide-vue-next'
import DesignChip from '~/components/design/Chip.vue'
import DesignEmptyNote from '~/components/design/EmptyNote.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import JobRow from '~/components/job/JobRow.vue'
import { useLiveDeskStore } from '~/stores/live-desk'
import { useManagerStore } from '~/stores/manager'
import { formatKSh, formatKShTotal } from '~/utils/money'
import type { ManagerJobRow } from '~/shared/types'
import { jobDisplayTitle, orderBySection, type SpecSummaryLike } from '~/shared/job-progress'

definePageMeta({ layout: 'manager', middleware: 'proto-role' })
useHead({ title: 'Jobs' })

const FILTERS = ['All', 'New', 'Paid', 'In progress', 'Finished', 'Completed'] as const
type Filter = (typeof FILTERS)[number]

const manager = useManagerStore()
const liveDesk = useLiveDeskStore()
const route = useRoute()
const query = ref('')
function normalizeFilter(value: unknown): Filter {
  return FILTERS.includes(value as Filter) ? value as Filter : 'All'
}
const filter = ref<Filter>(normalizeFilter(route.query.filter))
watch(() => route.query.filter, value => { filter.value = normalizeFilter(value) })

type Group = 'new' | 'paid' | 'progress' | 'finished' | 'completed'

const SERVER_SECTION: Record<string, Group> = { new: 'new', paid: 'paid', in_progress: 'progress', finished: 'finished', completed: 'completed' }

/** The server's section is the only grouping decision. */
function groupOf(job: ManagerJobRow): Group {
  return SERVER_SECTION[String(job.section || '')] ?? 'new'
}

function late(job: ManagerJobRow): boolean {
  return job.next_step?.overdue_level === 'late' || Boolean(job.is_late)
}

function nextStepLabel(job: ManagerJobRow): string {
  return job.next_step?.waiting_label || job.next_step?.headline || job.section_label || job.status || 'Status pending'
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
  if (job.attention?.needs_you) return { kind: 'amber', icon: 'clock' }
  return { kind: 'role', icon: 'gauge' }
}

function pillLabel(job: ManagerJobRow): string {
  if (groupOf(job) === 'completed') return 'Completed and paid'
  if (late(job)) return `Running late · ${nextStepLabel(job)}`
  return nextStepLabel(job)
}

function codeOf(job: ManagerJobRow): string {
  return job.code || job.from_quote_ref || job.reference
}

function subState(job: ManagerJobRow): string {
  return job.next_step?.stage_label || job.section_label || job.status || 'Status pending'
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
  const earnings = job.pricing?.manager_payout ?? job.pricing?.broker_payout
  return earnings == null ? base : `${base} · You earn ${formatKSh(String(earnings))}`
}

const searched = computed(() => {
  const needle = query.value.trim().toLowerCase()
  return orderBySection(manager.jobs).filter((job) => {
    if (!needle) return true
    return `${codeOf(job)} ${rowTitle(job)} ${job.client_name || ''}`.toLowerCase().includes(needle)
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
            :code="codeOf(job)"
            :counterpart="`Client ${job.client_name || '—'}${job.is_test_job ? ' · Test' : ''}${job.assigned_shop_name ? ` · ${job.assigned_shop_name}` : ''}`"
            :sub-state="subState(job)"
            :pill-kind="pillFor(job).kind"
            :pill-icon="pillFor(job).icon"
            :pill-label="pillLabel(job)"
            :due-label="dueLabel(job)"
            :amount="amount(job)"
            :attention="job.attention ?? null"
            :status="String(job.status || '')"
            :highlight="liveDesk.isJobHighlighted(job.id)"
            :completed="groupOf(job) === 'completed' || Boolean(job.muted)"
            :late="late(job)"
            :next-step="job.next_step ?? null"
            :ticket="job.ticket ?? null"
            :unread="job.unread === true"
            role="manager"
            @read="manager.markRead('jobs', job.id)"
          />
          <DesignEmptyNote v-if="!filtered.some(item => groupOf(item) === group.key)">No jobs here.</DesignEmptyNote>
        </div>
      </section>
    </div>
  </div>
</template>

