<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Check, ChevronDown, Copy, Loader2, Mail, MessageCircle, Send } from 'lucide-vue-next'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import DesignChip from '~/components/design/Chip.vue'
import { useCalculatorStore } from '~/stores/calculator'
import { useManagerStore } from '~/stores/manager'
import { useAuthStore } from '~/stores/auth'
import { buildPublicPreviewPayload, specPaperLabel } from '~/shared/calculator-spec'
import { configProductLabel } from '~/shared/calculator-config'
import { speedSpec, validateSendContact, whatsappShareUrl } from '~/shared/manager-calculator-send'
import { formatKSh, formatKShTotal } from '~/utils/money'

const calculator = useCalculatorStore()
const manager = useManagerStore()
const auth = useAuthStore()

const open = ref(false)
const mode = ref<'percent' | 'fixed'>('percent')
const markupValue = ref(String(manager.markupPercent))
const clientName = ref('')
const contact = ref('')
watch(() => manager.markupPercent, (value, previous) => {
  if (!manager.editingCalculatorQuote && mode.value === 'percent' && Number(markupValue.value) === previous) markupValue.value = String(value)
})
const note = ref('')
const busy = ref(false)
const limitReached = ref(false)
const submitError = ref('')
const fieldErrors = ref<Record<string, string>>({})
const copied = ref(false)
const emailNote = ref('')
const emailBusy = ref(false)

interface SendResult {
  id?: number
  link?: string
  share_message?: string
  client_price?: string | number
  fee_waived?: boolean
  client_phone?: string
  client_email?: string
}
const result = ref<SendResult | null>(null)
const resultPhone = ref('')

/* ── Manager-only pricing result (server money preview, law 49) ────────── */
interface MoneyPreview {
  ready_by?: string
  ready_label?: string
  printer_price?: string | number | null
  markup?: string | number | null
  client_price?: string | number | null
  printy_fee?: string | number | null
  manager_earnings?: string | number | null
  fee_waived?: boolean | null
  cost_lines?: Array<Record<string, unknown>>
}
const moneyPreview = ref<MoneyPreview | null>(null)
const matchesLoading = ref(false)
const matchesError = ref('')
const showBreakdown = ref(false)
let matchesTimer: ReturnType<typeof setTimeout> | null = null
let matchesSeq = 0

const printerPrice = computed(() => {
  const value = Number(moneyPreview.value?.printer_price)
  return Number.isFinite(value) && value > 0 ? value : null
})
const markupAmount = computed(() => {
  const value = Number(moneyPreview.value?.markup)
  return Number.isFinite(value) ? value : null
})
const liveClientPrice = computed(() => {
  const value = Number(moneyPreview.value?.client_price)
  return Number.isFinite(value) && value > 0 ? value : null
})
const pendingVerification = computed(() => Boolean(manager.isUnverified))
const canSend = computed(() => !pendingVerification.value && calculator.canPrice && Boolean(moneyPreview.value?.ready_by && liveClientPrice.value) && !matchesLoading.value && !matchesError.value)

function lineLabel(line: Record<string, unknown>): string {
  return String(line.label || line.component || line.name || 'Cost')
}

function lineAmountText(line: Record<string, unknown>): string {
  const value = line.amount ?? line.total ?? line.total_kes ?? line.unit_price_kes ?? line.rate
  return value === null || value === undefined || value === '' ? '' : formatKSh(value as string | number)
}

async function fetchMatches() {
  const currentSpec = calculator.spec
  if (!currentSpec?.product_type || !currentSpec?.quantity) return
  const previewPayload = buildPublicPreviewPayload(currentSpec)
  if (!previewPayload) return
  const markup = Number(markupValue.value)
  if (!Number.isFinite(markup) || markup < 0) return
  const contactCheck = validateSendContact(contact.value)
  const seq = ++matchesSeq
  matchesLoading.value = true
  matchesError.value = ''
  try {
    const payload = await manager.fetchMoneyPreview({
      calculator_inputs_snapshot: speedSpec(previewPayload),
      ...(mode.value === 'percent' ? { markup_pct: markupValue.value } : { markup_amount: markupValue.value }),
      ...(contactCheck.kind === 'phone' ? { client_phone: contactCheck.normalized } : {}),
      ...(contactCheck.kind === 'email' ? { client_email: contactCheck.normalized } : {}),
    }) as MoneyPreview
    if (seq !== matchesSeq) return
    moneyPreview.value = Number(payload.printer_price) > 0 ? payload : null
    if (!moneyPreview.value) matchesError.value = 'No printer has priced this job yet.'
  } catch {
    if (seq !== matchesSeq) return
    moneyPreview.value = null
    matchesError.value = 'Check the markup and printer availability for this speed.'
  } finally {
    if (seq === matchesSeq) matchesLoading.value = false
  }
}

watch([() => calculator.spec, markupValue, mode, contact], () => {
  if (matchesTimer) clearTimeout(matchesTimer)
  matchesSeq++
  matchesLoading.value = false
  moneyPreview.value = null
  matchesTimer = setTimeout(() => { void fetchMatches() }, 250)
}, { deep: true })
onMounted(() => { void fetchMatches() })
onBeforeUnmount(() => { if (matchesTimer) clearTimeout(matchesTimer) })

/* ── Send form ──────────────────────────────────────────────────────────── */
const priceHeading = computed(() => result.value?.fee_waived ? 'Your price, no Printy service fee' : 'Your price')
const inputClass = 'h-11 w-full rounded-xl border border-line bg-card px-3 text-base outline-none focus:border-role'
const editing = computed(() => manager.editingCalculatorQuote)
const spec = computed(() => calculator.spec)
const previewProduct = computed(() => configProductLabel(calculator.config, spec.value?.product_type))
const previewPaper = computed(() => (spec.value ? specPaperLabel(spec.value, calculator.config) : ''))
const previewReadyBy = computed(() => moneyPreview.value?.ready_label)

function validate(): boolean {
  const errors: Record<string, string> = {}
  if (!clientName.value.trim()) errors.name = 'Enter the client\'s name.'
  const contactCheck = validateSendContact(contact.value)
  if (contactCheck.error) errors.contact = contactCheck.error
  const markup = Number(markupValue.value)
  if (!Number.isFinite(markup) || markup < 0) errors.markup = mode.value === 'percent' ? 'Enter your earnings percentage.' : 'Enter your earnings in KES.'
  fieldErrors.value = errors
  return Object.keys(errors).length === 0
}

async function submit() {
  if (busy.value || !canSend.value) return
  limitReached.value = false
  submitError.value = ''
  if (!validate()) return
  const contactCheck = validateSendContact(contact.value)
  const body: Record<string, unknown> = {
    calculator_inputs_snapshot: speedSpec(buildPublicPreviewPayload(calculator.spec), moneyPreview.value?.client_price),
    ...(mode.value === 'percent'
      ? { markup_pct: markupValue.value }
      : { markup_amount: markupValue.value }),
    client_name: clientName.value.trim(),
    ...(contactCheck.kind === 'phone'
      ? { client_phone: contactCheck.normalized }
      : { client_email: contactCheck.normalized }),
    ready_by: moneyPreview.value?.ready_by,
    note: note.value.trim(),
  }
  busy.value = true
  try {
    const created = (editing.value
      ? await manager.reviseCalculatorQuote(Number(editing.value.id), body)
      : await manager.createCalculatorQuote({ ...body, send_now: true })) as SendResult
    result.value = created
    resultPhone.value = contactCheck.kind === 'phone' ? contactCheck.normalized : ''
    manager.editingCalculatorQuote = null
    manager.fetchCalculatorQuotes().catch(() => {})
  } catch (caught) {
    const statusCode = (caught as { statusCode?: number })?.statusCode
    if (statusCode === 409) {
      submitError.value = 'The price or ready-by changed. Review the updated estimate before sending.'
      void fetchMatches()
      return
    }
    if (statusCode === 429) {
      limitReached.value = true
    }
    submitError.value = manager.error || 'We couldn\'t send that quote. Try again.'
  } finally {
    busy.value = false
  }
}

async function sendByEmail() {
  if (!result.value?.id || emailBusy.value) return
  emailBusy.value = true
  emailNote.value = ''
  try {
    await manager.resendCalculatorQuote(result.value.id)
    emailNote.value = 'Email sent by Printy.'
  } catch {
    emailNote.value = 'We could not send the email. Try again.'
  } finally {
    emailBusy.value = false
  }
}

async function copyLink() {
  const link = result.value?.link || ''
  if (!link) return
  try {
    await navigator.clipboard.writeText(link)
    copied.value = true
    setTimeout(() => { copied.value = false }, 2000)
  } catch {
    submitError.value = 'Copy failed — long-press the link to copy it.'
  }
}

function reset() {
  result.value = null
  copied.value = false
  submitError.value = ''
  emailNote.value = ''
  limitReached.value = false
  clientName.value = ''
  contact.value = ''
  note.value = ''
  fieldErrors.value = {}
  manager.editingCalculatorQuote = null
}

/* Edit flow: the Quotes tab stashes the record to revise; prefill once. */
watch(editing, (record) => {
  if (!record || result.value) return
  const snapshot = (record.spec_snapshot ?? record.calculator_inputs_snapshot ?? {}) as Record<string, unknown>
  const { ready_by: _ignoredReady, requested_deadline: _ignoredDeadline, ...specOnly } = snapshot as Record<string, unknown> & { ready_by?: unknown; requested_deadline?: unknown }
  if (Object.keys(specOnly).length) calculator.setSpec(specOnly as never)
  mode.value = record.markup_kind === 'fixed' ? 'fixed' : 'percent'
  markupValue.value = String(record.markup_value ?? '')
  clientName.value = String(record.client_name ?? '')
  contact.value = String(record.client_phone || record.client_email || record.client_phone_normalized || '')
  note.value = String(record.note ?? '')
  open.value = true
}, { immediate: true })
</script>

<template>
  <div class="mt-6 rounded-2xl border border-line bg-paper-2/60 p-4" data-testid="send-to-client-panel">
    <template v-if="!result">
      <div class="mt-4">
        <span class="mb-1 block text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Your earnings</span>
        <div class="flex flex-wrap items-center gap-2">
          <DesignChip :selected="mode === 'percent'" @click="mode = 'percent'">% earnings</DesignChip>
          <DesignChip :selected="mode === 'fixed'" @click="mode = 'fixed'">KES amount</DesignChip>
          <input v-model="markupValue" type="number" inputmode="decimal" step="0.01" :min="mode === 'percent' ? manager.profile?.markup_min_pct : 0" :max="mode === 'percent' ? manager.profile?.markup_max_pct : undefined" :class="`${inputClass} w-28`" :aria-label="mode === 'percent' ? 'Earnings percent' : 'Earnings in KES'" data-testid="send-markup">
          <span class="text-sm font-bold">{{ mode === 'percent' ? '%' : 'KES' }}</span>
        </div>
        <span v-if="fieldErrors.markup" class="mt-1 block text-xs font-semibold text-red">{{ fieldErrors.markup }}</span>
      </div>

      <!-- Manager-only pricing result -->
      <div data-testid="printer-price-block">
        <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Printer's cost (only you see this)</p>
        <p v-if="matchesLoading" class="mt-2 text-sm text-ink-2" data-testid="matches-loading">Checking printer prices…</p>
        <div v-else-if="matchesError" class="mt-2" data-testid="matches-error">
          <p role="alert" class="text-sm font-semibold text-red">{{ matchesError }}</p>
          <DesignButton tone="outline" size="sm" class="mt-2" @click="fetchMatches">Try again</DesignButton>
        </div>
        <p v-else-if="!moneyPreview" class="mt-2 text-sm text-ink-2" data-testid="matches-empty">No printer has priced this job yet. Adjust the spec or try again shortly.</p>
        <template v-else>
          <div class="mt-2 flex flex-wrap items-end justify-between gap-2">
            <p class="text-2xl font-bold tabular-nums" data-testid="printer-price">{{ formatKSh(printerPrice ?? 0) }}</p>
            <button
              v-if="moneyPreview.cost_lines?.length"
              type="button"
              class="inline-flex items-center gap-1 text-xs font-bold text-role"
              data-testid="breakdown-toggle"
              @click="showBreakdown = !showBreakdown"
            >
              {{ showBreakdown ? 'Hide breakdown' : 'Breakdown' }}
              <ChevronDown class="h-3.5 w-3.5 transition-transform" :class="showBreakdown && 'rotate-180'" aria-hidden="true" />
            </button>
          </div>
          <dl v-if="showBreakdown && moneyPreview.cost_lines?.length" class="mt-2 flex flex-col gap-1 border-t border-dashed border-line pt-2 text-sm" data-testid="price-breakdown">
            <div v-for="(line, index) in moneyPreview.cost_lines" :key="index" class="flex justify-between gap-3 text-ink-2">
              <dt>{{ lineLabel(line) }}</dt>
              <dd class="tabular-nums">{{ lineAmountText(line) }}</dd>
            </div>
          </dl>

          <dl class="mt-4 flex flex-col gap-1 text-sm" data-testid="money-breakdown">
            <div class="flex justify-between gap-3"><dt class="text-ink-2">Printer's cost</dt><dd class="font-semibold tabular-nums">{{ formatKSh(printerPrice ?? 0) }}</dd></div>
            <div class="flex justify-between gap-3"><dt class="text-ink-2">Your earnings</dt><dd class="font-semibold tabular-nums">{{ markupAmount != null ? formatKSh(markupAmount) : '—' }}</dd></div>
            <div class="flex justify-between gap-3">
              <dt class="text-ink-2">Printy service fee (from your earnings)</dt>
              <dd class="font-semibold tabular-nums" data-testid="printy-fee">
                <template v-if="moneyPreview.fee_waived">0 · Your own client, no fee</template>
                <template v-else>{{ formatKSh(moneyPreview.printy_fee ?? 0) }}</template>
              </dd>
            </div>
            <div class="flex justify-between gap-3 border-t border-line pt-2 text-base"><dt>Client price</dt><dd class="font-bold tabular-nums" data-testid="live-client-price">{{ liveClientPrice != null ? formatKShTotal(liveClientPrice) : '—' }}</dd></div>
            <div class="flex justify-between gap-3 text-base font-bold text-role-deep"><dt>You earn</dt><dd class="tabular-nums" data-testid="you-earn">{{ moneyPreview.manager_earnings != null ? formatKSh(moneyPreview.manager_earnings) : '—' }}</dd></div>
          </dl>
          <p class="mt-2 text-xs text-ink-2">
            {{ moneyPreview.fee_waived ? 'Printy keeps no fee on your own clients.' : 'The Printy service fee comes out of your earnings.' }}
          </p>
          <p class="mt-1 text-xs font-semibold text-ink-2">Your client sees only the final price.</p>
        </template>
      </div>

      <DesignAlert v-if="editing" kind="warning" class="mt-4" data-testid="edit-banner">
        Editing this quote — this creates a new version. The old link will point to the new one.
        <span class="mt-2 block"><DesignButton tone="ghost" size="sm" @click="manager.editingCalculatorQuote = null">Cancel editing</DesignButton></span>
      </DesignAlert>

      <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p class="font-bold">Send this quote to a client</p>
          <p class="mt-0.5 text-xs text-ink-2">Your printer price stays private. The client only sees their total.</p>
        </div>
        <DesignButton tone="primary" size="sm" :disabled="!canSend" data-testid="send-open" @click="open = !open">
          <Send class="h-4 w-4" aria-hidden="true" /> Send to client
        </DesignButton>
      </div>
      <p v-if="pendingVerification" class="mt-2 text-xs font-semibold text-ink-2" data-testid="send-pending-verification">Your account is pending verification.</p>
      <p v-else-if="!calculator.canPrice" class="mt-2 text-xs font-semibold text-ink-2">Price the job first — sending unlocks once a live price is shown.</p>
      <p v-else-if="calculator.canPrice && !moneyPreview && !matchesLoading" class="mt-2 text-xs font-semibold text-ink-2">Sending unlocks once a printer prices this job.</p>

      <form v-if="open" class="mt-4 flex flex-col gap-3" data-testid="send-form" @submit.prevent="submit">
        <label class="block">
          <span class="mb-1 block text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Client name</span>
          <input v-model="clientName" :class="inputClass" autocomplete="name" placeholder="e.g. Zawadi Mwangi" data-testid="send-name">
          <span v-if="fieldErrors.name" class="mt-1 block text-xs font-semibold text-red">{{ fieldErrors.name }}</span>
        </label>

        <label class="block">
          <span class="mb-1 block text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Phone or email</span>
          <input v-model="contact" :class="inputClass" inputmode="email" autocomplete="email" placeholder="07XX XXX XXX or you@example.com" data-testid="send-contact">
          <span v-if="fieldErrors.contact" class="mt-1 block text-xs font-semibold text-red">{{ fieldErrors.contact }}</span>
        </label>

        <label class="block">
          <span class="mb-1 block text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Ready by</span>
          <span data-testid="send-ready-by">{{ previewReadyBy || 'Ready-by confirmed in your quote' }}</span>
          <span v-if="fieldErrors.readyBy" class="mt-1 block text-xs font-semibold text-red">{{ fieldErrors.readyBy }}</span>
        </label>

        <label class="block">
          <span class="mb-1 block text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Note (optional)</span>
          <textarea v-model="note" rows="2" :class="`${inputClass} h-auto py-2`" placeholder="Anything the client should know" data-testid="send-note" />
        </label>

        <div class="rounded-xl border border-dashed border-line-strong bg-card p-3" data-testid="client-preview">
          <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Preview — exactly what your client sees</p>
          <p class="mt-2 font-bold">{{ auth.user?.name || 'Your manager' }}</p>
          <p class="mt-1 text-sm text-ink-2" data-testid="preview-spec">
            {{ previewProduct }}<span v-if="spec?.quantity"> · {{ spec.quantity }}</span><span v-if="spec?.finished_size"> · {{ spec.finished_size }}</span><span v-if="previewPaper"> · {{ previewPaper }}</span>
          </p>
          <p class="mt-1 text-sm">Total: <span class="font-bold tabular-nums" data-testid="preview-price">{{ liveClientPrice != null ? formatKShTotal(liveClientPrice) : '—' }}</span></p>
          <p v-if="previewReadyBy" class="mt-0.5 text-sm text-ink-2" data-testid="preview-ready">Ready by {{ previewReadyBy }}</p>
          <p class="mt-0.5 text-xs text-ink-3">Expires in 7 days · Pay securely with M-Pesa held in escrow</p>
        </div>

        <p v-if="limitReached" role="alert" class="rounded-xl border border-amber/40 bg-amber-soft px-3 py-2 text-sm font-semibold text-ink" data-testid="send-limit">
          You've reached today's sending limit. New quotes can be sent tomorrow.
        </p>
        <p v-else-if="submitError" role="alert" class="rounded-xl border border-red/30 bg-red-soft px-3 py-2 text-sm font-semibold text-red" data-testid="send-error">{{ submitError }}</p>

        <DesignButton tone="primary" size="lg" type="submit" class="w-full sm:w-auto" :disabled="busy || !canSend" data-testid="send-submit">
          <Loader2 v-if="busy" class="h-4 w-4 animate-spin" aria-hidden="true" />
          {{ busy ? 'Sending…' : editing ? 'Send new version' : 'Create quote and send link' }}
        </DesignButton>
      </form>
    </template>

    <template v-else>
      <p class="font-bold" data-testid="send-success">Quote sent</p>
      <p class="mt-1 text-sm text-ink-2">
        {{ priceHeading }}: <span class="font-bold text-ink">{{ result.client_price != null ? formatKShTotal(result.client_price) : '' }}</span>
      </p>
      <div class="mt-3 flex flex-col gap-2">
        <input :value="result.link" readonly :class="inputClass" aria-label="Quote link" data-testid="send-link">
        <div class="flex flex-wrap gap-2">
          <DesignButton tone="outline" size="sm" data-testid="copy-link" @click="copyLink">
            <Check v-if="copied" class="h-4 w-4" aria-hidden="true" />
            <Copy v-else class="h-4 w-4" aria-hidden="true" />
            {{ copied ? 'Copied' : 'Copy link' }}
          </DesignButton>
          <a
            v-if="result.share_message"
            :href="whatsappShareUrl(resultPhone, result.share_message)"
            target="_blank"
            rel="noopener"
            class="inline-flex h-9 items-center justify-center gap-2 rounded-[var(--radius-btn)] bg-brand px-4 text-[13px] font-semibold text-white transition hover:bg-brand-deep"
            data-testid="whatsapp-share"
          >
            <MessageCircle class="h-4 w-4" aria-hidden="true" /> Open WhatsApp
          </a>
          <DesignButton v-if="result.client_email" tone="outline" size="sm" :disabled="emailBusy" data-testid="send-by-email" @click="sendByEmail">
            <Loader2 v-if="emailBusy" class="h-4 w-4 animate-spin" aria-hidden="true" />
            <Mail v-else class="h-4 w-4" aria-hidden="true" /> Send by email
          </DesignButton>
          <DesignButton tone="ghost" size="sm" @click="reset">Send another</DesignButton>
        </div>
        <p v-if="emailNote" class="text-xs font-semibold text-ink-2" data-testid="email-note">{{ emailNote }}</p>
        <p v-if="submitError" class="text-xs font-semibold text-red">{{ submitError }}</p>
      </div>
    </template>
  </div>
</template>
