<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import UiButton from '~/components/UiButton.vue'
import UiCard from '~/components/UiCard.vue'
import CalculatorFields from '~/components/calculator/CalculatorFields.vue'
import PricePanel from '~/components/calculator/PricePanel.vue'
import SpeedOptions from '~/components/calculator/SpeedOptions.vue'
import ManagerQuoteSendPanel from '~/components/manager/ManagerQuoteSendPanel.vue'
import SendToClientSheet from '~/components/manager/SendToClientSheet.vue'
import JobTicket from '~/components/job/JobTicket.vue'
import DesignChip from '~/components/design/Chip.vue'
import { useAttentionStore } from '~/stores/attention'
import { useLiveDeskStore } from '~/stores/live-desk'
import { useManagerStore } from '~/stores/manager'
import { useCalculatorStore } from '~/stores/calculator'
import { formatKSh } from '~/utils/money'
import { jobStatusView } from '~/shared/job-status'
import { configProductLabel } from '~/shared/calculator-config'
import { jobDisplayTitle, type SpecSummaryLike } from '~/shared/job-progress'
import { managerOwnsNextStep } from '~/shared/next-step'
import type { ManagerJobRow } from '~/shared/types'

definePageMeta({ layout: 'manager', middleware: 'proto-role' })
useHead({ title: 'Calculator' })

const attention = useAttentionStore()
const liveDesk = useLiveDeskStore()
const manager = useManagerStore()
const calculator = useCalculatorStore()
const route = useRoute()
const calculatorFold = ref<HTMLDetailsElement | null>(null)
const calculatorOpen = ref(false)

function syncCalculatorFold(event: Event) {
  calculatorOpen.value = (event.target as HTMLDetailsElement).open
}

async function openCalculator() {
  calculatorOpen.value = true
  await nextTick()
  const fold = calculatorFold.value
  if (!fold) return
  fold.open = true
  fold.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

/** One definition for "waiting on manager": the quote projection owns it. */
const waiting = computed(() => manager.quotes
  .filter(row => managerOwnsNextStep(row.next_step))
  .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at)))

const openJobs = computed(() => manager.jobs.filter(job =>
  !['completed', 'delivered', 'cancelled'].includes(String(job.status || '').toLowerCase()),
))

const moneyRange = ref<'7d' | '30d' | 'all'>('30d')
const moneyTotals = computed(() => (manager.moneySummary?.totals ?? {}) as Record<string, string | number>)
const moneyBySource = computed(() => (manager.moneySummary?.by_source ?? {}) as Record<string, Record<string, string | number>>)
const moneyCards = computed(() => [
  {
    label: 'Released',
    value: moneyTotals.value.earnings_released,
    to: '/app/manager/jobs?filter=Completed',
    ariaLabel: 'Open jobs with released earnings',
  },
  {
    label: 'Held in escrow',
    value: moneyTotals.value.earnings_held_in_escrow,
    to: '/app/manager/jobs',
    ariaLabel: 'Open jobs with earnings held in escrow',
  },
  {
    label: 'Fees paid',
    value: moneyTotals.value.fees_paid,
    to: '/app/manager/jobs?filter=Completed',
    ariaLabel: 'Open jobs with fees paid',
  },
])
watch(moneyRange, range => { void manager.fetchMoneySummary(range) })

const stats = computed(() => [
  {
    label: 'Waiting quotes',
    value: String(waiting.value.length),
    hint: 'Requests to price',
    to: '/app/manager/quotes?filter=Unresponded',
    ariaLabel: 'Open waiting quotes',
    attentionCount: attention.quotes as number | null,
    attentionLabel: 'Waiting quotes',
  },
  {
    label: 'Jobs in progress',
    value: String(openJobs.value.length),
    hint: 'Paid or assigned work',
    to: '/app/manager/jobs',
    ariaLabel: 'Open jobs in progress',
    attentionCount: attention.jobs as number | null,
    attentionLabel: 'Jobs in progress',
  },
  {
    label: 'Clients',
    value: String(manager.clients.length),
    hint: 'Your client list',
    to: '/app/manager/clients',
    ariaLabel: 'Open clients',
    attentionCount: null as number | null,
    attentionLabel: '',
  },
  {
    label: 'Default earnings',
    value: `${manager.markupPercent}%`,
    hint: 'Applied to new quotes',
    to: '/app/manager/setup#default-earnings',
    ariaLabel: 'Open default earnings settings',
    attentionCount: null as number | null,
    attentionLabel: '',
  },
])

let refreshTimer: ReturnType<typeof setTimeout> | null = null
function queueRefresh() {
  if (refreshTimer) clearTimeout(refreshTimer)
  refreshTimer = setTimeout(() => { calculator.refreshPreview().catch(() => {}) }, 250)
}

watch(() => calculator.spec, () => {
  if (calculator.configStatus === 'ready') queueRefresh()
}, { deep: true })

onMounted(() => {
  void attention.ensureLoaded()
  void manager.fetchMoneySummary(moneyRange.value)
  void manager.fetchQuotes()
  void manager.fetchJobs()
  void manager.fetchClients()
  void manager.fetchProfile()
  void loadCalculator()
  if (route.hash === '#manager-calculator') void openCalculator()
})

watch(() => route.hash, (hash) => {
  if (hash === '#manager-calculator') void openCalculator()
})

async function loadCalculator() {
  try {
    await calculator.loadConfig()
    calculator.restoreSelection()
    await calculator.refreshPreview()
  } catch { /* store exposes the error */ }
}

const spec = computed(() => calculator.spec)
const productLabel = computed(() => {
  const key = spec.value?.product_type
  return calculator.config?.products?.find(item => item.key === key)?.label || key || 'Print job'
})

// Batch 4 item 1: the same title, status and code the jobs list shows.
function jobTitle(job: ManagerJobRow): string {
  const spec = (job.canonical as { spec_summary?: SpecSummaryLike } | null | undefined)?.spec_summary ?? null
  return jobDisplayTitle(job.title, spec, job.client_name ? `Print job for ${job.client_name}` : 'Print job')
}

function jobAmount(job: { pricing: Record<string, unknown> | null }): string {
  const total = job.pricing?.client_total
  return total ? formatKSh(total as string) : '—'
}
</script>

<template>
  <div>
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <p class="eyebrow">Manager desk</p>
        <h1 class="mt-1 text-3xl font-bold">Calculator</h1>
        <p class="mt-1 text-sm text-ink-2">Price the work, then pick up the requests waiting on you.</p>
      </div>
      <UiButton data-testid="new-quote-home" @click="openCalculator">New quote</UiButton>
    </div>

    <div class="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="manager-summary-cards">
      <UiCard
        v-for="stat in stats"
        :key="stat.label"
        :to="stat.to"
        :aria-label="stat.ariaLabel"
        :attention-count="stat.attentionCount"
        :attention-label="stat.attentionLabel"
        :data-testid="`manager-stat-${stat.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`"
      >
        <p class="eyebrow">{{ stat.label }}</p>
        <p class="mt-1 text-2xl font-bold tabular-nums">{{ stat.value }}</p>
        <p class="mt-0.5 text-xs text-ink-2">{{ stat.hint }}</p>
      </UiCard>
    </div>

    <section aria-label="Earnings" class="mt-6" data-testid="earnings-section">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="eyebrow">Earnings</p>
        <div class="flex gap-2" role="group" aria-label="Earnings range">
          <DesignChip :selected="moneyRange === '7d'" @click="moneyRange = '7d'">7 days</DesignChip>
          <DesignChip :selected="moneyRange === '30d'" @click="moneyRange = '30d'">30 days</DesignChip>
          <DesignChip :selected="moneyRange === 'all'" @click="moneyRange = 'all'">All time</DesignChip>
        </div>
      </div>
      <div v-if="manager.moneySummaryLoading && !manager.moneySummary" class="mt-3 grid gap-3 sm:grid-cols-3" data-testid="earnings-loading">
        <div v-for="i in 3" :key="i" class="h-24 animate-pulse rounded-2xl border border-line bg-card" />
      </div>
      <div v-else-if="manager.moneySummaryError" class="mt-3 rounded-xl border border-red/30 bg-red-soft px-4 py-3 text-sm text-red" role="alert" data-testid="earnings-error">
        <p>{{ manager.moneySummaryError }}</p>
        <UiButton class="mt-2" @click="manager.fetchMoneySummary(moneyRange)">Try again</UiButton>
      </div>
      <template v-else>
        <div class="mt-3 grid gap-3 sm:grid-cols-3" data-testid="manager-money-cards">
          <UiCard
            v-for="card in moneyCards"
            :key="card.label"
            :to="card.to"
            :aria-label="card.ariaLabel"
            :data-testid="`manager-money-${card.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`"
          >
            <p class="eyebrow">{{ card.label }}</p>
            <p class="mt-1 text-2xl font-bold tabular-nums">{{ card.value != null ? formatKSh(card.value) : '—' }}</p>
          </UiCard>
        </div>
        <p v-if="!Number(moneyTotals.job_count)" class="mt-3 text-sm text-ink-2" data-testid="earnings-empty">No earnings in this period yet.</p>
        <p v-else class="mt-3 text-sm text-ink-2" data-testid="earnings-split">
          Own clients: {{ moneyBySource.own_client?.job_count ?? 0 }} job(s) ·
          Printy-sourced: {{ moneyBySource.printy_sourced?.job_count ?? 0 }} job(s) · Test jobs excluded
        </p>
      </template>
    </section>

    <!-- Batch 4 item 6: grid-cols-1 + min-w-0 so long content cannot widen the page at 390 px. -->
    <div class="mt-8 grid grid-cols-1 gap-10">
      <div class="min-w-0 scroll-mt-24" id="manager-calculator">
        <details
          ref="calculatorFold"
          class="group mt-3 scroll-mt-24 rounded-2xl border border-line bg-card shadow-card"
          data-testid="manager-calculator-fold"
          @toggle="syncCalculatorFold"
        >
          <summary class="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-5 py-4 [&::-webkit-details-marker]:hidden">
            <span class="min-w-0">
              <span class="block font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-2">02 &middot; Detailed calculator</span>
              <span class="mt-1 block font-bold">Price a custom job</span>
              <span class="mt-0.5 block truncate text-xs text-ink-2">{{ productLabel }} &middot; {{ spec?.quantity ?? 0 }} pieces — tap to open</span>
            </span>
            <span class="shrink-0 text-xs font-bold uppercase tracking-wider text-role group-open:hidden">Open</span>
            <span class="hidden shrink-0 text-xs font-bold uppercase tracking-wider text-ink-2 group-open:inline">Close</span>
          </summary>
          <div class="dot-grid border-t border-line p-5">
            <div v-if="!calculator.selectableProducts.length" class="rounded-xl border border-dashed border-line-strong bg-card/60 p-5 text-sm text-ink-2">
              {{ calculator.configStatus === 'ready' ? 'No product can be priced right now. Check back shortly.' : 'The live calculator is loading its product list. If this stays empty, refresh to try again.' }}
            </div>
            <template v-else>
              <CalculatorFields />
              <div class="mt-6"><PricePanel /></div>
              <div class="mt-6"><SpeedOptions /></div>
              <ManagerQuoteSendPanel />
            </template>
            <div class="mt-6 flex flex-wrap items-center gap-3">
              <SendToClientSheet />
              <span class="text-xs text-ink-2">{{ productLabel }} &middot; {{ spec?.quantity ?? 0 }} pieces</span>
            </div>
          </div>
        </details>
      </div>

      <aside aria-label="Waiting to be quoted" class="min-w-0">
        <p class="eyebrow">01 · Waiting to be quoted</p>
        <div class="mt-3 flex flex-col gap-3">
          <JobTicket
            v-for="quote in waiting"
            :key="quote.id"
            :href="`/app/manager/quotes/${quote.id}`"
            :title="configProductLabel(calculator.config, quote.product)"
            :code="quote.code || quote.quote_request_reference || quote.reference"
            :counterpart="quote.customer_name || quote.client_name || 'Client'"
            :ticket="quote.ticket ?? null"
            :attention="quote.attention ?? null"
            :status="String(quote.status || '')"
            :highlight="liveDesk.isQuoteHighlighted(quote.id)"
            viewer-role="manager"
            :fallback-owner-label="quote.status_label || quote.status"
            :fallback-action-label="quote.next_step?.next_action?.label || quote.status_label || quote.status"
            :unread="quote.unread === true"
            @read="manager.markRead('quotes', quote.id)"
          />
          <p v-if="!waiting.length" class="rounded-2xl border border-line p-4 text-sm text-ink-2">No quotes waiting.</p>
        </div>

        <p class="eyebrow mt-8">Jobs in progress</p>
        <div class="mt-3 flex flex-col gap-2">
          <JobTicket
            v-for="job in openJobs.slice(0, 4)"
            :key="job.id"
            :href="`/app/manager/jobs/${job.id}`"
            :title="jobTitle(job)"
            :code="jobStatusView('manager', job).code"
            :spec="job.client_name ? `Client ${job.client_name}${job.is_test_job ? ' · Test' : ''}` : ''"
            :ticket="job.ticket ?? null"
            :attention="job.attention ?? null"
            :status="String(job.status || '')"
            :highlight="liveDesk.isJobHighlighted(job.id)"
            viewer-role="manager"
            :fallback-owner-label="jobStatusView('manager', job).ownerLabel"
            :fallback-action-label="jobStatusView('manager', job).label"
            :unread="job.unread === true"
            @read="manager.markRead('jobs', job.id)"
          />
          <p v-if="!openJobs.length" class="rounded-2xl border border-line p-4 text-sm text-ink-2">No jobs in progress.</p>
        </div>
      </aside>
    </div>
  </div>
</template>

