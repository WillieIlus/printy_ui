<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import UiButton from '~/components/UiButton.vue'
import UiCard from '~/components/UiCard.vue'
import CalculatorFields from '~/components/calculator/CalculatorFields.vue'
import PricePanel from '~/components/calculator/PricePanel.vue'
import SpeedOptions from '~/components/calculator/SpeedOptions.vue'
import ManagerQuoteSendPanel from '~/components/manager/ManagerQuoteSendPanel.vue'
import SendToClientSheet from '~/components/manager/SendToClientSheet.vue'
import DesignChip from '~/components/design/Chip.vue'
import { useManagerStore } from '~/stores/manager'
import { useCalculatorStore } from '~/stores/calculator'
import { formatKSh } from '~/utils/money'
import { jobStatusView } from '~/shared/job-status'
import { configProductLabel, isPublicCalculatorProduct } from '~/shared/calculator-config'
import { jobDisplayTitle, type SpecSummaryLike } from '~/shared/job-progress'
import { managerOwnsNextStep } from '~/shared/next-step'
import type { ManagerJobRow } from '~/shared/types'

definePageMeta({ layout: 'manager', middleware: 'proto-role' })
useHead({ title: 'Calculator' })

const manager = useManagerStore()
const calculator = useCalculatorStore()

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
  { label: 'Released', value: moneyTotals.value.earnings_released },
  { label: 'Held in escrow', value: moneyTotals.value.earnings_held_in_escrow },
  { label: 'Fees paid', value: moneyTotals.value.fees_paid },
])
watch(moneyRange, range => { void manager.fetchMoneySummary(range) })

const stats = computed(() => [
  { label: 'Waiting quotes', value: String(waiting.value.length), hint: 'Requests to price' },
  { label: 'Jobs in progress', value: String(openJobs.value.length), hint: 'Paid or assigned work' },
  { label: 'Clients', value: String(manager.clients.length), hint: 'Your client list' },
  { label: 'Default earnings', value: `${Math.round(manager.defaultMarkupRate * 100)}%`, hint: 'Applied to new quotes' },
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
  void manager.fetchMoneySummary(moneyRange.value)
  void manager.fetchQuotes()
  void manager.fetchJobs()
  void manager.fetchClients()
  void manager.fetchProfile()
  void loadCalculator()
})

async function loadCalculator() {
  try {
    await calculator.loadConfig()
    const restored = calculator.restore()
    const available = (calculator.config?.products ?? []).filter(item => isPublicCalculatorProduct(item.key))
    const first = available[0]
    if (!restored || !available.some(item => item.key === restored.product_type)) {
      if (first) calculator.setProduct(first.key)
    }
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
      <UiButton to="#manager-calculator" data-testid="new-quote-home">New quote</UiButton>
    </div>

    <div class="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <UiCard v-for="stat in stats" :key="stat.label">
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
        <div class="mt-3 grid gap-3 sm:grid-cols-3">
          <UiCard v-for="card in moneyCards" :key="card.label">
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
    <div class="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div class="min-w-0 scroll-mt-24" id="manager-calculator">
        <p class="eyebrow">02 · Detailed calculator</p>
        <UiCard class="dot-grid mt-3">
          <div v-if="!calculator.config?.products?.length" class="rounded-xl border border-dashed border-line-strong bg-card/60 p-5 text-sm text-ink-2">
            The live calculator is loading its product list. If this stays empty, refresh to try again.
          </div>
          <template v-else>
            <CalculatorFields />
            <div class="mt-6"><PricePanel /></div>
            <div class="mt-6"><SpeedOptions /></div>
            <ManagerQuoteSendPanel />
          </template>
          <div class="mt-6 flex flex-wrap items-center gap-3">
            <SendToClientSheet />
            <span class="text-xs text-ink-2">{{ productLabel }} · {{ spec?.quantity ?? 0 }} pieces</span>
          </div>
        </UiCard>
      </div>

      <aside aria-label="Waiting to be quoted" class="min-w-0">
        <p class="eyebrow">01 · Waiting to be quoted</p>
        <div class="mt-3 flex flex-col gap-3">
          <NuxtLink
            v-for="quote in waiting"
            :key="quote.id"
            :to="`/app/manager/quotes/${quote.id}`"
            class="rounded-2xl border border-line bg-card p-4 shadow-card transition hover:-translate-y-0.5"
          >
            <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2 tabular-nums" data-testid="waiting-code">{{ quote.code || quote.quote_request_reference || quote.reference }}</p>
            <p class="mt-1 font-bold" data-testid="waiting-product">{{ configProductLabel(calculator.config, quote.product) }}</p>
            <p class="text-sm text-ink-2">{{ quote.customer_name || quote.client_name || 'Client' }}</p>
            <div class="mt-2 flex items-center gap-2">
              <span class="rounded-full bg-amber-soft px-3 py-1 text-xs font-bold text-amber">{{ quote.status_label || quote.status }}</span>
              <span class="ml-auto text-xs text-ink-2 tabular-nums">{{ new Date(quote.updated_at).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' }) }}</span>
            </div>
          </NuxtLink>
          <p v-if="!waiting.length" class="rounded-2xl border border-line p-4 text-sm text-ink-2">No quotes waiting.</p>
        </div>

        <p class="eyebrow mt-8">Jobs in progress</p>
        <div class="mt-3 flex flex-col gap-2">
          <NuxtLink
            v-for="job in openJobs.slice(0, 4)"
            :key="job.id"
            :to="`/app/manager/jobs/${job.id}`"
            class="block rounded-xl border border-line bg-card px-4 py-3 text-sm hover:bg-paper-2"
          >
            <span class="flex items-start justify-between gap-3">
              <span class="min-w-0">
                <span class="block truncate font-semibold">{{ jobTitle(job) }}</span>
                <span class="block text-xs text-ink-2">{{ job.client_name || 'Client' }}<span v-if="job.is_test_job"> · Test</span></span>
              </span>
              <span class="shrink-0 text-xs tabular-nums text-ink-2">{{ jobAmount(job) }}</span>
            </span>
            <span class="mt-1 block text-xs font-semibold" data-testid="job-status">{{ jobStatusView('manager', job).label }}</span>
            <span class="block text-xs text-ink-2" data-testid="job-owner">{{ jobStatusView('manager', job).ownerLabel }}</span>
            <span class="mt-1 block border-t border-dashed border-line pt-1 text-[11px] font-semibold tabular-nums tracking-wide" data-testid="job-code">{{ jobStatusView('manager', job).code }}</span>
          </NuxtLink>
          <p v-if="!openJobs.length" class="rounded-2xl border border-line p-4 text-sm text-ink-2">No jobs in progress.</p>
        </div>
      </aside>
    </div>
  </div>
</template>
