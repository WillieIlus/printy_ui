<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import DesignCard from '~/components/design/Card.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import { useApi } from '~/composables/useApi'
import { getApiErrorMessage } from '~/shared/api'
import { API } from '~/shared/api-paths'
import {
  disbursedLabel,
  disbursementLabel,
  payoutLines,
  settlementAvailable,
  splitLines,
  type SettlementPayload,
} from '~/shared/settlement'
import { formatKSh } from '~/utils/money'

/**
 * Batch 3 item 7: read-only payout and settlement after completion.
 * Everything shown is copied from GET /managed-jobs/<id>/settlement/ (and,
 * for the manager, the job detail's financial split). No edits, no maths.
 */
const props = withDefaults(defineProps<{
  jobId: number
  completed: boolean
  /** Manager only: the job detail's financial split (server values). */
  split?: Record<string, unknown> | null
  /** Shown before completion, when there is no settlement yet. */
  pendingText?: string
  /** Batch 4 item 5: render as a section inside the one job card. */
  inset?: boolean
}>(), {
  split: null,
  inset: false,
  pendingText: 'Your payout appears here once the client confirms they received the job.',
})

const { api } = useApi()
const payload = ref<SettlementPayload | null>(null)
const loading = ref(false)
const error = ref('')

const available = computed(() => settlementAvailable(payload.value))
const lines = computed(() => payoutLines(payload.value))
const split = computed(() => splitLines(props.split))
const disbursed = computed(() => disbursedLabel(payload.value))
const disbursement = computed(() => disbursementLabel(payload.value))

let loadedFor = ''

async function load() {
  if (!props.completed || !props.jobId) return
  // One request per job: parent re-renders must not refetch.
  const key = String(props.jobId)
  if (loadedFor === key) return
  loadedFor = key
  loading.value = true
  error.value = ''
  try {
    payload.value = await api<SettlementPayload>(API.managedJobs.settlement(props.jobId))
  } catch (caught) {
    error.value = getApiErrorMessage(caught, "We couldn't load the payout status.")
    loadedFor = ''
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch([() => props.jobId, () => props.completed], load)
</script>

<template>
  <component :is="inset ? 'section' : DesignCard" class="p-5" :class="inset && 'rounded-2xl border border-line'" data-testid="payout-card">
    <DesignSectionLabel>Payout and settlement</DesignSectionLabel>

    <p v-if="!completed" class="mt-2 text-sm text-ink-2" data-testid="payout-pending">{{ pendingText }}</p>
    <div v-else-if="loading" class="mt-3 h-16 animate-pulse rounded-xl bg-paper-2" />
    <p v-else-if="error" class="mt-2 text-sm font-semibold text-red" role="alert">{{ error }}</p>
    <template v-else-if="available && payload">
      <p class="mt-2 text-lg font-bold" data-testid="payout-status">{{ payload.payout_status_label || payload.payout_status }}</p>
      <dl class="mt-3 grid gap-2 text-sm">
        <div v-for="line in lines" :key="line.key" class="flex justify-between gap-3" :data-testid="`payout-${line.key}`">
          <dt class="text-ink-2">{{ line.label }}</dt>
          <dd class="font-semibold tabular-nums">{{ line.money ? formatKSh(line.value) : line.value }}</dd>
        </div>
        <div v-if="disbursed" class="flex justify-between gap-3">
          <dt class="text-ink-2">Paid out</dt>
          <dd class="font-semibold" data-testid="payout-disbursed">{{ disbursed }}</dd>
        </div>
        <div v-if="disbursement" class="flex justify-between gap-3">
          <dt class="text-ink-2">How you are paid</dt>
          <dd class="font-semibold">{{ disbursement }}</dd>
        </div>
      </dl>
      <p v-if="payload.message" class="mt-3 rounded-xl bg-paper-2 px-3 py-2 text-xs text-ink-2" data-testid="payout-message">{{ payload.message }}</p>
    </template>
    <p v-else class="mt-2 text-sm text-ink-2">No payout recorded for this job.</p>

    <template v-if="split.length">
      <p class="mt-4 text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Settlement split</p>
      <dl class="mt-2 grid gap-2 text-sm sm:grid-cols-2" data-testid="settlement-split">
        <div v-for="line in split" :key="line.key" class="flex justify-between gap-3">
          <dt class="text-ink-2">{{ line.label }}</dt>
          <dd class="font-semibold tabular-nums">{{ formatKSh(line.value) }}</dd>
        </div>
      </dl>
    </template>
  </component>
</template>
