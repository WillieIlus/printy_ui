<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import DesignButton from '~/components/design/Button.vue'
import DesignEmptyNote from '~/components/design/EmptyNote.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import DesignStat from '~/components/design/Stat.vue'
import JobRow from '~/components/job/JobRow.vue'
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

const printerJobs = usePrinterJobsStore()
const shop = useShopStore()

/* Batch 4 item 5: one card per job. A job that was declined and dispatched
 * again can leave the old, closed assignment row next to the live one; hide
 * the closed row when a newer row exists for the same managed job. */
const CLOSED_ASSIGNMENT = new Set(['declined', 'rejected', 'cancelled', 'reassigned', 'withdrawn'])
const items = computed(() => printerJobs.items.filter(item =>
  !(CLOSED_ASSIGNMENT.has(String(item.status)) && printerJobs.items.some(other => other.managed_job === item.managed_job && other.id > item.id)),
))
/* Batch 3 item 4 (law 7.5): the server decides section, order, needs_attention
 * and muted. We render its sections in law order and keep its row order. */
const needs = computed(() => items.value.filter(item => needsYou(item)))
const completed = computed(() => items.value.filter(item => isDone(item)))

function isDone(item: JobAssignment): boolean {
  return Boolean(item.muted) || String(item.status).toLowerCase() === 'completed'
}

function needsYou(item: JobAssignment): boolean {
  if (isDone(item)) return false
  if (typeof item.needs_attention === 'boolean') return item.needs_attention
  return Boolean(item.printer_action?.kind && item.printer_action.kind !== 'none')
}

const isPayoutReleased = (item: JobAssignment) => payoutReleased(item.payout_status_label)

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

const groups = computed(() => groupBySection(items.value))

function title(item: JobAssignment): string {
  return jobDisplayTitle(item.title, (item.canonical?.spec_summary ?? null) as SpecSummaryLike | null)
}

function late(item: JobAssignment): boolean {
  return Boolean(item.timing?.is_late)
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
  await Promise.all([printerJobs.load(), shop.fetchShops()])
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

    <div class="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
      <DesignStat label="In queue" :value="String(items.filter(item => !isDone(item)).length)" />
      <DesignStat label="Needs you" :value="String(needs.length)" :amber="needs.length > 0" />
      <DesignStat label="Payouts pending" :value="formatKSh(pendingPayout)" />
      <DesignStat label="Earned on completed jobs" :value="formatKSh(paidOut)" />
    </div>

    <p v-if="printerJobs.error" role="alert" class="mt-5 rounded-xl border border-red/30 bg-red-soft px-4 py-3 text-sm text-red">{{ printerJobs.error }}</p>
    <div v-if="printerJobs.loading && !items.length" class="mt-6 flex flex-col gap-3">
      <div v-for="i in 3" :key="i" class="h-24 animate-pulse rounded-2xl border border-line bg-card" />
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
            :pill-kind="isDone(item) ? 'gray' : late(item) ? 'red' : needsYou(item) ? 'amber' : 'role'"
            :pill-icon="isDone(item) ? 'check' : late(item) ? 'warn' : needsYou(item) ? 'clock' : 'gauge'"
            :pill-label="isDone(item) ? jobStatusView('printer', item).ownerLabel : late(item) ? `Running late · ${jobStatusView('printer', item).ownerLabel}` : needsYou(item) && item.printer_action?.kind !== 'none' && item.printer_action?.label ? `Waiting on you · ${item.printer_action.label}` : jobStatusView('printer', item).ownerLabel"
            :due-label="dueLabel(item)"
            :amount="amount(item)"
            :needs-action="needsYou(item)"
            :completed="isDone(item)"
            :late="late(item)"
          />
          <DesignEmptyNote v-if="!group.items.length">Nothing here.</DesignEmptyNote>
        </div>
      </section>
    </div>
  </div>
</template>
