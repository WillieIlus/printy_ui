<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import DesignButton from '~/components/design/Button.vue'
import DesignEmptyNote from '~/components/design/EmptyNote.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import DesignStat from '~/components/design/Stat.vue'
import JobRow from '~/components/job/JobRow.vue'
import { useAttentionStore } from '~/stores/attention'
import { useLiveDeskStore } from '~/stores/live-desk'
import { usePrinterJobsStore } from '~/stores/printer-jobs'
import { useShopStore } from '~/stores/shop'
import { useApi } from '~/composables/useApi'
import { API } from '~/shared/api-paths'
import { formatKSh } from '~/utils/money'
import type { JobAssignment } from '~/shared/types'
import { groupBySection, jobDisplayTitle, payoutReleased, type SpecSummaryLike } from '~/shared/job-progress'
import { jobStatusView } from '~/shared/job-status'

definePageMeta({ layout: 'printer', middleware: 'proto-role' })
useHead({ title: 'Jobs' })

const attention = useAttentionStore()
const liveDesk = useLiveDeskStore()
const printerJobs = usePrinterJobsStore()
const shop = useShopStore()
const route = useRoute()

const VIEWS = {
  queue: 'In queue',
  needs: 'Needs you',
  payouts: 'Payouts pending',
  earned: 'Earned on completed jobs',
} as const
type DeskView = keyof typeof VIEWS
const activeView = computed<DeskView | null>(() => {
  const raw = String(route.query.view || '')
  return raw in VIEWS ? raw as DeskView : null
})

/* Batch 4 item 5: one card per job. A job that was declined and dispatched
 * again can leave the old, closed assignment row next to the live one; hide
 * the closed row when a newer row exists for the same managed job. */
const CLOSED_ASSIGNMENT = new Set(['declined', 'rejected', 'cancelled', 'reassigned', 'withdrawn'])
const items = computed(() => printerJobs.items.filter(item =>
  !(CLOSED_ASSIGNMENT.has(String(item.status)) && printerJobs.items.some(other => other.managed_job === item.managed_job && other.id > item.id)),
))
/* Batch 3 item 4 (law 7.5): the server decides section, order, needs_attention
 * and muted. We render its sections in law order and keep its row order. */
const completed = computed(() => items.value.filter(item => isDone(item)))

function isDone(item: JobAssignment): boolean {
  return Boolean(item.muted) || String(item.status).toLowerCase() === 'completed'
}

const isPayoutReleased = (item: JobAssignment) => payoutReleased(item.payout_status_label)

function matchesView(item: JobAssignment): boolean {
  if (activeView.value === 'queue') return !isDone(item)
  if (activeView.value === 'needs') return !isDone(item) && Boolean(item.attention?.needs_you)
  if (activeView.value === 'payouts') return !isPayoutReleased(item)
  if (activeView.value === 'earned') return isPayoutReleased(item)
  return true
}
const visibleItems = computed(() => items.value.filter(matchesView))

async function markRead(item: JobAssignment) {
  item.unread = false
  if (!item.managed_job) return
  try {
    const { api } = useApi()
    await api(API.managedJobs.card(item.managed_job))
  } catch {
    /* Read state is best-effort; the floor list stays usable. */
  }
}

const pendingPayout = computed(() => items.value
  .filter(item => !isPayoutReleased(item))
  .reduce((sum, item) => sum + (Number(item.payout_amount) || 0), 0))
const paidOut = computed(() => items.value
  .filter(item => isPayoutReleased(item))
  .reduce((sum, item) => sum + (Number(item.payout_amount) || 0), 0))

const shopReady = computed(() => shop.hasShop)
// null = not checked yet, so the setup banner doesn't flash for live shops.
const rateCardConfirmed = ref<boolean | null>(null)
const setupNeeded = computed(() => !shopReady.value || rateCardConfirmed.value === false)
const setupHref = computed(() => (shopReady.value ? '/app/printer/rates' : '/app/printer/shop'))
const setupMessage = computed(() => (shopReady.value
  ? 'Finish your price list — you are not visible to managers until it is saved and confirmed.'
  : 'Open your shop to start receiving jobs. It takes about two minutes.'))

const groups = computed(() => groupBySection(visibleItems.value))

function title(item: JobAssignment): string {
  return jobDisplayTitle(item.title, (item.canonical?.spec_summary ?? null) as SpecSummaryLike | null)
}

function late(item: JobAssignment): boolean {
  return item.next_step?.overdue_level === 'late' || Boolean(item.timing?.is_late)
}

/** Batch 4 item 1: the QR- job code every desk shows (was MJ- here). */
function code(item: JobAssignment): string {
  return jobStatusView('printer', item).code || item.assignment_reference
}

function dueLabel(item: JobAssignment): string {
  const due = item.timing?.due_date || item.due_at
  if (!due) return 'Due date pending'
  const date = new Date(due)
  return Number.isNaN(date.getTime()) ? 'Due date pending' : `Due ${date.toLocaleDateString('en-KE', { day: 'numeric', month: 'short' })}`
}

function amount(item: JobAssignment): string {
  return item.payout_amount ? formatKSh(item.payout_amount) : '—'
}

onMounted(async () => {
  await Promise.all([printerJobs.load(), shop.fetchShops(), attention.ensureLoaded()])
  const slug = shop.active?.slug
  if (slug) {
    try {
      const { api } = useApi()
      const status = await api<{ setup_status?: { is_confirmed?: boolean } }>(API.rateCard.shopSetupStatus(slug))
      rateCardConfirmed.value = Boolean(status.setup_status?.is_confirmed)
    } catch {
      rateCardConfirmed.value = null
    }
  }
})
</script>

<template>
  <div>
    <DesignSectionLabel>Printer desk</DesignSectionLabel>
    <h1 class="mt-1 text-3xl font-bold tracking-tight md:text-4xl">Jobs</h1>

    <div v-if="setupNeeded" class="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber/40 bg-amber-soft p-4">
      <p class="text-sm font-semibold">{{ setupMessage }}</p>
      <DesignButton :href="setupHref" tone="primary" size="sm">{{ shopReady ? 'Finish price list' : 'Open my shop' }}</DesignButton>
    </div>

    <div class="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="printer-summary-cards">
      <DesignStat
        label="In queue"
        :value="String(items.filter(item => !isDone(item)).length)"
        to="/app/printer?view=queue"
        aria-label="Open jobs in queue"
      />
      <DesignStat
        label="Needs you"
        :value="String(attention.total)"
        :amber="attention.total > 0"
        :attention-count="attention.total"
        attention-label="Needs you"
        to="/app/printer?view=needs"
        aria-label="Open jobs that need you"
      />
      <DesignStat
        label="Payouts pending"
        :value="formatKSh(pendingPayout)"
        to="/app/printer?view=payouts"
        aria-label="Open jobs with payouts pending"
      />
      <DesignStat
        label="Earned on completed jobs"
        :value="formatKSh(paidOut)"
        to="/app/printer?view=earned"
        aria-label="Open completed jobs that earned"
      />
    </div>

    <div v-if="activeView" class="mt-4 flex flex-wrap items-center gap-2 text-sm" data-testid="printer-view-filter">
      <span class="font-semibold">Showing: {{ VIEWS[activeView] }}</span>
      <NuxtLink to="/app/printer" class="font-bold text-role underline underline-offset-2">Show all jobs</NuxtLink>
    </div>

    <p v-if="printerJobs.error" role="alert" class="mt-5 rounded-xl border border-red/30 bg-red-soft px-4 py-3 text-sm text-red">{{ printerJobs.error }}</p>
    <div v-if="printerJobs.loading && !items.length" class="mt-6 flex flex-col gap-3">
      <div v-for="i in 3" :key="i" class="h-24 animate-pulse rounded-2xl border border-line bg-card" />
    </div>

    <div v-if="!visibleItems.length && activeView" class="mt-6">
      <DesignEmptyNote>
        Nothing in this view.
        <NuxtLink to="/app/printer" class="font-bold underline underline-offset-2">Show all jobs</NuxtLink>
      </DesignEmptyNote>
    </div>
    <div v-else class="mt-8 flex flex-col gap-8">
      <section v-for="group in groups" :key="group.key" :aria-label="group.label" :data-section="group.key">
        <DesignSectionLabel>{{ group.label }} · {{ group.items.length }}</DesignSectionLabel>
        <div class="mt-3 flex flex-col gap-3">
          <JobRow
            v-for="item in group.items"
            :key="item.id"
            :href="`/app/printer/jobs/${item.id}`"
            :title="title(item)"
            :code="code(item)"
            :counterpart="item.shop_name ? `${item.shop_name}` : 'Production job'"
            :sub-state="jobStatusView('printer', item).label"
            :pill-kind="isDone(item) ? 'gray' : late(item) ? 'red' : item.attention?.needs_you ? 'amber' : 'role'"
            :pill-icon="isDone(item) ? 'check' : late(item) ? 'warn' : item.attention?.needs_you ? 'clock' : 'gauge'"
            :pill-label="item.next_step?.next_action?.label || item.section_label || ''"
            :due-label="dueLabel(item)"
            :amount="amount(item)"
            :attention="item.attention ?? null"
            :status="String(item.managed_job_status || item.status || '')"
            :highlight="liveDesk.isJobHighlighted(item.managed_job)"
            :completed="isDone(item)"
            :late="late(item)"
            :next-step="item.next_step ?? null"
            :ticket="item.ticket ?? null"
            :unread="item.unread === true"
            role="printer"
            @read="markRead(item)"
          />
          <DesignEmptyNote v-if="!group.items.length">Nothing here.</DesignEmptyNote>
        </div>
      </section>
    </div>
  </div>
</template>

