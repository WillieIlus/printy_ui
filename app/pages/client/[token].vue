<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Check, ShieldCheck, Upload } from 'lucide-vue-next'
import PrintyLogo from '~/components/branding/PrintyLogo.vue'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import DesignCard from '~/components/design/Card.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import DesignStatusPill from '~/components/design/StatusPill.vue'
import AuthField from '~/components/auth/Field.vue'
import { authInputClass } from '~/utils/design/auth'
import { useApi } from '~/composables/useApi'
import { getApiErrorMessage } from '~/shared/api'
import { API } from '~/shared/api-paths'
import type {
  ClientLinkOtpRequestResult,
  ClientLinkOtpVerifyResult,
  ClientLinkPayload,
  ClientLinkPaymentResult,
} from '~/shared/types'
import { formatKShTotal } from '~/utils/money'
import { clientLinkRoleDetailHref } from '~/shared/detail-link'
import { useAuthStore } from '~/stores/auth'

definePageMeta({ layout: false })
usePageSeo({
  title: 'Your job',
  description: 'View your Printy job, approve artwork and pay securely.',
  noindex: true,
})

const route = useRoute()
const { publicApi } = useApi()
const auth = useAuthStore()

const token = computed(() => String(Array.isArray(route.params.token) ? route.params.token[0] : route.params.token ?? ''))
const payload = ref<ClientLinkPayload | null>(null)
const loading = ref(true)
const error = ref('')
const notFound = ref(false)

const step = ref<'phone' | 'code' | 'verified'>('phone')
const code = ref('')
const devCode = ref('')
const otpToken = ref('')
const busy = ref(false)
const actionError = ref('')
const actionNote = ref('')
const file = ref<File | null>(null)

const headers = computed<Record<string, string>>(() => {
  const result: Record<string, string> = {}
  if (otpToken.value) result['X-Printy-Otp'] = otpToken.value
  return result
})

const paymentLabel = computed(() => payload.value?.payment_state_label || payload.value?.payment_status || 'Not started')
const paymentTone = computed(() => {
  const state = String(payload.value?.payment_state || payload.value?.payment_status || '').toLowerCase()
  if (state === 'paid' || state === 'confirmed') return 'delivered' as const
  if (state === 'failed' || state === 'cancelled' || state === 'timed_out') return 'red' as const
  if (state === 'awaiting_confirmation') return 'amber' as const
  return 'gray' as const
})
const timeline = computed(() => payload.value?.timeline ?? [])
const detailHref = computed(() => (auth.isAuthenticated ? clientLinkRoleDetailHref(payload.value, auth.dashboardRole) : null))

function dateLabel(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' })
}

function readString(key: string): string {
  const value = payload.value?.[key]
  if (typeof value === 'string') return value
  if (typeof value === 'number') return String(value)
  return ''
}

const priceLabel = computed(() => {
  const raw = readString('total') || readString('price') || readString('amount')
  if (!raw) return ''
  const numeric = Number(raw)
  return Number.isFinite(numeric) ? formatKShTotal(numeric) : ''
})

async function load() {
  if (!token.value) {
    loading.value = false
    notFound.value = true
    return
  }
  loading.value = true
  error.value = ''
  try {
    const data = await publicApi<ClientLinkPayload>(API.clientPortal.link(token.value), { auth: false })
    payload.value = data
    if (data.otp_verified) step.value = 'verified'
  } catch (caught) {
    const status = (caught as { statusCode?: number })?.statusCode
    if (status === 404 || status === 410) notFound.value = true
    else error.value = getApiErrorMessage(caught, 'The client link service could not be reached right now.')
  } finally {
    loading.value = false
  }
}

async function sendCode() {
  actionError.value = ''
  busy.value = true
  try {
    const result = await publicApi<ClientLinkOtpRequestResult>(API.clientPortal.otpRequest(token.value), {
      auth: false,
      method: 'POST',
      body: {},
    })
    devCode.value = result.code ? String(result.code) : ''
    step.value = 'code'
  } catch (caught) {
    actionError.value = getApiErrorMessage(caught, 'We could not send a code right now.')
  } finally {
    busy.value = false
  }
}

async function verifyCode() {
  if (!code.value.trim()) return
  actionError.value = ''
  busy.value = true
  try {
    const result = await publicApi<ClientLinkOtpVerifyResult>(API.clientPortal.otpVerify(token.value), {
      auth: false,
      method: 'POST',
      body: { code: code.value.trim() },
    })
    otpToken.value = result.otp_token
    step.value = 'verified'
    code.value = ''
    devCode.value = ''
    await load()
  } catch (caught) {
    actionError.value = getApiErrorMessage(caught, 'That code was not accepted. Check it and try again.')
  } finally {
    busy.value = false
  }
}

async function uploadArtwork() {
  if (!file.value) return
  actionError.value = ''
  actionNote.value = ''
  busy.value = true
  try {
    const form = new FormData()
    form.append('file', file.value)
    await publicApi(API.clientPortal.artwork(token.value), { auth: false, headers: headers.value, method: 'POST', body: form })
    file.value = null
    actionNote.value = 'Artwork received — thank you.'
  } catch (caught) {
    actionError.value = getApiErrorMessage(caught, "We couldn't upload that artwork.")
  } finally {
    busy.value = false
  }
}

async function acknowledge(kind: 'price' | 'date') {
  actionError.value = ''
  actionNote.value = ''
  busy.value = true
  try {
    await publicApi(API.clientPortal.acknowledge(token.value), {
      auth: false,
      headers: headers.value,
      method: 'POST',
      body: { acknowledge: kind },
    })
    actionNote.value = kind === 'price' ? "Thanks — we've noted you saw the updated price." : "Thanks — we've noted you saw the updated date."
  } catch (caught) {
    actionError.value = getApiErrorMessage(caught, 'We could not save that acknowledgement.')
  } finally {
    busy.value = false
  }
}

async function pay() {
  actionError.value = ''
  actionNote.value = ''
  busy.value = true
  try {
    const result = await publicApi<ClientLinkPaymentResult>(API.clientPortal.payment(token.value), {
      auth: false,
      headers: headers.value,
      method: 'POST',
      body: {},
    })
    if (payload.value) {
      payload.value = {
        ...payload.value,
        payment_state: (result.state as ClientLinkPayload['payment_state']) || 'awaiting_confirmation',
        payment_state_label: result.state_label || 'Awaiting confirmation',
      }
    }
    actionNote.value = result.state === 'paid' ? 'Payment confirmed.' : 'Payment started — awaiting confirmation from M-Pesa.'
  } catch (caught) {
    actionError.value = getApiErrorMessage(caught, 'We could not start the M-Pesa payment.')
  } finally {
    busy.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="min-h-screen bg-paper paper-noise">
    <header class="border-b border-line px-4 py-5">
      <div class="mx-auto max-w-3xl"><NuxtLink to="/" aria-label="Printy home"><PrintyLogo variant="logo" :height="32" /></NuxtLink></div>
    </header>

    <main class="mx-auto max-w-3xl px-4 py-12 pb-36">
      <DesignSectionLabel>Printy · client link</DesignSectionLabel>
      <h1 class="mt-2 text-4xl font-bold tracking-tight">Open your job</h1>
      <p class="mt-2 text-ink-2">See the job your manager is handling for you.</p>

      <div v-if="loading" class="mt-6 h-40 animate-pulse rounded-3xl border border-line bg-card" />
      <DesignAlert v-else-if="notFound" kind="error" class="mt-6">This link is invalid or has expired. Ask your manager for a new link.</DesignAlert>
      <DesignAlert v-else-if="error" kind="error" class="mt-6">{{ error }}</DesignAlert>

      <template v-else-if="payload">
        <DesignCard v-if="step !== 'verified'" class="mt-6 p-6">
          <DesignSectionLabel>Verify your phone</DesignSectionLabel>
          <p class="mt-2 text-sm text-ink-2">For your security, we send a one-time code to the phone number on this job.</p>
          <DesignAlert v-if="actionError" kind="error" class="mt-4">{{ actionError }}</DesignAlert>

          <div v-if="step === 'phone'" class="mt-4">
            <DesignButton tone="primary" :disabled="busy" @click="sendCode">{{ busy ? 'Sending…' : 'Send code' }}</DesignButton>
          </div>

          <form v-else class="mt-4 flex flex-col gap-4" @submit.prevent="verifyCode">
            <AuthField label="Verification code">
              <input v-model="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" :class="authInputClass" placeholder="123456">
            </AuthField>
            <p v-if="devCode" class="rounded-lg bg-paper-2 px-3 py-2 text-sm">Development code: <strong>{{ devCode }}</strong></p>
            <div class="flex flex-wrap gap-2">
              <DesignButton tone="primary" type="submit" :disabled="busy">{{ busy ? 'Checking…' : 'Open my job' }}</DesignButton>
              <DesignButton tone="outline" type="button" @click="step = 'phone'; actionError = ''">Change number</DesignButton>
            </div>
          </form>
        </DesignCard>

        <template v-else>
          <DesignCard crop class="relative mt-6 rounded-3xl p-6">
            <span class="stamp absolute right-4 top-4 text-delivered"><ShieldCheck class="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />Secured</span>
            <DesignSectionLabel>Job ticket</DesignSectionLabel>
            <p class="mt-1 text-sm font-bold tabular-nums">{{ payload.code }}</p>
            <h2 class="text-2xl font-bold tracking-tight">{{ payload.status_label || payload.status }}</h2>

            <div class="mt-3 flex flex-wrap items-center gap-2">
              <DesignStatusPill :kind="paymentTone" icon="gauge">Payment: {{ paymentLabel }}</DesignStatusPill>
              <span v-if="payload.due_date" class="rounded-full bg-paper-3 px-3 py-1 text-xs font-bold">Due {{ dateLabel(payload.due_date) }}</span>
            </div>

            <dl class="mt-5 grid gap-3 sm:grid-cols-2">
              <div>
                <dt class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Quote</dt>
                <dd class="mt-1 font-semibold tabular-nums">{{ payload.quote_reference }}</dd>
              </div>
              <div v-if="priceLabel">
                <dt class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Price</dt>
                <dd class="mt-1 font-semibold tabular-nums">{{ priceLabel }}</dd>
              </div>
              <div v-if="payload.delivery_preference">
                <dt class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Delivery</dt>
                <dd class="mt-1 font-semibold">{{ payload.delivery_preference }}</dd>
              </div>
            </dl>

            <ol v-if="timeline.length" class="mt-5 flex flex-col gap-2">
              <li v-for="(stage, index) in timeline" :key="stage.key || index" class="flex items-center gap-3 rounded-xl border px-3 py-2" :class="stage.status === 'current' ? 'border-role bg-role-soft/50' : 'border-line'">
                <span class="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold" :class="stage.status === 'done' || stage.status === 'completed' ? 'bg-delivered text-white' : stage.status === 'current' ? 'bg-role text-white' : 'bg-paper-3 text-ink-2'">
                  <Check v-if="stage.status === 'done' || stage.status === 'completed'" class="h-3.5 w-3.5" aria-hidden="true" /><template v-else>{{ index + 1 }}</template>
                </span>
                <span class="font-semibold">{{ stage.label }}</span>
              </li>
            </ol>

            <DesignAlert v-if="actionNote" kind="success" class="mt-4">{{ actionNote }}</DesignAlert>
            <DesignAlert v-if="actionError" kind="error" class="mt-4">{{ actionError }}</DesignAlert>

            <div class="ticket-divider my-5" />

            <div class="flex flex-col gap-4">
              <div class="flex flex-wrap gap-2">
                <DesignButton tone="outline" size="sm" :disabled="busy" @click="acknowledge('price')">I've seen the price</DesignButton>
                <DesignButton tone="outline" size="sm" :disabled="busy" @click="acknowledge('date')">I've seen the date</DesignButton>
                <DesignButton tone="primary" size="sm" :disabled="busy" @click="pay">{{ busy ? 'Starting…' : 'Pay with M-Pesa' }}</DesignButton>
              </div>

              <div>
                <DesignSectionLabel>Artwork</DesignSectionLabel>
                <div class="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input type="file" accept=".pdf,.ai,.png,.jpg,.jpeg" class="text-sm" @change="file = ($event.target as HTMLInputElement).files?.[0] ?? null">
                  <DesignButton tone="outline" size="sm" :disabled="busy || !file" @click="uploadArtwork"><Upload class="h-4 w-4" aria-hidden="true" /> Upload artwork</DesignButton>
                </div>
              </div>
            </div>
          </DesignCard>

          <NuxtLink
            v-if="detailHref"
            :to="detailHref"
            class="mt-6 inline-flex min-h-[44px] items-center font-bold text-role underline underline-offset-2"
            data-testid="client-open-detail"
          >Open in your Printy desk</NuxtLink>
          <NuxtLink v-if="!auth.isAuthenticated" to="/sign-in" class="mt-6 inline-block text-sm font-semibold text-role underline">Sign in to your Printy account</NuxtLink>
        </template>
      </template>
    </main>
  </div>
</template>
