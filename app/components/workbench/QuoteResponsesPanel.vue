<template>
  <section class="mt-6">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2 font-mono2 text-[10px] uppercase tracking-[0.2em] text-[var(--sub)]">
        <HandCoins :size="12" style="color: var(--accent)" /> Quotes from your manager
      </div>
      <span v-if="visiblePending.length" class="rounded-full px-2.5 py-1 font-mono2 text-[9px] font-semibold uppercase tracking-[0.12em]" :style="{ background: 'color-mix(in srgb, var(--accent) 14%, transparent)', color: 'var(--accent)' }">
        {{ visiblePending.length }} awaiting you
      </span>
    </div>

    <DesignLoading
      v-if="store.loading && !hasVisibleResponses"
      variant="inline"
      label="Loading quotes…"
      class="mt-3"
    />

    <div v-else-if="hasVisibleResponses" class="mt-3 space-y-5">
      <div v-for="section in responseSections" :key="section.key" class="space-y-3">
        <div class="flex items-center gap-2">
          <h3 class="font-mono2 text-[10px] font-semibold uppercase tracking-[0.18em]" :style="{ color: section.muted ? 'var(--sub)' : 'var(--ink)' }">{{ section.label }}</h3>
          <span class="rounded-full px-2 py-[1px] font-mono2 text-[9px] font-semibold" :style="{ background: 'var(--panel2)', color: 'var(--sub)' }">{{ section.items.length }}</span>
        </div>
      <article
        v-for="response in section.items"
        :key="response.id"
        class="overflow-hidden rounded-2xl border transition"
        :class="[isMuted(response) ? 'opacity-60' : '', needsAttention(response) ? 'quote-next-step ring-2' : '']"
        :style="{ borderColor: 'var(--line)', background: 'var(--panel)' }"
      >
        <button
          class="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-left"
          :style="{ background: 'var(--panel2)' }"
          type="button"
          :aria-expanded="isExpanded(response.id)"
          @click="toggleExpanded(response.id)"
        >
          <div class="flex items-center gap-2">
            <span class="font-mono2 text-[10.5px] font-semibold uppercase tracking-[0.12em]">Quote #{{ response.id }}</span>
            <span v-if="response.holder" class="truncate text-[11.5px] font-semibold tracking-tight">{{ response.holder }}</span>
            <span class="rounded-full px-2 py-[2px] font-mono2 text-[8.5px] font-semibold uppercase tracking-[0.1em]" :style="statusStyle(response.status)">
              {{ statusLabel(response.status) }}
            </span>
            <span v-if="response.unread_count" class="inline-flex items-center gap-1 rounded-full px-2 py-[2px] font-mono2 text-[8.5px] font-semibold uppercase tracking-[0.1em]" style="color: var(--accent)">
              <Mail :size="9" /> {{ response.unread_count }} new
            </span>
          </div>
          <span class="flex items-center gap-3">
            <span v-if="response.price" class="font-disp text-[17px] font-bold" :style="{ color: 'var(--accent)' }">
              {{ offerPrice(response) }}
            </span>
            <ChevronDown :size="14" class="transition-transform" style="color: var(--sub)" :class="{ 'rotate-180': isExpanded(response.id) }" />
          </span>
        </button>

        <div v-if="isExpanded(response.id)" class="p-4">
          <div class="flex flex-wrap gap-4 font-mono2 text-[9.5px] uppercase tracking-[0.12em] text-[var(--sub)]">
            <span v-if="response.turnaround_days">Turnaround {{ response.turnaround_days }}d</span>
            <span v-else-if="response.turnaround_hours">Turnaround {{ response.turnaround_hours }}h</span>
            <span v-if="paymentLabel(response)" :style="paymentLabelStyle(response)">{{ paymentLabel(response) }}</span>
          </div>
          <p v-if="response.latest_message" class="mt-2 text-[12.5px] leading-relaxed text-[var(--sub)]">{{ response.latest_message }}</p>

          <ul v-if="response.spec_summary && response.spec_summary.length" class="mt-2 space-y-0.5">
            <li v-for="(row, i) in response.spec_summary" :key="i" class="text-[12px] leading-snug text-[var(--sub)]">{{ specLine(row) }}</li>
          </ul>

          <div v-if="response.per_piece != null || response.ready_text || deliveryLine(response) || response.holder" class="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono2 text-[10px] uppercase tracking-[0.12em] text-[var(--sub)]">
            <span v-if="response.per_piece != null">Per piece <span class="font-semibold text-[var(--ink)]">{{ offerAmount(response.per_piece) }}</span></span>
            <span v-if="response.ready_text">Ready <span class="font-semibold text-[var(--ink)]">{{ response.ready_text }}</span></span>
            <span v-if="deliveryLine(response)">Delivery <span class="font-semibold text-[var(--ink)]">{{ deliveryLine(response) }}</span></span>
            <span v-if="response.holder">Held by <span class="font-semibold text-[var(--ink)]">{{ response.holder }}</span></span>
          </div>

          <DesignAlert
            v-if="response.price_updated"
            tone="warning"
            title="Your manager changed the price"
            class="mt-3"
          >
            <div class="text-[12.5px] text-[var(--sub)]">
              <span v-if="response.price_updated_old_total" class="line-through">{{ offerAmount(response.price_updated_old_total) }}</span>
              <span v-if="response.price_updated_old_total"> → </span>
              <span class="font-semibold" :style="{ color: 'var(--accent)' }">{{ offerAmount(response.price_updated_new_total ?? response.price) }}</span>
            </div>
            <p data-test="price-revision-explainer" class="mt-2 text-[12px] leading-relaxed text-[var(--sub)]">
              This is the new total. Acknowledge it first; the Accept button unlocks after you do.
            </p>
            <button
              class="press-key mt-2 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 font-mono2 text-[10px] font-semibold uppercase tracking-[0.12em] disabled:opacity-60"
              :style="{ background: 'var(--accent)', color: 'var(--accentInk)' }"
              :disabled="store.actingId === response.id"
              @click="acknowledge(response)"
            >
              <CheckCheck :size="12" /> I acknowledge this price
            </button>
          </DesignAlert>

          <DesignAlert
            v-if="response.date_updated"
            tone="warning"
            title="Delivery date updated"
            class="mt-3"
          >
            <div class="text-[12.5px] text-[var(--sub)]">
              <span v-if="response.date_updated_old" class="line-through">{{ dateLabel(response.date_updated_old) }}</span>
              <span v-if="response.date_updated_old"> → </span>
              <span class="font-semibold" :style="{ color: 'var(--accent)' }">{{ dateLabel(response.date_updated_new ?? response.due_date) }}</span>
            </div>
            <button
              class="press-key mt-2 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 font-mono2 text-[10px] font-semibold uppercase tracking-[0.12em] disabled:opacity-60"
              :style="{ background: 'var(--accent)', color: 'var(--accentInk)' }"
              :disabled="store.actingId === response.id"
              @click="acknowledgeDate(response)"
            >
              <CheckCheck :size="12" /> I acknowledge this new date
            </button>
          </DesignAlert>

          <div v-if="canRespond(response)" class="mt-3 flex flex-wrap gap-2">
            <button class="press-key inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 font-mono2 text-[10.5px] font-semibold uppercase tracking-[0.12em] disabled:opacity-60" :style="{ background: 'var(--accent)', color: 'var(--accentInk)' }" :disabled="store.actingId === response.id || response.price_updated" @click="confirmAccept(response)">
              <CheckCheck :size="13" /> Accept
            </button>
            <button class="press-key inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 font-mono2 text-[10.5px] font-semibold uppercase tracking-[0.12em]" :style="{ borderColor: 'var(--line)' }" @click="openReply(response)">
              <MessageSquare :size="13" /> Ask a question
            </button>
            <button class="press-key inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 font-mono2 text-[10.5px] font-semibold uppercase tracking-[0.12em]" :style="{ borderColor: 'var(--line)', color: '#B4243F' }" @click="openReject(response)">
              <X :size="13" /> Decline
            </button>
            <p v-if="response.price_updated" data-test="accept-locked-note" class="basis-full text-[11.5px] leading-relaxed text-[var(--sub)]">
              Accept is locked until you acknowledge the new price above.
            </p>
          </div>

          <div v-else-if="response.status === 'accepted' && response.price" class="mt-3 flex flex-wrap items-center gap-2">
            <button
              class="press-key inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 font-mono2 text-[10.5px] font-semibold uppercase tracking-[0.12em] disabled:opacity-50"
              :style="paymentRetryable(response) ? { background: 'var(--accent)', color: 'var(--accentInk)' } : { background: 'var(--panel2)', color: 'var(--sub)' }"
              :disabled="!paymentRetryable(response)"
              @click="promptPayment(response)"
            >
              <Smartphone :size="13" /> {{ paymentButtonLabel(response) }}
            </button>
            <p v-if="paymentState(response) === 'pending' || paymentState(response) === 'processing'" data-test="waiting-for-mpesa" class="basis-full rounded-xl border border-amber/40 bg-amber-soft px-3 py-2 text-[11.5px] leading-relaxed text-amber">
              Waiting for M-Pesa confirmation. Keep this page open; we check automatically and update this quote when it lands.
            </p>
          </div>

          <!-- reply form -->
          <div v-if="replyFor === response.id" class="mt-3 rounded-xl border p-3" :style="{ borderColor: 'var(--line)' }">
            <ML>Your message</ML>
            <select v-model="replyType" class="mt-1.5 w-full rounded-lg border bg-transparent px-2.5 py-2 text-[12.5px]" :style="{ borderColor: 'var(--line)' }">
              <option value="client_question">Question</option>
              <option value="client_counter_offer">Counter quote</option>
              <option value="client_change_request">Change request</option>
              <option value="client_file_update">File update</option>
            </select>
            <textarea v-model="replyText" rows="3" class="mt-2 w-full rounded-lg border bg-transparent px-2.5 py-2 text-[12.5px]" :style="{ borderColor: 'var(--line)' }" placeholder="Type your message…" />
            <div class="mt-2 flex items-center gap-2">
              <button class="press-key rounded-xl px-4 py-2 font-mono2 text-[10px] font-semibold uppercase tracking-[0.12em] disabled:opacity-60" :style="{ background: 'var(--accent)', color: 'var(--accentInk)' }" :disabled="!replyText.trim() || store.actingId === response.id" @click="sendReply(response)">
                Send
              </button>
              <button class="font-mono2 text-[10px] uppercase tracking-[0.12em] text-[var(--sub)]" @click="replyFor = null">Cancel</button>
            </div>
          </div>

          <!-- reject form -->
          <div v-if="rejectFor === response.id" class="mt-3 rounded-xl border p-3" :style="{ borderColor: 'var(--line)' }">
            <ML>Why are you declining?</ML>
            <input v-model="rejectReason" class="mt-1.5 w-full rounded-lg border bg-transparent px-2.5 py-2 text-[12.5px]" :style="{ borderColor: 'var(--line)' }" placeholder="e.g. Budget too high" />
            <div class="mt-2 flex items-center gap-2">
              <button class="press-key rounded-xl px-4 py-2 font-mono2 text-[10px] font-semibold uppercase tracking-[0.12em] text-white disabled:opacity-60" style="background: #B4243F" :disabled="!rejectReason.trim() || store.actingId === response.id" @click="sendReject(response)">
                Decline quote
              </button>
              <button class="font-mono2 text-[10px] uppercase tracking-[0.12em] text-[var(--sub)]" @click="rejectFor = null">Cancel</button>
            </div>
          </div>

          <DesignAlert v-if="messageFor === response.id" tone="success" class="mt-2">
            {{ message }}
          </DesignAlert>
          <DesignAlert v-if="errorFor === response.id" tone="error" class="mt-2">
            {{ error }}
          </DesignAlert>
        </div>
      </article>
      </div>
    </div>

    <MpesaCheckout
      v-if="payFor"
      :open="!!payFor"
      :amount="payFor.price ? Number(payFor.price) : 0"
      :reference="`Quote #${payFor.id}`"
      :quote-id="payFor.id"
      :payment-id="payFor.payment?.id ?? null"
      :prefill-phone="payFor.payment?.payer_phone ?? null"
      @close="closePay"
      @paid="onPaid"
    />
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref, computed } from 'vue'
import { CheckCheck, ChevronDown, HandCoins, Mail, MessageSquare, Smartphone, X } from 'lucide-vue-next'
import DesignAlert from '~/components/design/ui/Alert.vue'
import DesignLoading from '~/components/design/ui/Loading.vue'
import { useClientResponsesStore } from '~/stores/responses'
import { getApiErrorMessage } from '~/shared/api'
import { FUNNEL_EVENTS, trackFunnel } from '~/shared/funnel'
import { isMuted, needsAttention, sectionsFromServer } from '~/shared/list-sections'
import type { ClientQuoteResponse, ClientReplyType } from '~/shared/types'
import MpesaCheckout from '~/components/workbench/MpesaCheckout.vue'

const store = useClientResponsesStore()

const props = withDefaults(defineProps<{
  /** Only show offers for this request (request-detail page). */
  requestId?: number | null
}>(), {
  requestId: null,
})

const visibleItems = computed(() =>
  props.requestId == null
    ? store.items
    : store.items.filter(item => item.request_id === props.requestId),
)
const visiblePending = computed(() =>
  props.requestId == null
    ? store.pending
    : store.pending.filter(item => item.request_id === props.requestId),
)
const hasVisibleResponses = computed(() => visibleItems.value.length > 0)
const responseSections = computed(() => sectionsFromServer(visibleItems.value))

const replyFor = ref<number | null>(null)
const rejectFor = ref<number | null>(null)
const messageFor = ref<number | null>(null)
const errorFor = ref<number | null>(null)
const replyText = ref('')
const replyType = ref<ClientReplyType>('client_question')
const rejectReason = ref('')
const message = ref('')
const error = ref('')
const payFor = ref<ClientQuoteResponse | null>(null)
const expanded = ref<number[]>([])

const STATUS_LABELS: Record<string, string> = {
  sent: 'Quote received',
  revised: 'Revised quote',
  modified: 'Updated quote',
  accepted: 'Accepted',
  rejected: 'Declined',
  expired: 'Expired',
}

const PAYMENT_LABELS: Record<string, string> = {
  pending: 'Waiting for M-Pesa',
  processing: 'Waiting for M-Pesa',
  paid: 'Payment confirmed',
  failed: 'Payment failed',
  cancelled: 'Payment cancelled',
  expired: 'Payment expired',
}

function statusLabel(status: string) {
  return STATUS_LABELS[status] ?? status
}

function statusStyle(status: string) {
  const accepted = status === 'accepted'
  return {
    background: accepted ? 'rgba(47,191,113,.14)' : 'color-mix(in srgb, var(--accent) 13%, transparent)',
    color: accepted ? '#1E8E52' : 'var(--accent)',
  }
}

function offerPrice(response: ClientQuoteResponse) {
  if (response.currency && response.currency !== 'KES') {
    return `${response.currency} ${Number(response.price).toLocaleString('en-KE', { maximumFractionDigits: 2 })}`
  }
  return formatKSh(response.price)
}

function offerAmount(value: string | number | null | undefined) {
  return formatKSh(value)
}

function specLine(row: { title: string; product_name: string; spec_text: string; quantity: number }) {
  return [row.title || row.product_name, row.spec_text, row.quantity ? `${row.quantity.toLocaleString()} pcs` : '']
    .filter(Boolean)
    .join(' · ')
}

function deliveryLine(response: ClientQuoteResponse) {
  if (!response.delivery) {
    return ''
  }
  return [response.delivery.preference, response.delivery.address].filter(Boolean).join(' · ')
}

function canRespond(response: ClientQuoteResponse) {
  return ['sent', 'revised', 'modified'].includes(response.status)
}

function canAccept(response: ClientQuoteResponse) {
  return canRespond(response) && !response.price_updated
}

async function acknowledge(response: ClientQuoteResponse) {
  resetForms()
  try {
    await store.acknowledge(response)
    messageFor.value = response.id
    message.value = 'Price update acknowledged.'
  } catch (e) {
    errorFor.value = response.id
    error.value = getApiErrorMessage(e, 'The price update could not be acknowledged.')
  }
}

async function acknowledgeDate(response: ClientQuoteResponse) {
  resetForms()
  try {
    await store.acknowledgeDate(response)
    messageFor.value = response.id
    message.value = 'Delivery date update acknowledged.'
  } catch (e) {
    errorFor.value = response.id
    error.value = getApiErrorMessage(e, 'The new delivery date could not be acknowledged.')
  }
}

function dateLabel(value: string | null | undefined) {
  if (!value) {
    return '—'
  }
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return value
  }
  return parsed.toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' })
}

function isExpanded(id: number) {
  return expanded.value.includes(id)
}

function toggleExpanded(id: number) {
  const idx = expanded.value.indexOf(id)
  if (idx >= 0) {
    expanded.value.splice(idx, 1)
  } else {
    expanded.value.push(id)
  }
}

function paymentState(response: ClientQuoteResponse) {
  if (!response.price) {
    return 'no_price'
  }
  if (!response.payment) {
    return 'unpaid'
  }
  return response.payment.status
}

function paymentLabel(response: ClientQuoteResponse) {
  if (response.status !== 'accepted') {
    return ''
  }
  return PAYMENT_LABELS[paymentState(response)] ?? ''
}

function paymentLabelStyle(response: ClientQuoteResponse) {
  const state = paymentState(response)
  if (state === 'paid') {
    return { color: '#1E8E52' }
  }
  if (state === 'failed' || state === 'cancelled' || state === 'expired') {
    return { color: '#B4243F' }
  }
  return { color: 'var(--accent)' }
}

function paymentRetryable(response: ClientQuoteResponse) {
  const state = paymentState(response)
  if (state === 'no_price' || state === 'paid') {
    return false
  }
  if (state === 'unpaid') {
    return true
  }
  return ['pending', 'processing', 'failed', 'cancelled', 'expired'].includes(state)
}

function paymentButtonLabel(response: ClientQuoteResponse) {
  const state = paymentState(response)
  if (state === 'unpaid') {
    return 'Pay now'
  }
  if (state === 'paid') {
    return 'Paid'
  }
  if (state === 'pending' || state === 'processing') {
    return 'Resume payment'
  }
  return 'Prompt M-Pesa again'
}

function promptPayment(response: ClientQuoteResponse) {
  resetForms()
  payFor.value = response
}

function resetForms() {
  replyFor.value = null
  rejectFor.value = null
  messageFor.value = null
  errorFor.value = null
  replyText.value = ''
  rejectReason.value = ''
  message.value = ''
  error.value = ''
}

function openReply(response: ClientQuoteResponse) {
  resetForms()
  replyFor.value = response.id
}

function openReject(response: ClientQuoteResponse) {
  resetForms()
  rejectFor.value = response.id
}

async function confirmAccept(response: ClientQuoteResponse) {
  resetForms()
  errorFor.value = null
  try {
    await store.accept(response)
    if (response.price) {
      payFor.value = response
    } else {
      messageFor.value = response.id
      message.value = 'Quote accepted.'
    }
  } catch (e) {
    errorFor.value = response.id
    error.value = getApiErrorMessage(e, 'This quote could not be accepted.')
  }
}

function closePay() {
  payFor.value = null
}

async function onPaid() {
  const paidId = payFor.value?.id
  closePay()
  trackFunnel(FUNNEL_EVENTS.QUOTE_PAID, { quote_id: paidId ?? null })
  if (paidId != null) {
    messageFor.value = paidId
    message.value = 'Payment confirmed — your job is now being prepared.'
    // Audit H3: a paid quote stops competing with work that is still pending.
    expanded.value = expanded.value.filter(id => id !== paidId)
  }
  await store.fetch()
}

async function sendReply(response: ClientQuoteResponse) {
  errorFor.value = null
  try {
    await store.reply(response, { message_type: replyType.value, message: replyText.value.trim() })
    replyFor.value = null
    replyText.value = ''
    messageFor.value = response.id
    message.value = 'Message sent.'
  } catch (e) {
    errorFor.value = response.id
    error.value = getApiErrorMessage(e, 'Your message could not be sent.')
  }
}

async function sendReject(response: ClientQuoteResponse) {
  errorFor.value = null
  try {
    await store.reject(response, rejectReason.value.trim())
    rejectFor.value = null
    rejectReason.value = ''
    messageFor.value = response.id
    message.value = 'Quote declined.'
  } catch (e) {
    errorFor.value = response.id
    error.value = getApiErrorMessage(e, 'This quote could not be declined.')
  }
}

onMounted(() => {
  store.fetch()
})
</script>

<style scoped>
/* A quote that needs the buyer is the next step, so it reads as one black card. */
.quote-next-step {
  background: var(--color-ink) !important;
  border-color: var(--color-ink) !important;
  color: var(--color-paper);
}
.quote-next-step > button {
  background: transparent !important;
  color: var(--color-paper);
}
.quote-next-step :deep([style*="var(--ink)"]) {
  color: var(--color-paper) !important;
}
.quote-next-step :deep([style*="var(--sub)"]) {
  color: color-mix(in srgb, var(--color-paper) 68%, transparent) !important;
}
.quote-next-step :deep(.text-\[var\(--ink\)\]) {
  color: var(--color-paper) !important;
}
.quote-next-step :deep(.text-\[var\(--sub\)\]) {
  color: color-mix(in srgb, var(--color-paper) 68%, transparent) !important;
}
.quote-next-step :deep(button[style*="border-color: var(--line)"]) {
  border-color: color-mix(in srgb, var(--color-paper) 30%, transparent) !important;
  color: var(--color-paper) !important;
}
</style>
