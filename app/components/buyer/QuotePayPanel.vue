<script setup lang="ts">
/**
 * Batch 2 item 2 (QA BUG-004): pay for an accepted quote with M-Pesa.
 *
 * The amount always comes from the server's pending payment (opened when the
 * buyer accepted); the client only supplies the phone. The Pay button stays
 * disabled with a visible reason until the law gate passes (accepted quote,
 * open payment, artwork approved by the manager, valid phone), and the store
 * refuses a second push while one is waiting for the PIN.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { CheckCircle2, Loader2, Receipt, Smartphone } from 'lucide-vue-next'
import UiButton from '~/components/UiButton.vue'
import { useAuthStore } from '~/stores/auth'
import { useMpesaStore } from '~/stores/mpesa'
import { normalizeMpesaPhone, payGate, paymentCopy } from '~/shared/quote-flow'
import type { BuyerRequestLike, BuyerResponseLike } from '~/shared/quote-flow'
import { formatKShTotal } from '~/utils/money'

const props = defineProps<{
  request: BuyerRequestLike & { id?: number; code?: string | null; request_reference?: string }
  response: (BuyerResponseLike & { id?: number }) | null
  total: number | string | null
}>()
const emit = defineEmits<{ (event: 'paid'): void }>()

const auth = useAuthStore()
const mpesa = useMpesaStore()
const phone = ref(auth.phone ? String(auth.phone) : '')
const touched = ref(false)

const paymentId = computed(() => props.response?.payment?.id ?? null)
const alreadyPaid = computed(() => String(props.response?.payment?.status || '').toLowerCase() === 'paid')
const gate = computed(() => payGate({ request: props.request, response: props.response, phone: phone.value, inFlight: mpesa.inFlight }))
const copy = computed(() => (mpesa.paymentId && mpesa.paymentId === paymentId.value) || mpesa.phase === 'error' ? paymentCopy(mpesa.phase, mpesa.errorMessage) : null)
const showReceipt = computed(() => mpesa.phase === 'paid' || alreadyPaid.value)
const displayPhone = computed(() => {
  const normalized = normalizeMpesaPhone(phone.value)
  return normalized ? `0${normalized.slice(3, 6)} ${normalized.slice(6, 9)} ${normalized.slice(9)}` : ''
})

const RESUMABLE = new Set(['paid', 'processing', 'initiated'])

onMounted(() => {
  // A push left over from another screen must not block this one.
  if (mpesa.paymentId !== paymentId.value) mpesa.reset()
  // After a reload: show the full receipt for a paid order, and keep watching
  // a prompt that is still waiting for the PIN instead of offering Pay again.
  const status = String(props.response?.payment?.status || '').toLowerCase()
  if (paymentId.value && mpesa.paymentId !== paymentId.value && RESUMABLE.has(status)) {
    mpesa.resume(paymentId.value).catch(() => {})
  }
})
onBeforeUnmount(() => mpesa.stop())

watch(() => mpesa.phase, (phase) => { if (phase === 'paid') emit('paid') })

async function pay() {
  touched.value = true
  if (!gate.value.allowed || !paymentId.value) return
  const normalized = normalizeMpesaPhone(phone.value)
  if (!normalized) return
  await mpesa.initiate(normalized, 0, { paymentId: paymentId.value })
  if (mpesa.phase === 'pending' || mpesa.phase === 'initiated') {
    mpesa.startTicker()
    mpesa.startPolling()
  }
}

async function checkAgain() {
  await mpesa.poll()
}

function when(value: string | null | undefined) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' })
}
</script>

<template>
  <section class="rounded-2xl border border-line bg-card p-4 md:p-5" data-testid="pay-panel" aria-labelledby="pay-heading">
    <div v-if="showReceipt" class="flex flex-col gap-3" data-testid="receipt">
      <p class="flex items-center gap-2 text-lg font-bold text-delivered"><CheckCircle2 class="h-5 w-5" aria-hidden="true" /> Payment received</p>
      <dl class="grid gap-2 rounded-xl border border-line bg-paper-2/40 p-4 text-sm">
        <div class="flex justify-between gap-3"><dt class="text-ink-2">Amount</dt><dd class="font-bold tabular-nums">{{ formatKShTotal(mpesa.amount || total || 0) }}</dd></div>
        <div v-if="mpesa.receipt" class="flex justify-between gap-3"><dt class="text-ink-2">M-Pesa receipt</dt><dd class="font-bold tracking-wide">{{ mpesa.receipt }}</dd></div>
        <div v-if="mpesa.confirmedAt" class="flex justify-between gap-3"><dt class="text-ink-2">Paid on</dt><dd>{{ when(mpesa.confirmedAt) }}</dd></div>
        <div class="flex justify-between gap-3"><dt class="text-ink-2">Order</dt><dd class="font-semibold tabular-nums">{{ request.code || request.request_reference }}</dd></div>
      </dl>
      <p class="flex items-start gap-2 text-sm text-ink-2"><Receipt class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> Printy holds the money in escrow until you confirm delivery. Keep the M-Pesa message as your proof of payment.</p>
      <div v-if="request.managed_job?.id"><UiButton :to="`/app/buyer/orders/${request.managed_job.id}`">Open the job card</UiButton></div>
    </div>

    <template v-else>
      <h2 id="pay-heading" class="text-lg font-bold">Pay {{ total != null ? formatKShTotal(total) : '' }} with M-Pesa</h2>
      <p class="mt-1 text-sm text-ink-2">We send a prompt to your phone. Printy holds the money in escrow until you confirm delivery.</p>

      <label class="mt-4 block">
        <span class="mb-1 block text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">M-Pesa phone</span>
        <input
          v-model="phone"
          type="tel"
          inputmode="tel"
          autocomplete="tel"
          placeholder="07XX XXX XXX"
          data-testid="pay-phone"
          :disabled="mpesa.inFlight"
          class="h-11 w-full rounded-xl border border-line bg-card px-4 text-sm outline-none focus:border-role"
          @blur="touched = true"
        >
      </label>

      <div class="mt-4 flex flex-wrap items-center gap-3">
        <UiButton tone="primary" :disabled="!gate.allowed" data-testid="pay-button" @click="pay">
          <Loader2 v-if="mpesa.inFlight" class="h-4 w-4 animate-spin" aria-hidden="true" />
          <Smartphone v-else class="h-4 w-4" aria-hidden="true" />
          {{ mpesa.phase === 'initiated' ? 'Sending prompt…' : mpesa.phase === 'pending' ? 'Waiting for your PIN…' : copy?.retry ? 'Try again' : 'Pay with M-Pesa' }}
        </UiButton>
        <UiButton v-if="mpesa.phase === 'timeout'" tone="outline" data-testid="pay-check-again" @click="checkAgain">Check again</UiButton>
      </div>
      <p v-if="!gate.allowed && (touched || !gate.reason.startsWith('Enter the M-Pesa'))" class="mt-2 text-sm font-semibold text-ink-2" data-testid="pay-reason" aria-live="polite">{{ gate.reason }}</p>

      <div
        v-if="copy"
        class="mt-4 rounded-xl border p-4 text-sm"
        :class="{
          'border-role/30 bg-role-soft': copy.tone === 'info',
          'border-amber/40 bg-amber-soft': copy.tone === 'warning',
          'border-red/30 bg-red-soft': copy.tone === 'error',
          'border-delivered/30 bg-delivered-soft': copy.tone === 'success',
        }"
        role="status"
        aria-live="polite"
        data-testid="pay-status"
        :data-phase="mpesa.phase"
      >
        <p class="font-bold">{{ copy.title }}</p>
        <p class="mt-1 text-ink-2">{{ copy.body }}</p>
        <p v-if="mpesa.inFlight && displayPhone" class="mt-1 text-xs text-ink-2">Prompt sent to {{ displayPhone }} · {{ mpesa.seconds }}s</p>
      </div>
    </template>
  </section>
</template>
