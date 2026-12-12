<script setup lang="ts">
/**
 * Manager calculator -> "Send to your client". The client pays the speed card
 * price plus the manager's markup. The server prices the speed, applies the
 * markup, emails the client through Printy and returns the link; this sheet only
 * collects the details and shows the result.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Check, Copy, Loader2, MessageCircle, Send } from 'lucide-vue-next'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import DesignChip from '~/components/design/Chip.vue'
import { getApiErrorMessage } from '~/shared/api'
import { buildPublicPreviewPayload } from '~/shared/calculator-spec'
import { speedPriceOptions, speedTierLabel } from '~/shared/calculator-speed-pricing'
import {
  normalizeKenyanPhone,
  sheetClientTotal,
  sheetMarkupAmount,
  validateSheetDetails,
  whatsappShareUrl,
} from '~/shared/manager-calculator-send'
import { useCalculatorStore } from '~/stores/calculator'
import { useManagerStore } from '~/stores/manager'
import { formatKSh, formatKShTotal } from '~/utils/money'

interface SpeedTerms {
  speed_tier: string
  label: string
  speed_card_price: string
  ready_by: string
}

interface SentQuote {
  id?: number
  link?: string
  share_message?: string
  client_name?: string
  client_price?: string | number
  client_phone?: string
  client_email?: string
}

const calculator = useCalculatorStore()
const manager = useManagerStore()

const open = ref(false)
const terms = ref<SpeedTerms | null>(null)
const termsLoading = ref(false)
const termsError = ref('')
const markupMode = ref<'percent' | 'fixed'>('percent')
const markupValue = ref('0')
const clientName = ref('')
const clientEmail = ref('')
const clientPhone = ref('')
const readyBy = ref('')
const note = ref('')
const busy = ref(false)
const submitError = ref('')
const limitReached = ref(false)
const fieldErrors = ref<Record<string, string>>({})
const sent = ref<SentQuote | null>(null)
const copied = ref(false)

const labelClass = 'mb-1 block text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2'
const inputClass = 'h-11 w-full rounded-xl border border-line bg-card px-3 text-base outline-none focus:border-role'

const selectedSpeed = computed(() => calculator.spec?.speed_tier ?? 'standard')
const calculatorPrice = computed<number | null>(() => {
  const option = speedPriceOptions(
    calculator.preview,
    calculator.previewSpec?.speed_tier ?? selectedSpeed.value,
    calculator.config?.speed_tiers ?? [],
  ).find(item => item.key === selectedSpeed.value)
  return option?.range ? Math.round(option.range.max) : null
})
/** The server's speed card price once loaded: that is the number saved on the quote. */
const speedPrice = computed<number | null>(() => {
  const fromServer = Number(terms.value?.speed_card_price)
  return Number.isFinite(fromServer) && fromServer > 0 ? Math.round(fromServer) : calculatorPrice.value
})
const speedLabel = computed(() => speedTierLabel(terms.value?.label
  || calculator.config?.speed_tiers?.find(tier => tier.key === selectedSpeed.value)?.label
  || selectedSpeed.value))
const markupAmount = computed(() => (speedPrice.value === null
  ? 0
  : sheetMarkupAmount(speedPrice.value, markupMode.value, Number(markupValue.value || 0))))
const clientTotal = computed(() => (speedPrice.value === null ? null : sheetClientTotal(speedPrice.value, markupAmount.value)))
const canOpen = computed(() => calculator.canPrice && calculatorPrice.value !== null)
const canSubmit = computed(() => !busy.value && !termsLoading.value && terms.value !== null && speedPrice.value !== null)
const emailSent = computed(() => Boolean(sent.value?.client_email))
const whatsappHref = computed(() => (sent.value?.share_message
  ? whatsappShareUrl(sent.value.client_phone || '', sent.value.share_message)
  : ''))

function toLocalInput(iso: unknown): string {
  const date = new Date(String(iso || ''))
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function resetForm() {
  markupMode.value = 'percent'
  markupValue.value = '0'
  clientName.value = ''
  clientEmail.value = ''
  clientPhone.value = ''
  note.value = ''
  fieldErrors.value = {}
  submitError.value = ''
  limitReached.value = false
  sent.value = null
  copied.value = false
}

async function loadTerms() {
  if (!calculator.spec) return
  termsLoading.value = true
  termsError.value = ''
  try {
    const payload = await manager.fetchSpeedOption({
      calculator_inputs_snapshot: buildPublicPreviewPayload(calculator.spec) ?? {},
      speed_tier: selectedSpeed.value,
    })
    terms.value = payload as unknown as SpeedTerms
    readyBy.value = toLocalInput(terms.value.ready_by)
  } catch (caught) {
    terms.value = null
    termsError.value = getApiErrorMessage(caught, 'This speed is not available for your client right now. Pick another speed.')
  } finally {
    termsLoading.value = false
  }
}

async function openSheet() {
  if (!canOpen.value) return
  terms.value = null
  open.value = true
  await loadTerms()
}

function close() {
  open.value = false
  if (sent.value) resetForm()
}

async function submit() {
  if (!canSubmit.value || speedPrice.value === null) return
  submitError.value = ''
  limitReached.value = false
  fieldErrors.value = validateSheetDetails({
    name: clientName.value,
    email: clientEmail.value,
    phone: clientPhone.value,
    readyBy: readyBy.value,
    markupValue: markupValue.value,
    markupMode: markupMode.value,
  })
  if (Object.keys(fieldErrors.value).length) return
  const phone = normalizeKenyanPhone(clientPhone.value) ?? ''
  const email = clientEmail.value.trim().toLowerCase()
  const markup = Number(markupValue.value || 0)
  busy.value = true
  try {
    const created = await manager.createCalculatorQuote({
      calculator_inputs_snapshot: buildPublicPreviewPayload(calculator.spec) ?? {},
      speed_tier: selectedSpeed.value,
      expected_price: speedPrice.value,
      ...(markupMode.value === 'percent'
        ? { markup_pct: String(markup) }
        : { markup_amount: String(Math.round(markup)) }),
      client_name: clientName.value.trim(),
      ...(email ? { client_email: email } : {}),
      ...(phone ? { client_phone: phone } : {}),
      ready_by: new Date(readyBy.value).toISOString(),
      note: note.value.trim(),
      send_now: true,
    }) as SentQuote
    sent.value = created
    void manager.fetchCalculatorQuotes()
    void manager.fetchClients()
  } catch (caught) {
    const statusCode = (caught as { statusCode?: number })?.statusCode
    if (statusCode === 429) {
      limitReached.value = true
    } else if (statusCode === 409) {
      submitError.value = 'The price for this speed just changed. Check the new price, then send again.'
      void calculator.refreshPreview().catch(() => {})
      void loadTerms()
    } else {
      submitError.value = manager.error || 'We couldn\'t send that quote. Try again.'
    }
  } finally {
    busy.value = false
  }
}

async function copyLink() {
  const link = sent.value?.link || ''
  if (!link) return
  try {
    await navigator.clipboard.writeText(link)
    copied.value = true
    setTimeout(() => { copied.value = false }, 2000)
  } catch {
    submitError.value = 'Copy failed. Long-press the link to copy it.'
  }
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) close()
}
onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div>
    <DesignButton
      tone="primary"
      size="md"
      data-testid="send-to-client-open"
      :disabled="!canOpen"
      :reason="canOpen ? '' : 'Price the job first, then send it to your client.'"
      @click="openSheet"
    >
      <Send class="h-4 w-4" aria-hidden="true" /> Send to your client
    </DesignButton>

    <Teleport to="body">
      <div
        v-if="open"
        class="fixed inset-0 z-[80]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="send-to-client-title"
        data-testid="send-sheet"
      >
        <button type="button" class="absolute inset-0 bg-ink/50" aria-label="Close" @click="close" />
        <div class="absolute inset-x-0 bottom-0 max-h-[92vh] overflow-y-auto rounded-t-3xl bg-card p-5 shadow-card sm:left-1/2 sm:top-1/2 sm:bottom-auto sm:w-[min(560px,92vw)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl sm:p-6">
          <div class="mx-auto mb-4 h-1.5 w-12 rounded-full bg-line-strong sm:hidden" aria-hidden="true" />
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="eyebrow">Your client</p>
              <h2 id="send-to-client-title" class="mt-1 text-xl font-bold">{{ sent ? 'Quote sent' : 'Send to your client' }}</h2>
            </div>
            <DesignButton tone="ghost" size="sm" type="button" data-testid="send-sheet-close" @click="close">Close</DesignButton>
          </div>

          <form v-if="!sent" class="mt-5 flex flex-col gap-4" data-testid="send-sheet-form" novalidate @submit.prevent="submit">
            <div class="rounded-xl border border-line bg-paper-2/60 p-3" data-testid="send-sheet-speed">
              <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Speed</p>
              <p class="mt-1 font-bold">
                {{ speedLabel }}
                <span class="font-normal text-ink-2">· {{ speedPrice !== null ? formatKSh(speedPrice) : '—' }} before your earnings</span>
              </p>
              <p v-if="termsLoading" class="mt-1 text-xs text-ink-2">Checking this speed…</p>
              <p v-else-if="termsError" role="alert" class="mt-1 text-xs font-semibold text-red" data-testid="send-sheet-terms-error">{{ termsError }}</p>
            </div>

            <label class="block">
              <span :class="labelClass">Client name</span>
              <input v-model="clientName" :class="inputClass" autocomplete="name" placeholder="e.g. Zawadi Mwangi" data-testid="send-sheet-name">
              <span v-if="fieldErrors.name" class="mt-1 block text-xs font-semibold text-red">{{ fieldErrors.name }}</span>
            </label>

            <div class="grid gap-4 sm:grid-cols-2">
              <label class="block">
                <span :class="labelClass">Client email</span>
                <input v-model="clientEmail" type="email" inputmode="email" autocomplete="email" :class="inputClass" placeholder="zawadi@example.com" data-testid="send-sheet-email">
                <span v-if="fieldErrors.email" class="mt-1 block text-xs font-semibold text-red">{{ fieldErrors.email }}</span>
              </label>
              <label class="block">
                <span :class="labelClass">Client phone (optional)</span>
                <input v-model="clientPhone" type="tel" inputmode="tel" autocomplete="tel" :class="inputClass" placeholder="07XX XXX XXX" data-testid="send-sheet-phone">
                <span v-if="fieldErrors.phone" class="mt-1 block text-xs font-semibold text-red">{{ fieldErrors.phone }}</span>
              </label>
            </div>

            <div>
              <span :class="labelClass">Your earnings</span>
              <div class="flex flex-wrap items-center gap-2">
                <DesignChip :selected="markupMode === 'percent'" @click="markupMode = 'percent'">% of speed price</DesignChip>
                <DesignChip :selected="markupMode === 'fixed'" @click="markupMode = 'fixed'">KSh amount</DesignChip>
              </div>
              <div class="mt-2 flex items-center gap-2">
                <input
                  v-model="markupValue"
                  type="number"
                  inputmode="decimal"
                  min="0"
                  step="any"
                  :class="`${inputClass} w-32`"
                  :aria-label="markupMode === 'percent' ? 'Earnings percent' : 'Earnings in KSh'"
                  data-testid="send-sheet-markup"
                >
                <span class="text-sm font-bold">{{ markupMode === 'percent' ? '%' : 'KSh' }}</span>
              </div>
              <span v-if="fieldErrors.markup" class="mt-1 block text-xs font-semibold text-red">{{ fieldErrors.markup }}</span>
            </div>

            <label class="block">
              <span :class="labelClass">Ready by</span>
              <input v-model="readyBy" type="datetime-local" :class="inputClass" data-testid="send-sheet-ready-by">
              <span v-if="fieldErrors.readyBy" class="mt-1 block text-xs font-semibold text-red">{{ fieldErrors.readyBy }}</span>
            </label>

            <label class="block">
              <span :class="labelClass">Note (optional)</span>
              <textarea v-model="note" rows="2" :class="`${inputClass} h-auto py-2`" placeholder="Anything the client should know" data-testid="send-sheet-note" />
            </label>

            <div class="rounded-2xl border border-role/30 bg-role-soft p-4" data-testid="send-sheet-total">
              <p class="text-lg font-bold tabular-nums" aria-live="polite" data-testid="send-sheet-pays">
                Your client pays: {{ clientTotal !== null ? formatKShTotal(clientTotal) : '—' }}
              </p>
              <p class="mt-1 text-xs text-ink-2">
                Speed price {{ speedPrice !== null ? formatKSh(speedPrice) : '—' }} + your earnings {{ formatKSh(markupAmount) }}. No Printy service fee on clients you add.
              </p>
            </div>

            <DesignAlert v-if="limitReached" kind="warning" data-testid="send-sheet-limit">
              You've reached today's sending limit. New quotes can be sent tomorrow.
            </DesignAlert>
            <DesignAlert v-else-if="submitError" kind="error" data-testid="send-sheet-error">{{ submitError }}</DesignAlert>

            <div class="flex flex-wrap items-center gap-3">
              <DesignButton tone="primary" size="lg" type="submit" :disabled="!canSubmit" data-testid="send-sheet-submit">
                <Loader2 v-if="busy" class="h-4 w-4 animate-spin" aria-hidden="true" />
                {{ busy ? 'Sending…' : 'Create quote and send' }}
              </DesignButton>
              <DesignButton tone="outline" size="lg" type="button" @click="close">Cancel</DesignButton>
            </div>
          </form>

          <div v-else-if="sent" class="mt-5 flex flex-col gap-4" data-testid="send-sheet-success">
            <p class="text-sm text-ink-2">
              <span class="font-bold text-ink">{{ sent.client_name }}</span> gets this price for {{ speedLabel }}:
              <span class="font-bold text-ink" data-testid="send-sheet-sent-price">{{ sent.client_price != null ? formatKShTotal(sent.client_price) : '' }}</span>
            </p>
            <p v-if="emailSent" class="text-sm font-semibold text-ink-2" data-testid="send-sheet-email-note">
              Printy emailed the quote to {{ sent.client_email }}.
            </p>
            <p class="text-xs text-ink-2">It is now in your Quotes and Clients lists.</p>
            <input :value="sent.link" readonly :class="inputClass" aria-label="Quote link" data-testid="send-sheet-link">
            <div class="flex flex-wrap gap-2">
              <a
                v-if="whatsappHref"
                :href="whatsappHref"
                target="_blank"
                rel="noopener"
                class="inline-flex h-11 items-center justify-center gap-2 rounded-[var(--radius-btn)] bg-brand px-5 text-sm font-semibold text-white transition hover:bg-brand-deep"
                data-testid="send-sheet-whatsapp"
              >
                <MessageCircle class="h-4 w-4" aria-hidden="true" /> Open WhatsApp
              </a>
              <DesignButton tone="outline" size="md" type="button" data-testid="send-sheet-copy" @click="copyLink">
                <Check v-if="copied" class="h-4 w-4" aria-hidden="true" />
                <Copy v-else class="h-4 w-4" aria-hidden="true" />
                {{ copied ? 'Copied' : 'Copy link' }}
              </DesignButton>
              <DesignButton tone="ghost" size="md" type="button" data-testid="send-sheet-done" @click="close">Done</DesignButton>
            </div>
            <p v-if="submitError" role="alert" class="text-xs font-semibold text-red">{{ submitError }}</p>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
