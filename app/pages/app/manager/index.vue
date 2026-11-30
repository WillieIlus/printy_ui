<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ArrowRight } from 'lucide-vue-next'
import DesignButton from '~/components/design/Button.vue'
import DesignCard from '~/components/design/Card.vue'
import DesignEmptyNote from '~/components/design/EmptyNote.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import DesignStatusPill from '~/components/design/StatusPill.vue'
import DesignStat from '~/components/design/Stat.vue'
import CalculatorFields from '~/components/calculator/CalculatorFields.vue'
import PricePanel from '~/components/calculator/PricePanel.vue'
import SpeedOptions from '~/components/calculator/SpeedOptions.vue'
import { useManagerStore } from '~/stores/manager'
import { useCalculatorStore } from '~/stores/calculator'
import { formatKSh } from '~/utils/money'

definePageMeta({ layout: 'manager', middleware: 'proto-role' })
useHead({ title: 'Calculator' })

const manager = useManagerStore()
const calculator = useCalculatorStore()

const TERMINAL = new Set(['sent', 'accepted', 'paid', 'completed', 'closed', 'rejected', 'cancelled', 'declined'])

const waiting = computed(() => manager.quotes
  .filter(row => !TERMINAL.has(String(row.raw_status || row.status || '').toLowerCase()))
  .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at)))

const openJobs = computed(() => manager.jobs.filter(job =>
  !['completed', 'delivered', 'cancelled'].includes(String(job.status || '').toLowerCase()),
))

const stats = computed(() => [
  { label: 'Waiting quotes', value: String(waiting.value.length), hint: 'Requests to price' },
  { label: 'Jobs in progress', value: String(openJobs.value.length), hint: 'Paid or assigned work' },
  { label: 'Clients', value: String(manager.clients.length), hint: 'Your client list' },
  { label: 'Default margin', value: `${Math.round(manager.defaultMarkupRate * 100)}%`, hint: 'Applied to new quotes' },
])

let refreshTimer: ReturnType<typeof setTimeout> | null = null
function queueRefresh() {
  if (refreshTimer) clearTimeout(refreshTimer)
  refreshTimer = setTimeout(() => { calculator.refreshPreview().catch(() => {}) }, 250)
}

onMounted(async () => {
  await Promise.all([
    manager.fetchQuotes(),
    manager.fetchJobs(),
    manager.fetchClients(),
    manager.fetchProfile(),
  ])
  try {
    await calculator.loadConfig()
    const restored = calculator.restore()
    const first = calculator.config?.products?.[0]
    if (!restored && first) calculator.setProduct(first.key)
    await calculator.refreshPreview()
  } catch { /* store exposes the error */ }
})

const spec = computed(() => calculator.spec)
const productLabel = computed(() => {
  const key = spec.value?.product_type
  return calculator.config?.products?.find(item => item.key === key)?.label || key || 'Print job'
})

function jobAmount(job: { pricing: Record<string, unknown> | null }): string {
  const total = job.pricing?.client_total
  return total ? formatKSh(total as string) : '—'
}
</script>

<template>
  <div>
    <DesignSectionLabel>Manager desk</DesignSectionLabel>
    <h1 class="mt-1 text-3xl font-bold tracking-tight md:text-4xl">Calculator</h1>
    <p class="mt-1 text-sm text-ink-2">Price the work, then pick up the requests waiting on you.</p>

    <div class="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <DesignStat v-for="stat in stats" :key="stat.label" :label="stat.label" :value="stat.value" :hint="stat.hint" />
    </div>

    <div class="mt-8 grid gap-8 lg:grid-cols-[1fr_320px]">
      <div>
        <DesignSectionLabel>02 · Detailed calculator</DesignSectionLabel>
        <DesignCard crop class="dot-grid mt-3 p-6">
          <div v-if="!calculator.config?.products?.length" class="rounded-xl border border-dashed border-line-strong bg-card/60 p-5 text-sm text-ink-2">
            The live calculator is loading its product list. If this stays empty, refresh to try again.
          </div>
          <template v-else>
            <CalculatorFields />
            <div class="mt-6"><PricePanel /></div>
            <div class="mt-6"><SpeedOptions /></div>
          </template>
          <div class="mt-6 flex flex-wrap items-center gap-3">
            <DesignButton href="/app/manager/quotes" tone="primary">Open the quote board <ArrowRight class="h-4 w-4" aria-hidden="true" /></DesignButton>
            <span class="text-xs text-ink-2">{{ productLabel }} · {{ spec?.quantity ?? 0 }} pieces</span>
          </div>
        </DesignCard>
      </div>

      <aside aria-label="Waiting to be quoted">
        <DesignSectionLabel>01 · Waiting to be quoted</DesignSectionLabel>
        <div class="mt-3 flex flex-col gap-3">
          <NuxtLink
            v-for="quote in waiting"
            :key="quote.id"
            :to="`/app/manager/quotes/${quote.id}`"
            class="rounded-2xl border border-line bg-card p-4 shadow-card transition-all hover:-translate-y-0.5"
          >
            <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2 tabular-nums">{{ quote.code || quote.quote_request_reference || quote.reference }}</p>
            <p class="mt-1 font-bold">{{ quote.product || 'Print job' }}</p>
            <p class="text-sm text-ink-2">{{ quote.customer_name || quote.client_name || 'Client' }}</p>
            <div class="mt-2 flex items-center gap-2">
              <DesignStatusPill kind="amber" icon="clock">{{ quote.status_label || quote.status }}</DesignStatusPill>
              <span class="ml-auto text-xs text-ink-2 tabular-nums">{{ new Date(quote.updated_at).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' }) }}</span>
            </div>
          </NuxtLink>
          <DesignEmptyNote v-if="!waiting.length">No quotes waiting.</DesignEmptyNote>
        </div>

        <DesignSectionLabel class="mt-8">Jobs in progress</DesignSectionLabel>
        <div class="mt-3 flex flex-col gap-2">
          <NuxtLink
            v-for="job in openJobs.slice(0, 4)"
            :key="job.id"
            :to="`/app/manager/jobs/${job.id}`"
            class="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-4 py-3 text-sm hover:bg-paper-2"
          >
            <span class="min-w-0">
              <span class="block truncate font-semibold">{{ job.title || 'Print job' }}</span>
              <span class="block text-xs text-ink-2">{{ job.client_name || 'Client' }}</span>
            </span>
            <span class="shrink-0 text-right">
              <span class="block text-xs font-semibold">{{ job.status }}</span>
              <span class="block text-xs tabular-nums text-ink-2">{{ jobAmount(job) }}</span>
            </span>
          </NuxtLink>
          <DesignEmptyNote v-if="!openJobs.length">No jobs in progress.</DesignEmptyNote>
        </div>
      </aside>
    </div>
  </div>
</template>
