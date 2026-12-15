<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { Loader2, RefreshCw } from 'lucide-vue-next'
import PrintyLogo from '~/components/branding/PrintyLogo.vue'
import AccountMenu from '~/components/layout/AccountMenu.vue'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import DesignCard from '~/components/design/Card.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import { useAdminStore } from '~/stores/admin'
import { useAuthStore } from '~/stores/auth'
import { activeRoleLabel } from '~/shared/vocabulary'
import { formatKSh } from '~/utils/money'

definePageMeta({ layout: false, middleware: 'proto-role' })
useHead({ title: 'Admin desk' })

const admin = useAdminStore()
const auth = useAuthStore()
const roleLabel = computed(() => activeRoleLabel('super_admin'))
const displayName = computed(() => auth.user?.name || auth.user?.email?.split('@')[0] || 'Printy admin')
const reporting = computed(() => (admin.reporting ?? {}) as Record<string, any>)

const counts = computed(() => admin.counts)
const countCards = computed(() => [
  { label: 'Users', value: counts.value.users, hint: 'registered accounts' },
  { label: 'Shops', value: counts.value.shops, hint: 'print partners' },
  { label: 'Quote requests', value: counts.value.quote_requests, hint: 'buyer requests' },
  { label: 'Quotes', value: counts.value.quotes, hint: 'issued quotes' },
  { label: 'Managed jobs', value: counts.value.managed_jobs, hint: 'jobs on the line' },
  { label: 'Payments', value: counts.value.payments, hint: 'payment records' },
])

const moneyRows = computed(() => {
  const payments = reporting.value.payments ?? {}
  const custody = reporting.value.custody ?? {}
  const payouts = reporting.value.payouts ?? {}
  return [
    { label: 'Payments paid', value: formatKSh(payments.paid_amount ?? 0), hint: `${payments.paid ?? 0} of ${payments.total ?? 0} payments` },
    { label: 'Custody held', value: formatKSh(custody.held_amounts?.client_total ?? 0), hint: `${custody.held_jobs ?? 0} jobs held` },
    { label: 'Payouts released', value: formatKSh(payouts.released_amount ?? 0), hint: `${payouts.released ?? 0} of ${payouts.total ?? 0} payouts` },
    { label: 'Payouts failed', value: String(payouts.failed ?? 0), hint: 'need review' },
  ]
})

const reportingRows = computed(() => {
  const jobs = reporting.value.jobs ?? {}
  const managers = reporting.value.managers ?? {}
  const printers = reporting.value.printers ?? {}
  return [
    { label: 'Total jobs', value: jobs.total ?? 0, hint: 'all time' },
    { label: 'Active jobs', value: jobs.active ?? 0, hint: 'not completed' },
    { label: 'Completed jobs', value: jobs.completed ?? 0, hint: 'closed jobs' },
    { label: 'Open disputes', value: jobs.disputed ?? 0, hint: 'awaiting a decision' },
    { label: 'Managers pending', value: managers.pending ?? 0, hint: `${managers.total ?? 0} managers total` },
    { label: 'Shops pending', value: printers.pending ?? 0, hint: `${printers.total ?? 0} shops total` },
  ]
})

async function refresh() {
  await Promise.all([admin.fetchHome(), admin.fetchReporting()])
}

onMounted(() => {
  void refresh()
})
</script>

<template>
  <div class="paper-noise min-h-screen pb-16">
    <header class="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur">
      <div class="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
        <NuxtLink to="/app/admin" aria-label="Admin desk home" class="shrink-0">
          <PrintyLogo variant="logo" :height="28" />
        </NuxtLink>
        <strong class="truncate text-sm capitalize">{{ roleLabel }} desk</strong>
        <div class="ml-auto flex items-center gap-2">
          <DesignButton tone="outline" size="sm" :disabled="admin.loading" data-testid="admin-refresh" @click="refresh">
            <Loader2 v-if="admin.loading" class="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            <RefreshCw v-else class="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </DesignButton>
          <AccountMenu compact />
        </div>
      </div>
    </header>

    <main id="content" class="mx-auto max-w-6xl px-4 py-8">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <DesignSectionLabel>Admin desk</DesignSectionLabel>
          <h1 class="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Platform overview</h1>
          <p class="mt-2 max-w-2xl text-sm text-ink-2">
            Signed in as {{ displayName }}. Live counts from the admin dashboard API.
          </p>
        </div>
        <DesignButton tone="outline" size="sm" data-testid="admin-sign-out" @click="auth.logout()">Sign out</DesignButton>
      </div>

      <DesignAlert v-if="admin.error" kind="error" class="mt-5">{{ admin.error }}</DesignAlert>

      <section class="mt-8">
        <DesignSectionLabel>Network counts</DesignSectionLabel>
        <div class="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          <DesignCard v-for="card in countCards" :key="card.label" class="p-4">
            <p class="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink-3">{{ card.label }}</p>
            <p class="mt-2 font-mono text-2xl font-semibold tabular-nums text-ink">{{ card.value }}</p>
            <p class="mt-1 text-[11px] text-ink-3">{{ card.hint }}</p>
          </DesignCard>
        </div>
      </section>

      <section class="mt-8">
        <DesignSectionLabel>Money and payouts</DesignSectionLabel>
        <div class="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <DesignCard v-for="row in moneyRows" :key="row.label" class="p-4">
            <p class="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink-3">{{ row.label }}</p>
            <p class="mt-2 font-mono text-xl font-semibold tabular-nums text-ink">{{ row.value }}</p>
            <p class="mt-1 text-[11px] text-ink-3">{{ row.hint }}</p>
          </DesignCard>
        </div>
      </section>

      <section class="mt-8">
        <DesignSectionLabel>Jobs and verification</DesignSectionLabel>
        <div class="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          <DesignCard v-for="row in reportingRows" :key="row.label" class="p-4">
            <p class="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink-3">{{ row.label }}</p>
            <p class="mt-2 font-mono text-2xl font-semibold tabular-nums text-ink">{{ row.value }}</p>
            <p class="mt-1 text-[11px] text-ink-3">{{ row.hint }}</p>
          </DesignCard>
        </div>
      </section>
    </main>
  </div>
</template>
