<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Check, Copy } from 'lucide-vue-next'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import DesignCard from '~/components/design/Card.vue'
import DesignEmptyNote from '~/components/design/EmptyNote.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import DesignStatusPill from '~/components/design/StatusPill.vue'
import JobRow from '~/components/job/JobRow.vue'
import { partnerClientKey } from '~/utils/partner-clients'
import { useManagerStore } from '~/stores/manager'
import { formatKSh } from '~/utils/money'

definePageMeta({ layout: 'manager', middleware: 'proto-role' })
useHead({ title: 'Client' })

const route = useRoute()
const manager = useManagerStore()
const loading = ref(true)
const copied = ref(false)

const slug = computed(() => {
  const raw = route.params.slug
  return String(Array.isArray(raw) ? raw[0] : raw ?? '')
})

/**
 * TODO: there is no per-client detail endpoint in the active API. The clients
 * list is the source of truth, so this page loads the list and matches the same
 * shared key the list uses. If a detail endpoint is added, fetch it here.
 */
const client = computed(() => manager.clients.find((row, index) => partnerClientKey(row, index) === slug.value) ?? null)

const clientJobs = computed(() => {
  const row = client.value
  if (!row) return []
  return manager.jobs.filter(job => (job.client_name || '') === row.name)
})

const clientQuotes = computed(() => {
  const row = client.value
  if (!row) return []
  return manager.quotes.filter(quote =>
    (row.client_id !== null && row.client_id !== undefined && quote.on_behalf_of_user_id === row.client_id)
    || (quote.client_name || quote.customer_name || '') === row.name,
  )
})

const claimUrl = computed(() => client.value?.claim_url || '')

async function copyLink() {
  if (!claimUrl.value) return
  try {
    await navigator.clipboard.writeText(claimUrl.value)
    copied.value = true
    setTimeout(() => { copied.value = false }, 2000)
  } catch { /* clipboard unavailable */ }
}

function whatsappLink(): string {
  const row = client.value
  if (!row?.phone || !claimUrl.value) return ''
  const digits = row.phone.replace(/\D/g, '').replace(/^0/, '254')
  return `https://wa.me/${digits}?text=${encodeURIComponent(`Open your job: ${claimUrl.value}`)}`
}

function dateLabel(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-KE', { day: 'numeric', month: 'short' })
}

function jobAmount(pricing: Record<string, unknown> | null): string {
  const total = pricing?.client_total
  return typeof total === 'string' && total ? formatKSh(total) : '—'
}

function quoteAmount(total: string | null | undefined): string {
  return total ? formatKSh(total) : '—'
}

onMounted(async () => {
  loading.value = true
  try {
    await Promise.all([manager.fetchClients(), manager.fetchJobs(), manager.fetchQuotes()])
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div>
    <NuxtLink to="/app/manager/clients" class="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-[0.18em] text-ink-2 hover:text-role">← Back to clients</NuxtLink>

    <div v-if="loading && !manager.clients.length" class="mt-5 h-40 animate-pulse rounded-3xl border border-line bg-card" />
    <DesignAlert v-else-if="!client" kind="error" class="mt-5">Client not found in your client list.</DesignAlert>

    <template v-else>
      <DesignSectionLabel class="mt-4">Manager desk · Clients</DesignSectionLabel>
      <h1 class="mt-1 text-3xl font-bold tracking-tight">{{ client.name }}</h1>

      <DesignCard class="mt-6 p-6">
        <dl class="grid gap-4 sm:grid-cols-2">
          <div>
            <dt class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Phone</dt>
            <dd class="mt-1 font-semibold">{{ client.phone || '—' }}</dd>
          </div>
          <div>
            <dt class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Email</dt>
            <dd class="mt-1 font-semibold">{{ client.email || 'No email' }}</dd>
          </div>
          <div>
            <dt class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Source</dt>
            <dd class="mt-1"><DesignStatusPill :kind="client.is_offline ? 'amber' : 'gray'">{{ client.is_offline ? 'Added by you · no Printy fee' : 'Printy client' }}</DesignStatusPill></dd>
          </div>
          <div>
            <dt class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Status</dt>
            <dd class="mt-1 font-semibold">{{ client.status || (client.is_phone_verified ? 'Phone verified' : 'Invite not claimed') }}</dd>
          </div>
        </dl>
      </DesignCard>

      <DesignCard class="mt-4 p-6">
        <DesignSectionLabel>Client link</DesignSectionLabel>
        <p class="mt-2 text-sm text-ink-2">
          {{ claimUrl ? 'Share this link so the client can open their job.' : 'No client link is available for this client yet.' }}
        </p>
        <div v-if="claimUrl" class="mt-3 flex flex-wrap gap-2">
          <DesignButton tone="primary" size="sm" @click="copyLink">
            <Check v-if="copied" class="h-4 w-4" aria-hidden="true" /><Copy v-else class="h-4 w-4" aria-hidden="true" />
            {{ copied ? 'Copied' : 'Copy link' }}
          </DesignButton>
          <DesignButton v-if="whatsappLink()" :href="whatsappLink()" target="_blank" rel="noopener noreferrer" tone="outline" size="sm">Send via WhatsApp</DesignButton>
          <!-- TODO: no client-invite revoke endpoint exists in the active API. -->
          <DesignButton tone="ghost" size="sm" disabled reason="Revoking a client invite needs a dedicated endpoint that does not exist yet.">Revoke</DesignButton>
        </div>
        <p v-else class="mt-3 text-xs text-ink-2">The claim link appears when the server issues one for this client.</p>
      </DesignCard>

      <div class="mt-8">
        <DesignSectionLabel>Quotes · {{ clientQuotes.length }}</DesignSectionLabel>
        <div class="mt-3 flex flex-col gap-3">
          <JobRow
            v-for="quote in clientQuotes"
            :key="`quote-${quote.id}`"
            :href="`/app/manager/quotes/${quote.id}`"
            :title="quote.product || 'Print job'"
            :code="quote.code || quote.quote_request_reference || quote.reference"
            :counterpart="`Client ${client.name}`"
            :sub-state="quote.status_label || quote.status"
            pill-kind="role"
            pill-icon="gauge"
            :pill-label="quote.status_label || quote.status"
            :due-label="`Updated ${dateLabel(quote.updated_at)}`"
            :amount="quoteAmount(quote.client_total)"
          />
          <DesignEmptyNote v-if="!clientQuotes.length">No quotes for this client yet.</DesignEmptyNote>
        </div>
      </div>

      <div class="mt-8">
        <DesignSectionLabel>Jobs · {{ clientJobs.length }}</DesignSectionLabel>
        <div class="mt-3 flex flex-col gap-3">
          <JobRow
            v-for="job in clientJobs"
            :key="`job-${job.id}`"
            :href="`/app/manager/jobs/${job.id}`"
            :title="job.title || 'Print job'"
            :code="job.code || job.job_reference || job.reference"
            :counterpart="`Client ${client.name}${job.assigned_shop_name ? ` · ${job.assigned_shop_name}` : ''}`"
            :sub-state="job.next_step?.stage_label || job.status"
            pill-kind="role"
            pill-icon="gauge"
            :pill-label="job.next_step?.stage_label || job.status"
            :due-label="`Updated ${dateLabel(job.updated_at)}`"
            :amount="jobAmount(job.pricing)"
          />
          <DesignEmptyNote v-if="!clientJobs.length">No jobs for this client yet.</DesignEmptyNote>
        </div>
      </div>
    </template>
  </div>
</template>
