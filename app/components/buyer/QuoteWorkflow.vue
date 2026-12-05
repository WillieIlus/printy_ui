<script setup lang="ts">
/**
 * Batch 2 — the buyer's "received quote" workflow on /app/buyer/orders/:id?type=request.
 *
 *   1. Artwork   upload a file or say the manager has it (QA BUG-005/023/024)
 *   2. Accept    disabled with a reason until allowed; a changed price must be
 *                acknowledged first (QA BUG-003)
 *   3. Approval  the manager approves the artwork; the buyer is told plainly
 *                that payment waits on the manager
 *   4. Pay       M-Pesa STK + receipt (QA BUG-004), in QuotePayPanel
 */
import { computed, ref } from 'vue'
import { Check, FileText, Upload } from 'lucide-vue-next'
import UiButton from '~/components/UiButton.vue'
import QuotePayPanel from '~/components/buyer/QuotePayPanel.vue'
import { useApi } from '~/composables/useApi'
import { getApiErrorMessage } from '~/shared/api'
import { API } from '~/shared/api-paths'
import {
  ARTWORK_ACCEPT,
  ARTWORK_BLOCK_CHANGES,
  ARTWORK_BLOCK_UPLOAD,
  ARTWORK_HINT,
  acceptGate,
  artworkFileError,
  buyerArtworkStatus,
  buyerQuoteStage,
} from '~/shared/quote-flow'
import type { ClientQuoteResponse, QuoteRequestSummary } from '~/shared/types'
import { useClientResponsesStore } from '~/stores/responses'
import { formatKSh } from '~/utils/money'

const props = defineProps<{
  request: QuoteRequestSummary
  response: ClientQuoteResponse | null
}>()
const emit = defineEmits<{ (event: 'updated'): void }>()

const { api } = useApi()
const responses = useClientResponsesStore()

const busy = ref<'' | 'ack' | 'accept' | 'upload' | 'claim'>('')
const error = ref('')
const notice = ref('')
const file = ref<File | null>(null)
const fileError = ref('')
const confirmAccept = ref(false)

const latest = computed(() => props.request.latest_response ?? null)
const stage = computed(() => buyerQuoteStage(props.request, props.response))
const gate = computed(() => acceptGate(props.request, props.response))
const artwork = computed(() => props.request.artwork ?? null)
const artworkStatus = computed(() => buyerArtworkStatus(artwork.value))
const responseId = computed(() => props.response?.id ?? latest.value?.id ?? null)
const total = computed(() => props.response?.price ?? latest.value?.total ?? null)
const sender = computed(() => latest.value?.created_by_name || props.request.assigned_manager?.display_name || 'Your manager')
const artworkOpen = computed(() => ['review', 'price_updated'].includes(stage.value))
const blockReason = computed(() => String(artwork.value?.payment_block_reason ?? ''))
const artworkDone = computed(() => blockReason.value !== ARTWORK_BLOCK_UPLOAD && blockReason.value !== ARTWORK_BLOCK_CHANGES)
const accepted = computed(() => stage.value === 'accepted' || stage.value === 'paid')

const steps = computed(() => [
  { key: 'artwork', label: 'Artwork', done: artworkDone.value },
  { key: 'accept', label: 'Accept', done: accepted.value },
  { key: 'approve', label: 'Manager approves artwork', done: !blockReason.value },
  { key: 'pay', label: 'Pay', done: stage.value === 'paid' },
])

function chooseFile(event: Event) {
  const input = event.target as HTMLInputElement
  const picked = input.files?.[0] ?? null
  const problem = artworkFileError(picked)
  fileError.value = problem
  file.value = problem ? null : picked
  if (problem) input.value = ''
}

async function run(kind: typeof busy.value, task: () => Promise<unknown>, success: string, fallback: string) {
  if (busy.value) return
  busy.value = kind
  error.value = ''
  notice.value = ''
  try {
    await task()
    notice.value = success
    emit('updated')
  } catch (caught) {
    error.value = getApiErrorMessage(caught, fallback)
  } finally {
    busy.value = ''
  }
}

function uploadArtwork() {
  const picked = file.value
  if (!picked) return
  return run('upload', async () => {
    const form = new FormData()
    form.append('file', picked)
    form.append('name', picked.name)
    await api(API.quoteRequests.attachments(props.request.id), { method: 'POST', body: form })
    file.value = null
  }, 'Artwork uploaded. Your manager will check it.', 'We could not upload that artwork.')
}

function claimWithManager() {
  return run('claim', () => api(API.quoteRequests.artwork(props.request.id), {
    method: 'POST',
    body: { state: 'with_manager', message: '' },
  }), 'Noted. Your manager will confirm they have the artwork.', 'We could not save that.')
}

function acknowledgePrice() {
  const id = responseId.value
  if (!id) return
  return run('ack', () => api(API.client.responseAcknowledge(id), { method: 'POST' }), 'Thanks. You can accept the new price now.', 'We could not record that.')
}

function accept() {
  const id = responseId.value
  if (!id || !gate.value.allowed) return
  return run('accept', async () => {
    await responses.accept({ id })
    confirmAccept.value = false
  }, 'Quote accepted.', 'We could not accept this quote.')
}
</script>

<template>
  <div class="flex flex-col gap-3" data-testid="quote-workflow" :data-stage="stage">
    <p v-if="latest && stage !== 'awaiting_quote'" class="text-sm text-ink-2" data-testid="quote-sender">
      <strong class="text-ink">{{ sender }}</strong> sent you this quote{{ latest.revision_number && latest.revision_number > 1 ? ` (revision ${latest.revision_number})` : '' }}.
    </p>

    <ol class="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Steps">
      <li
        v-for="(step, index) in steps"
        :key="step.key"
        class="flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold"
        :class="step.done ? 'border-delivered/30 bg-delivered-soft text-delivered' : 'border-line bg-paper-2/40 text-ink-2'"
      >
        <span class="grid h-5 w-5 shrink-0 place-items-center rounded-full border" :class="step.done ? 'border-delivered bg-delivered text-white' : 'border-line-strong'">
          <Check v-if="step.done" class="h-3 w-3" aria-hidden="true" /><template v-else>{{ index + 1 }}</template>
        </span>
        {{ step.label }}
      </li>
    </ol>

    <p v-if="error" role="alert" class="rounded-xl border border-red/30 bg-red-soft p-3 text-sm text-red">{{ error }}</p>
    <p v-if="notice" role="status" class="rounded-xl border border-delivered/30 bg-delivered-soft p-3 text-sm">{{ notice }}</p>

    <!-- Price updated after sending (law 2.3) -->
    <div v-if="stage === 'price_updated'" class="rounded-2xl border border-amber/40 bg-amber-soft p-4" data-testid="price-updated">
      <p class="font-bold">Your manager updated the price</p>
      <p class="mt-1 text-sm">
        <span class="tabular-nums line-through">{{ response?.price_updated_old_total != null ? formatKSh(response.price_updated_old_total) : '' }}</span>
        → <span class="font-bold tabular-nums">{{ formatKSh(response?.price_updated_new_total ?? total ?? 0) }}</span>
      </p>
      <p class="mt-1 text-sm text-ink-2">Confirm you have seen the new price before you accept.</p>
      <div class="mt-3"><UiButton tone="primary" :disabled="Boolean(busy)" data-testid="ack-price" @click="acknowledgePrice">{{ busy === 'ack' ? 'Saving…' : 'I have seen the new price' }}</UiButton></div>
    </div>

    <!-- Step 1: artwork -->
    <section v-if="stage !== 'awaiting_quote' && stage !== 'closed'" class="rounded-2xl border border-line bg-card p-4" data-testid="artwork-step">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Artwork</p>
        <span
          class="rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider"
          :class="artworkStatus.tone === 'ok' ? 'bg-delivered-soft text-delivered' : artworkStatus.tone === 'wait' ? 'bg-paper-2 text-ink-2' : 'bg-amber-soft text-amber'"
          data-testid="artwork-status"
        >{{ artworkStatus.label }}</span>
      </div>
      <p class="mt-2 text-sm text-ink-2">{{ artworkStatus.detail }}</p>
      <ul v-if="artwork?.files?.length" class="mt-2 flex flex-col gap-1 text-sm">
        <li v-for="item in artwork.files" :key="item.id" class="flex items-center gap-2"><FileText class="h-4 w-4 text-ink-3" aria-hidden="true" /><span class="truncate">{{ item.name }}</span></li>
      </ul>
      <div v-if="artworkOpen && artworkStatus.tone === 'action'" class="mt-3 flex flex-col gap-3">
        <input type="file" :accept="ARTWORK_ACCEPT" class="max-w-full text-sm" data-testid="quote-artwork-file" @change="chooseFile">
        <p class="text-xs text-ink-2">{{ ARTWORK_HINT }}</p>
        <p v-if="fileError" role="alert" class="text-xs font-semibold text-red">{{ fileError }}</p>
        <div class="flex flex-wrap gap-2">
          <UiButton tone="primary" :disabled="!file || Boolean(busy)" data-testid="quote-artwork-upload" @click="uploadArtwork"><Upload class="h-4 w-4" aria-hidden="true" /> {{ busy === 'upload' ? 'Uploading…' : 'Upload artwork' }}</UiButton>
          <UiButton v-if="artwork?.state !== 'with_manager'" tone="outline" :disabled="Boolean(busy)" data-testid="quote-artwork-claim" @click="claimWithManager">{{ busy === 'claim' ? 'Saving…' : 'My manager already has it' }}</UiButton>
        </div>
      </div>
    </section>

    <!-- Step 2: accept -->
    <section v-if="['review', 'price_updated', 'expired'].includes(stage)" class="rounded-2xl border border-line bg-card p-4" data-testid="accept-step">
      <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Accept</p>
      <p class="mt-1 text-sm">Accepting locks this price{{ latest?.human_ready_text ? ` and ${latest.human_ready_text.toLowerCase()}` : '' }}. You pay next.</p>
      <div v-if="!confirmAccept" class="mt-3">
        <UiButton tone="primary" :disabled="!gate.allowed || Boolean(busy)" data-testid="accept-quote" @click="confirmAccept = true">Accept {{ total != null ? formatKSh(total) : 'quote' }}</UiButton>
      </div>
      <div v-else class="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-role/30 bg-role-soft p-3">
        <p class="w-full text-sm font-semibold">Accept {{ total != null ? formatKSh(total) : 'this quote' }}? You cannot change the artwork after this.</p>
        <UiButton tone="primary" :disabled="!gate.allowed || Boolean(busy)" data-testid="confirm-accept" @click="accept">{{ busy === 'accept' ? 'Accepting…' : 'Yes, accept' }}</UiButton>
        <UiButton tone="ghost" :disabled="Boolean(busy)" @click="confirmAccept = false">Not yet</UiButton>
      </div>
      <p v-if="!gate.allowed" class="mt-2 text-sm font-semibold text-ink-2" data-testid="accept-reason">{{ gate.reason }}</p>
    </section>

    <!-- Steps 3–4: approval + pay -->
    <QuotePayPanel
      v-if="accepted"
      :request="request"
      :response="response"
      :total="total"
      @paid="emit('updated')"
    />

    <p v-if="stage === 'closed'" class="rounded-xl border border-line bg-paper-2 p-3 text-sm text-ink-2">This quote is closed.</p>
  </div>
</template>
