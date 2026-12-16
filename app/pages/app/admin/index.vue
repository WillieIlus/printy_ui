<script setup lang="ts">
import { computed, onMounted } from 'vue'
import AdminShell from '~/components/admin/Shell.vue'
import AdminMetricCard from '~/components/admin/MetricCard.vue'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import { useAdminStore } from '~/stores/admin'
import { useAuthStore } from '~/stores/auth'
import { formatKSh } from '~/utils/money'
import { ADMIN_LIST_PATHS } from '~/shared/admin'

definePageMeta({ layout: false, middleware: 'proto-role' })
useHead({ title: 'Admin desk' })

const admin = useAdminStore()
const auth = useAuthStore()
const displayName = computed(() => auth.user?.name || auth.user?.email?.split('@')[0] || 'Printy admin')
const reporting = computed(() => (admin.reporting ?? {}) as Record<string, any>)

const counts = computed(() => admin.counts)
const homeReady = computed(() => admin.countsLoaded)
const reportingReady = computed(() => admin.reportingLoaded)
const pendingValue = '—'

const countCards = computed(() => [
  { label: 'Users', value: homeReady.value ? counts.value.users : pendingValue, hint: 'registered accounts', to: ADMIN_LIST_PATHS.users },
  { label: 'Shops', value: homeReady.value ? counts.value.shops : pendingValue, hint: 'print partners', to: ADMIN_LIST_PATHS.shops },
  { label: 'Quote requests', value: homeReady.value ? counts.value.quote_requests : pendingValue, hint: 'buyer requests', to: ADMIN_LIST_PATHS['quote-requests'] },
  { label: 'Quotes', value: homeReady.value ? counts.value.quotes : pendingValue, hint: 'issued quotes', to: ADMIN_LIST_PATHS.quotes },
  { label: 'Managed jobs', value: homeReady.value ? counts.value.managed_jobs : pendingValue, hint: 'jobs on the line', to: ADMIN_LIST_PATHS.jobs },
  { label: 'Payments', value: homeReady.value ? counts.value.payments : pendingValue, hint: 'payment records', to: ADMIN_LIST_PATHS.payments },
])

const moneyRows = computed(() => {
  const payments = reporting.value.payments ?? {}
  const custody = reporting.value.custody ?? {}
  const payouts = reporting.value.payouts ?? {}
  const ready = reportingReady.value
  return [
    {
      label: 'Payments paid',
      value: ready ? formatKSh(payments.paid_amount ?? 0) : pendingValue,
      hint: ready ? `${payments.paid ?? 0} of ${payments.total ?? 0} payments` : 'loading…',
      to: `${ADMIN_LIST_PATHS.payments}?status=paid`,
    },
    {
      label: 'Custody held',
      value: ready ? formatKSh(custody.held_amounts?.client_total ?? 0) : pendingValue,
      hint: ready ? `${custody.held_jobs ?? 0} jobs held` : 'loading…',
      to: `${ADMIN_LIST_PATHS.custody}?status=held`,
    },
    {
      label: 'Payouts released',
      value: ready ? formatKSh(payouts.released_amount ?? 0) : pendingValue,
      hint: ready ? `${payouts.released ?? 0} of ${payouts.total ?? 0} payouts` : 'loading…',
      to: `${ADMIN_LIST_PATHS.payouts}?status=released`,
    },
    {
      label: 'Payouts failed',
      value: ready ? String(payouts.failed ?? 0) : pendingValue,
      hint: ready ? 'need review' : 'loading…',
      to: `${ADMIN_LIST_PATHS.payouts}?status=failed`,
    },
  ]
})

const reportingRows = computed(() => {
  const jobs = reporting.value.jobs ?? {}
  const managers = reporting.value.managers ?? {}
  const printers = reporting.value.printers ?? {}
  const ready = reportingReady.value
  return [
    { label: 'Total jobs', value: ready ? (jobs.total ?? 0) : pendingValue, hint: 'all time', to: ADMIN_LIST_PATHS.jobs },
    { label: 'Active jobs', value: ready ? (jobs.active ?? 0) : pendingValue, hint: 'not completed', to: `${ADMIN_LIST_PATHS.jobs}?status=active` },
    { label: 'Completed jobs', value: ready ? (jobs.completed ?? 0) : pendingValue, hint: 'closed jobs', to: `${ADMIN_LIST_PATHS.jobs}?status=completed` },
    { label: 'Open disputes', value: ready ? (jobs.disputed ?? 0) : pendingValue, hint: 'awaiting a decision', to: ADMIN_LIST_PATHS.disputes },
    { label: 'Managers pending', value: ready ? (managers.pending ?? 0) : pendingValue, hint: ready ? `${managers.total ?? 0} managers total` : 'loading…', to: `${ADMIN_LIST_PATHS.managers}?status=pending` },
    { label: 'Shops pending', value: ready ? (printers.pending ?? 0) : pendingValue, hint: ready ? `${printers.total ?? 0} shops total` : 'loading…', to: `${ADMIN_LIST_PATHS.printers}?status=pending` },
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
  <AdminShell :crumbs="[{ label: 'Admin desk' }]">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <DesignSectionLabel>Admin desk</DesignSectionLabel>
        <h1 class="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Platform overview</h1>
        <p class="mt-2 max-w-2xl text-sm text-ink-2">
          Signed in as {{ displayName }}. Live counts from the admin dashboard API. Open any card to browse its records.
        </p>
      </div>
      <DesignButton tone="outline" size="sm" data-testid="admin-sign-out" @click="auth.logout()">Sign out</DesignButton>
    </div>

    <DesignAlert v-if="admin.error" kind="error" class="mt-5">{{ admin.error }}</DesignAlert>

    <section class="mt-8">
      <DesignSectionLabel>Network counts</DesignSectionLabel>
      <div class="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <AdminMetricCard
          v-for="card in countCards"
          :key="card.label"
          :label="card.label"
          :value="card.value"
          :hint="card.hint"
          :to="card.to"
          :data-testid="`admin-card-${card.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`"
        />
      </div>
    </section>

    <section id="ledger" class="mt-8 scroll-mt-28">
      <span id="escrow" class="sr-only" aria-hidden="true" />
      <DesignSectionLabel>Money and payouts</DesignSectionLabel>
      <div class="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <AdminMetricCard
          v-for="row in moneyRows"
          :key="row.label"
          :label="row.label"
          :value="row.value"
          :hint="row.hint"
          :to="row.to"
          :data-testid="`admin-card-${row.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`"
        />
      </div>
    </section>

    <section class="mt-8">
      <DesignSectionLabel>Jobs and verification</DesignSectionLabel>
      <div class="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <AdminMetricCard
          v-for="row in reportingRows"
          :key="row.label"
          :label="row.label"
          :value="row.value"
          :hint="row.hint"
          :to="row.to"
          :data-testid="`admin-card-${row.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`"
        />
      </div>
    </section>
  </AdminShell>
</template>
