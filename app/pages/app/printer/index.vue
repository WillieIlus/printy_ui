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
import { buildJobView } from '~/shared/job-view'

definePageMeta({ layout: 'printer', middleware: 'proto-role' })
useHead({ title: 'Jobs' })

const printerJobs = usePrinterJobsStore()
const shop = useShopStore()

const items = computed(() => {
  // One job is one card even if an old assignment row survives a reassignment.
  const seen = new Set<string>()
  return printerJobs.items.filter((item) => {
    const key = buildJobView({ assignment: item as unknown as Record<string, unknown>, viewer: 'printer' }).code || `assignment-${item.id}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
})
const needs = computed(() => items.value.filter(item => String(item.status) !== 'completed' && item.printer_action?.kind && item.printer_action.kind !== 'none'))
const inProduction = computed(() => items.value.filter(item => ['accepted', 'in_production', 'printing', 'finishing', 'ready'].includes(String(item.status).toLowerCase())))
const dispatched = computed(() => items.value.filter(item => ['dispatched', 'delivered'].includes(String(item.status).toLowerCase())))
const completed = computed(() => items.value.filter(item => String(item.status).toLowerCase() === 'completed'))

const pendingPayout = computed(() => items.value
  .filter(item => String(item.status).toLowerCase() !== 'completed')
  .reduce((sum, item) => sum + (Number(item.payout_amount) || 0), 0))
const paidOut = computed(() => completed.value.reduce((sum, item) => sum + (Number(item.payout_amount) || 0), 0))

const shopReady = computed(() => shop.hasShop)
// null = not checked yet, so the setup banner doesn't flash for live shops.
const rateCardConfirmed = ref<boolean | null>(null)
const setupNeeded = computed(() => !shopReady.value || rateCardConfirmed.value === false)
const setupHref = computed(() => (shopReady.value ? '/app/printer/rates' : '/app/printer/shop'))
const setupMessage = computed(() => (shopReady.value
  ? 'Finish your price list — you are not visible to managers until it is saved and confirmed.'
  : 'Open your shop to start receiving jobs. It takes about two minutes.'))

const groups = computed(() => [
  { name: 'Needs you', items: needs.value },
  { name: 'In production', items: inProduction.value },
  { name: 'Dispatched, waiting for the client', items: dispatched.value },
  { name: 'Completed', items: completed.value },
])

function viewOf(item: JobAssignment) {
  return buildJobView({ assignment: item as unknown as Record<string, unknown>, viewer: 'printer' })
}

function late(item: JobAssignment): boolean {
  return viewOf(item).late
}

function code(item: JobAssignment): string {
  return viewOf(item).code
}

function dueLabel(item: JobAssignment): string {
  const due = viewOf(item).dueAt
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
      <DesignStat label="In queue" :value="String(items.filter(item => String(item.status) !== 'completed').length)" />
      <DesignStat label="Needs you" :value="String(needs.length)" :amber="needs.length > 0" />
      <DesignStat label="Payouts pending" :value="formatKSh(pendingPayout)" />
      <DesignStat label="Paid out" :value="formatKSh(paidOut)" />
    </div>

    <p v-if="printerJobs.error" role="alert" class="mt-5 rounded-xl border border-red/30 bg-red-soft px-4 py-3 text-sm text-red">{{ printerJobs.error }}</p>
    <div v-if="printerJobs.loading && !items.length" class="mt-6 flex flex-col gap-3">
      <div v-for="i in 3" :key="i" class="h-24 animate-pulse rounded-2xl border border-line bg-card" />
    </div>

    <div v-else class="mt-8 flex flex-col gap-8">
      <section v-for="group in groups" :key="group.name" :aria-label="group.name">
        <DesignSectionLabel>{{ group.name }} · {{ group.items.length }}</DesignSectionLabel>
        <div class="mt-3 flex flex-col gap-3">
          <JobRow
            v-for="item in group.items"
            :key="item.id"
            :href="`/app/printer/jobs/${item.id}`"
            :title="item.title || 'Print job'"
            :code="code(item)"
            :counterpart="item.shop_name ? `${item.shop_name}` : 'Production job'"
            :sub-state="viewOf(item).statusLabel"
            :pill-kind="viewOf(item).completed ? 'gray' : late(item) ? 'red' : item.printer_action?.kind && item.printer_action.kind !== 'none' ? 'amber' : 'role'"
            :pill-icon="viewOf(item).completed ? 'check' : late(item) ? 'warn' : item.printer_action?.kind && item.printer_action.kind !== 'none' ? 'clock' : 'gauge'"
            :pill-label="viewOf(item).statusLabel"
            :due-label="dueLabel(item)"
            :amount="amount(item)"
            :needs-action="Boolean(item.printer_action?.kind && item.printer_action.kind !== 'none' && String(item.status) !== 'completed')"
            :completed="String(item.status).toLowerCase() === 'completed'"
            :late="late(item)"
          />
          <DesignEmptyNote v-if="!group.items.length">{{ group.name === 'Needs you' ? 'Floor is clear' : 'Nothing here.' }}</DesignEmptyNote>
        </div>
      </section>
    </div>
  </div>
</template>
