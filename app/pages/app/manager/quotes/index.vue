<script setup lang="ts">
import { humanProductLabel } from '~/shared/calculator-config'
import { computed, onMounted, ref, watch } from 'vue'
import { NuxtLink } from '#components'
import { Search } from 'lucide-vue-next'
import DesignButton from '~/components/design/Button.vue'
import DesignCard from '~/components/design/Card.vue'
import DesignChip from '~/components/design/Chip.vue'
import DesignEmptyNote from '~/components/design/EmptyNote.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import DesignStatusPill from '~/components/design/StatusPill.vue'
import AttentionDot from '~/components/AttentionDot.vue'
import JobRow from '~/components/job/JobRow.vue'
import NextStepLine from '~/components/job/NextStepLine.vue'
import { useLiveDeskStore } from '~/stores/live-desk'
import { useManagerStore } from '~/stores/manager'
import { formatKSh, formatKShTotal } from '~/utils/money'
import { calculatorQuoteChip } from '~/shared/manager-quote'
import { attentionLabel, showsAttention } from '~/shared/attention'
import type { AttentionProjection, ManagerQuoteRow, NextStep } from '~/shared/types'

definePageMeta({ layout: 'manager', middleware: 'proto-role' })
useHead({ title: 'Quotes' })

const FILTERS = ['All', 'Unresponded', 'Sent', 'Replied', 'Done'] as const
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

interface CalcQuoteRow {
  id: number
  status: string
  client_name?: string
  client_price?: string | number
  manager_earnings?: string | number
  printer_price?: string | number
  printy_fee?: string | number
  quote_request_id?: number | null
  ready_by?: string | null
  spec_snapshot?: Record<string, unknown>
  next_step?: NextStep | null
  attention?: AttentionProjection | null
}
const calcRows = computed(() => manager.calculatorQuotes as unknown as CalcQuoteRow[])
const resendingId = ref<number | null>(null)
const rowNotes = ref<Record<number, string>>({})

function calcShowsAttention(row: CalcQuoteRow): boolean {
  return showsAttention(row.attention, { status: row.status })
}

function calcAttentionLabel(row: CalcQuoteRow): string {
  return calcShowsAttention(row) ? attentionLabel(row.attention) : ''
}

function calcEarnings(row: CalcQuoteRow): string {
  return row.manager_earnings == null ? '' : ` · You earn ${formatKSh(row.manager_earnings)}`
}

function calcTitle(row: CalcQuoteRow): string {
  const spec = row.spec_snapshot ?? {}
  const product = humanProductLabel(String(spec.product_type ?? 'Print job'))
  const quantity = spec.quantity ? `${Number(spec.quantity).toLocaleString('en-KE')} pcs` : ''
  return quantity ? `${quantity} ${product}` : product
}

async function resendCalc(row: CalcQuoteRow) {
  if (resendingId.value) return
  resendingId.value = row.id
  rowNotes.value = { ...rowNotes.value, [row.id]: '' }
  try {
    await manager.resendCalculatorQuote(row.id)
    rowNotes.value = { ...rowNotes.value, [row.id]: 'Sent again.' }
  } catch {
    rowNotes.value = { ...rowNotes.value, [row.id]: 'Could not resend. Try again.' }
  } finally {
    resendingId.value = null
  }
}

async function editCalc(row: CalcQuoteRow) {
  manager.editingCalculatorQuote = row as unknown as Record<string, unknown>
  await navigateTo('/app/manager#manager-calculator')
}

const CALC_FOLD_HREF = '/app/manager#manager-calculator'

function calcCardHref(row: CalcQuoteRow): string | null {
  const id = Number(row.quote_request_id)
  return Number.isFinite(id) && id > 0 ? `/app/manager/quotes/${id}` : null
}

/** Server target first; calculator rows without a request id open the fold. */
function calcNextStep(row: CalcQuoteRow): NextStep | null {
  const step = row.next_step ?? null
  const fallbackTarget = calcCardHref(row) ?? CALC_FOLD_HREF
  if (!step) {
    if (!row.attention?.needs_you) return null
    return {
      current_stage: '',
      stage_label: '',
      owner_role: 'manager',
      is_mine: true,
      next_action: {
        key: row.attention.primary_code || 'open_quote',
        label: attentionLabel(row.attention) || 'Continue',
        target: fallbackTarget,
      },
      due_at: null,
      waiting_since: null,
      overdue_level: 'none',
    }
  }
  if (step.next_action?.target) return step
  if (!step.is_mine && !row.attention?.needs_you) return step
  return {
    ...step,
    next_action: {
      ...step.next_action,
      target: fallbackTarget,
    },
  }
}

function stopNestedClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null
  if (target?.closest('a, button')) event.stopPropagation()
}

async function openCalcCard(event: Event, row: CalcQuoteRow) {
  const target = event.target as HTMLElement | null
  const interactive = target?.closest('a, button, input, select, textarea, label')
  if (interactive && interactive !== event.currentTarget) return
  const href = calcCardHref(row)
  if (href) {
    if (event.currentTarget instanceof HTMLAnchorElement) event.preventDefault()
    await navigateTo(href)
    return
  }
  await navigateTo(CALC_FOLD_HREF)
}

type QuoteGroup = 'unresponded' | 'sent' | 'replied' | 'done'

/**
 * Server-owned grouping. "Unresponded" is exactly the rows where the shared
 * quote projection says the manager owns the next move; "Done" is where nobody
 * does. Sent/replied only split the remaining buyer-owned rows by the server
 * quote status.
 */
function groupOf(row: ManagerQuoteRow): QuoteGroup {
  if (row.muted || row.next_step?.owner_role === 'none') return 'done'
  if (row.next_step?.is_mine) return 'unresponded'
  const status = String(row.raw_status || row.status || '').toLowerCase()
  if (['sent', 'viewed', 'pending'].includes(status)) return 'sent'
  return 'replied'
}

function pillFor(row: ManagerQuoteRow): { kind: 'ontrack' | 'amber' | 'red' | 'delivered' | 'gray' | 'role'; icon: 'gauge' | 'clock' | 'warn' | 'check' } {
  const group = groupOf(row)
  if (group === 'unresponded') return { kind: 'amber', icon: 'clock' }
  if (group === 'done') return { kind: 'gray', icon: 'check' }
  return { kind: 'role', icon: 'gauge' }
}

const searched = computed(() => {
  const needle = query.value.trim().toLowerCase()
  return manager.quotes.filter((row) => {
    if (!needle) return true
    return `${row.code || ''} ${row.quote_request_reference} ${row.customer_name} ${row.client_name || ''} ${row.product}`.toLowerCase().includes(needle)
  })
})

const filtered = computed(() => searched.value.filter((row) => {
  if (filter.value === 'All') return true
  if (filter.value === 'Unresponded') return groupOf(row) === 'unresponded'
  if (filter.value === 'Sent') return groupOf(row) === 'sent'
  if (filter.value === 'Replied') return groupOf(row) === 'replied'
  return groupOf(row) === 'done'
}))

const groups = computed(() => [
  { name: 'Unresponded', key: 'unresponded' },
  { name: 'Sent', key: 'sent' },
  { name: 'Replied', key: 'replied' },
  { name: 'Done', key: 'done' },
] as const)

function amount(row: ManagerQuoteRow): string {
  return row.client_total ? formatKShTotal(row.client_total) : '—'
}

function counterpart(row: ManagerQuoteRow): string {
  const client = row.client_name || row.customer_name || 'Client'
  const shop = row.shop_name || ''
  return `Client ${client}${shop ? ` · ${shop}` : ''}`
}

function dueLabel(row: ManagerQuoteRow): string {
  const date = new Date(row.updated_at)
  return Number.isNaN(date.getTime()) ? 'Updated' : `Updated ${date.toLocaleDateString('en-KE', { day: 'numeric', month: 'short' })}`
}

onMounted(() => { void manager.fetchQuotes(); void manager.fetchCalculatorQuotes() })
</script>

<template>
  <div>
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <DesignSectionLabel>Manager desk</DesignSectionLabel>
        <h1 class="mt-1 text-3xl font-bold tracking-tight md:text-4xl">Quotes</h1>
      </div>
      <DesignButton tone="primary" href="/app/manager#manager-calculator" data-testid="new-quote-quotes">New quote</DesignButton>
    </div>

    <div class="mt-6 flex items-center gap-2 rounded-xl border border-line bg-card px-3 focus-within:border-role">
      <Search class="h-4 w-4 text-ink-3" aria-hidden="true" />
      <input v-model="query" placeholder="Search by code, client or product" aria-label="Search quotes" class="h-11 w-full bg-transparent text-sm outline-none placeholder:text-ink-3">
    </div>

    <div class="mt-4 flex gap-2 overflow-x-auto pb-1">
      <DesignChip v-for="option in FILTERS" :key="option" :selected="filter === option" @click="filter = option">{{ option }}</DesignChip>
    </div>

    <section aria-label="Calculator quotes" class="mt-6">
      <DesignSectionLabel>Sent from calculator · {{ calcRows.length }}</DesignSectionLabel>
      <div v-if="manager.calculatorQuotesLoading && !calcRows.length" class="mt-3 flex flex-col gap-3" data-testid="calc-loading">
        <div v-for="i in 2" :key="i" class="h-24 animate-pulse rounded-2xl border border-line bg-card" />
      </div>
      <div v-else-if="manager.calculatorQuotesError" class="mt-3 rounded-xl border border-red/30 bg-red-soft px-4 py-3 text-sm text-red" role="alert" data-testid="calc-error">
        <p>{{ manager.calculatorQuotesError }}</p>
        <DesignButton tone="outline" size="sm" class="mt-2" @click="manager.fetchCalculatorQuotes()">Try again</DesignButton>
      </div>
      <DesignEmptyNote v-else-if="!calcRows.length" class="mt-3">No calculator quotes yet. Use New quote to price and send one.</DesignEmptyNote>
      <div v-else class="mt-3 flex flex-col gap-3">
        <component
          :is="calcCardHref(row) ? NuxtLink : DesignCard"
          v-for="row in calcRows"
          :key="row.id"
          :to="calcCardHref(row) || undefined"
          class="relative block min-h-[44px] p-4 cursor-pointer transition-all hover:-translate-y-0.5 hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-role"
          :class="liveDesk.isQuoteHighlighted(row.quote_request_id ?? row.id) && 'live-desk-highlight'"
          :role="calcCardHref(row) ? undefined : 'link'"
          :tabindex="calcCardHref(row) ? undefined : 0"
          :aria-label="calcCardHref(row) ? `Open ${calcTitle(row)}` : `Open ${calcTitle(row)} in the calculator`"
          data-testid="calc-quote-row"
          @click="openCalcCard($event, row)"
          @keydown.enter.self.prevent="openCalcCard($event, row)"
          @keydown.space.self.prevent="openCalcCard($event, row)"
        >
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="min-w-0">
              <p class="font-bold">{{ calcTitle(row) }}</p>
              <p v-if="calcAttentionLabel(row)" class="mt-0.5 text-sm font-bold text-red" data-testid="calc-attention-label">{{ calcAttentionLabel(row) }}</p>
              <p class="mt-0.5 text-sm text-ink-2">{{ row.client_name || 'Client' }}<span v-if="row.ready_by"> · Ready {{ new Date(row.ready_by).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' }) }}</span></p>
              <div @click="stopNestedClick">
                <NextStepLine class="mt-2" :next-step="calcNextStep(row)" />
              </div>
            </div>
            <div class="flex flex-col items-end gap-1">
              <AttentionDot v-if="calcShowsAttention(row)" :label="calcAttentionLabel(row)" />
              <DesignStatusPill :kind="calculatorQuoteChip(row.status).kind" :icon="calculatorQuoteChip(row.status).icon">{{ calculatorQuoteChip(row.status).label }}</DesignStatusPill>
              <span class="text-sm font-bold tabular-nums">{{ row.client_price != null ? formatKShTotal(row.client_price) : '—' }}<span v-if="calcEarnings(row)" class="font-semibold text-ink-2">{{ calcEarnings(row) }}</span></span>
            </div>
          </div>
          <div class="mt-3 flex flex-wrap gap-2">
            <DesignButton v-if="['sent', 'viewed'].includes(row.status)" tone="outline" size="sm" :disabled="resendingId === row.id" data-testid="calc-resend" @click.stop="resendCalc(row)">{{ resendingId === row.id ? 'Resending…' : 'Resend' }}</DesignButton>
            <DesignButton v-if="['sent', 'viewed', 'expired'].includes(row.status)" tone="primary" size="sm" data-testid="calc-edit" @click.stop="editCalc(row)">Edit</DesignButton>
          </div>
          <p v-if="rowNotes[row.id]" class="mt-2 text-xs font-semibold text-ink-2" role="status">{{ rowNotes[row.id] }}</p>
        </component>
      </div>
    </section>

    <p v-if="manager.error" role="alert" class="mt-5 rounded-xl border border-red/30 bg-red-soft px-4 py-3 text-sm text-red">{{ manager.error }}</p>
    <div v-if="manager.loading && !manager.quotes.length" class="mt-6 flex flex-col gap-3">
      <div v-for="i in 3" :key="i" class="h-24 animate-pulse rounded-2xl border border-line bg-card" />
    </div>

    <div v-else class="mt-6 flex flex-col gap-8">
      <section v-for="group in groups" :key="group.key" :aria-label="group.name">
        <DesignSectionLabel>{{ group.name }} · {{ filtered.filter(row => groupOf(row) === group.key).length }}</DesignSectionLabel>
        <div class="mt-3 flex flex-col gap-3">
          <JobRow
            v-for="row in filtered.filter(item => groupOf(item) === group.key)"
            :key="row.id"
            :href="`/app/manager/quotes/${row.id}`"
            :title="humanProductLabel(row.product)"
            :code="row.code || row.quote_request_reference || row.reference"
            :counterpart="counterpart(row)"
            :sub-state="row.status_label || row.status"
            :pill-kind="pillFor(row).kind"
            :pill-icon="pillFor(row).icon"
            :pill-label="row.next_step?.next_action?.label || row.section_label || row.status_label || row.status"
            :due-label="dueLabel(row)"
            :amount="amount(row)"
            :attention="row.attention ?? null"
            :status="String(row.status || '')"
            :highlight="liveDesk.isQuoteHighlighted(row.id)"
            :completed="groupOf(row) === 'done'"
            :next-step="row.next_step ?? null"
            :ticket="row.ticket ?? null"
            :unread="row.unread === true"
            role="manager"
            @read="manager.markRead('quotes', row.id)"
          />
          <DesignEmptyNote v-if="!filtered.some(item => groupOf(item) === group.key)">No quotes here.</DesignEmptyNote>
        </div>
      </section>
    </div>
  </div>
</template>

