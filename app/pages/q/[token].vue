<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { BadgeCheck, Clock3, Loader2, ShieldCheck } from 'lucide-vue-next'
import PrintyLogo from '~/components/branding/PrintyLogo.vue'
import QuotePayPanel from '~/components/buyer/QuotePayPanel.vue'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import DesignCard from '~/components/design/Card.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import DesignStatusPill from '~/components/design/StatusPill.vue'
import { useApi } from '~/composables/useApi'
import { getApiErrorMessage } from '~/shared/api'
import { API } from '~/shared/api-paths'
import {
  TRAFFIC_STORAGE_KEY,
  countdownLabel,
  countdownUrgency,
  mergeTrafficSource,
  parseTrafficQuery,
  qSignInHref,
  qSignUpHref,
  qUpdatedHref,
  trafficQueryParams,
  type QQuotePayload,
  type TrafficSource,
} from '~/shared/q-quote'
import { readyText } from '~/shared/calculator-speed-pricing'
import { qRoleDetailHref } from '~/shared/detail-link'
import { quoteManagerName, type BuyerRequestLike, type BuyerResponseLike } from '~/shared/quote-flow'
import { useAuthStore } from '~/stores/auth'
import { useClientResponsesStore } from '~/stores/responses'
import { formatKShTotal } from '~/utils/money'

definePageMeta({ layout: false })
usePageSeo({
  // Generic on purpose: no price, name or token ever reaches the title.
  title: 'Your print quote',
  description: 'Review your Printy quote, accept securely and track your job.',
  noindex: true,
})

const route = useRoute()
const { api, publicApi } = useApi()
const auth = useAuthStore()
const responses = useClientResponsesStore()

const token = computed(() => String(Array.isArray(route.params.token) ? route.params.token[0] ?? '' : route.params.token ?? ''))
const payload = ref<QQuotePayload | null>(null)
const managerName = computed(() => quoteManagerName(payload.value?.manager_name))
const loading = ref(true)
const loadError = ref('')
const accepting = ref(false)
const acceptError = ref('')
const traffic = ref<TrafficSource>({})
const nowMs = useState<number>('printy-minute-clock', () => Date.now())

const state = computed(() => payload.value?.state ?? 'invalid')
const expiryLabel = computed(() => countdownLabel(payload.value?.expires_at, nowMs.value))
const expiryUrgency = computed(() => countdownUrgency(payload.value?.expires_at, nowMs.value))
const expiryKind = computed<'red' | 'amber' | 'gray'>(() => expiryUrgency.value === 'red' || expiryUrgency.value === 'expired' ? 'red' : expiryUrgency.value === 'amber' ? 'amber' : 'gray')
const readyLabel = computed(() => readyText(payload.value?.ready_label))
const priceLabel = computed(() => {
  const amount = payload.value?.price?.amount
  return amount === null || amount === undefined || amount === '' ? '' : formatKShTotal(amount)
})
const showPayPanel = computed(() => state.value === 'accepted' && Boolean(payload.value?.payment_id))
const detailHref = computed(() => (auth.isAuthenticated ? qRoleDetailHref(payload.value, auth.dashboardRole) : null))
const payRequest = computed(() => ({
  id: payload.value?.quote_request_id ?? undefined,
  code: payload.value?.job_code || payload.value?.reference || '',
  request_reference: payload.value?.reference || '',
  status: 'closed',
  artwork: { payment_block_reason: payload.value?.artwork_block_reason || null },
  managed_job: null,
}) as unknown as BuyerRequestLike & { id?: number; code?: string | null; request_reference?: string })
const payResponse = computed(() => ({
  id: payload.value?.quote_id ?? undefined,
  status: 'accepted',
  payment: payload.value?.payment_id
    ? { id: payload.value.payment_id, status: payload.value.payment_status || 'pending' }
    : null,
}) as unknown as BuyerResponseLike & { id?: number })

function captureTraffic(): TrafficSource {
  let stored: TrafficSource | null = null
  try {
    const raw = localStorage.getItem(TRAFFIC_STORAGE_KEY)
    if (raw) stored = JSON.parse(raw) as TrafficSource
  } catch { /* private mode: fall through with this visit's values only */ }
  const incoming = parseTrafficQuery(route.query as Record<string, unknown>)
  if (typeof document !== 'undefined' && document.referrer && !incoming.first_visit_referrer) {
    incoming.first_visit_referrer = document.referrer
  }
  const merged = mergeTrafficSource(stored, incoming)
  try {
    localStorage.setItem(TRAFFIC_STORAGE_KEY, JSON.stringify(merged))
  } catch { /* storage unavailable is fine — params still go to the API */ }
  return merged
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    await auth.initialize()
    const path = API.jobs.quoteToken(token.value)
    const query = trafficQueryParams(traffic.value)
    // Signed-in clients must load with their session: the server only returns
    // their open payment (so they can pay) to the matching client.
    const data = auth.isAuthenticated
      ? await api<QQuotePayload>(path, { query })
      : await publicApi<QQuotePayload>(path, { auth: false, query })
    payload.value = data
  } catch (caught) {
    const statusCode = (caught as { statusCode?: number })?.statusCode
    const data = (caught as { data?: QQuotePayload })?.data
    if (statusCode === 404 && data?.state === 'invalid') {
      payload.value = data
    } else if (statusCode === 404) {
      payload.value = { state: 'invalid' }
    } else {
      loadError.value = getApiErrorMessage(caught, 'We could not load this quote. Check your connection and try again.')
    }
  } finally {
    loading.value = false
  }
}

async function acceptAndPay() {
  if (!payload.value?.quote_id || accepting.value) return
  if (!auth.isAuthenticated) {
    await navigateTo(qSignInHref(token.value))
    return
  }
  accepting.value = true
  acceptError.value = ''
  try {
    if (payload.value.kind === 'calculator') {
      await api(`/q/${encodeURIComponent(token.value)}/accept/`, { method: 'POST', body: {} })
    } else {
      await responses.accept({ id: payload.value.quote_id })
    }
    await load()
  } catch (caught) {
    acceptError.value = `${getApiErrorMessage(caught, 'We could not accept this quote.')} Sign in with the phone or email this quote was sent to.`
  } finally {
    accepting.value = false
  }
}

async function onPaid() {
  await load()
  const code = payload.value?.job_code
  if (code) await navigateTo(`/track/${encodeURIComponent(code)}`)
}

function itemTitle(item: NonNullable<QQuotePayload['items']>[number]): string {
  return item.product_name || item.title || 'Print job'
}

onMounted(() => {
  traffic.value = captureTraffic()
  void load()
})
</script>

<template>
  <div class="min-h-screen bg-paper">
    <header class="mx-auto flex w-full max-w-md items-center justify-between px-4 pt-5">
      <NuxtLink to="/" aria-label="Printy home">
        <PrintyLogo class="h-8 w-auto" />
      </NuxtLink>
      <span class="inline-flex items-center gap-1 text-xs font-bold text-ink-2">
        <ShieldCheck class="h-4 w-4 text-brand-deep" aria-hidden="true" /> Secure quote
      </span>
    </header>

    <main class="mx-auto w-full max-w-md px-4 pb-16 pt-6">
      <div v-if="loading" class="flex flex-col gap-3" data-testid="q-loading">
        <div class="h-36 animate-pulse rounded-2xl border border-line bg-card" />
        <div class="h-24 animate-pulse rounded-2xl border border-line bg-card" />
      </div>

      <DesignAlert v-else-if="loadError" kind="error" class="mt-2">
        <p>{{ loadError }}</p>
        <div class="mt-3">
          <DesignButton tone="outline" size="sm" @click="load">Try again</DesignButton>
        </div>
      </DesignAlert>

      <template v-else-if="payload">
        <!-- Invalid link: one generic message, no oracle about tokens. -->
        <DesignCard v-if="state === 'invalid'" class="p-5" data-testid="q-invalid">
          <DesignSectionLabel>Quote link</DesignSectionLabel>
          <h1 class="mt-2 text-2xl font-bold tracking-tight">This link is not valid</h1>
          <p class="mt-2 text-sm text-ink-2">Check that you opened the full link from your manager, or ask them to send it again.</p>
          <div class="mt-5">
            <DesignButton href="/" tone="outline">Start a new quote</DesignButton>
          </div>
        </DesignCard>

        <template v-else>
          <DesignCard class="p-5" data-testid="q-quote-card">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="min-w-0">
                <DesignSectionLabel>Your print quote</DesignSectionLabel>
                <p v-if="managerName" class="mt-2 flex flex-wrap items-center gap-2 text-lg font-bold" data-testid="q-manager">
                  {{ managerName }}
                  <DesignStatusPill v-if="payload.manager_verified === true" kind="delivered" icon="check">
                    <BadgeCheck class="h-3.5 w-3.5" aria-hidden="true" /> Verified
                  </DesignStatusPill>
                </p>
                <p v-else class="mt-2 text-lg font-bold">Your print quote</p>
              </div>
              <DesignStatusPill v-if="expiryLabel" :kind="expiryKind" icon="clock" data-testid="q-expiry">
                <Clock3 class="h-3.5 w-3.5" aria-hidden="true" /> {{ expiryLabel }}
              </DesignStatusPill>
            </div>

            <dl class="mt-4 flex flex-col gap-3 text-sm">
              <div v-for="(item, index) in payload.items ?? []" :key="index" class="rounded-xl bg-paper-2 px-3 py-2" data-testid="q-item">
                <dt class="font-bold">{{ itemTitle(item) }}<span v-if="item.quantity"> · {{ item.quantity }}</span></dt>
                <dd class="mt-0.5 text-ink-2">
                  <span v-if="item.size_label">{{ item.size_label }}</span>
                  <span v-if="item.size_label && item.sides"> · </span>
                  <span v-if="item.sides">{{ item.sides }}</span>
                  <span v-if="item.finishing_label"> · {{ item.finishing_label }}</span>
                </dd>
              </div>
            </dl>

            <div class="mt-5 flex items-end justify-between gap-3" v-if="priceLabel">
              <div>
                <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Total</p>
                <p class="mt-1 text-3xl font-bold tabular-nums" data-testid="q-price">{{ priceLabel }}</p>
              </div>
              <p v-if="readyLabel" class="text-right text-sm font-semibold text-ink-2" data-testid="q-ready">{{ readyLabel }}</p>
            </div>
            <NuxtLink
              v-if="detailHref"
              :to="detailHref"
              class="mt-4 inline-flex min-h-[44px] items-center rounded-full border border-line px-4 text-sm font-bold hover:bg-paper-2"
              data-testid="q-open-detail"
            >Open in your orders</NuxtLink>
          </DesignCard>

          <DesignAlert v-if="state === 'expired'" kind="warning" class="mt-4" data-testid="q-expired">
            This quote has expired. Ask your manager to send it again.
          </DesignAlert>

          <DesignCard v-else-if="state === 'updated'" class="mt-4 p-5" data-testid="q-updated">
            <h2 class="text-lg font-bold">This quote was updated</h2>
            <p class="mt-1 text-sm text-ink-2">Your manager sent a newer version. Open it to review the latest price.</p>
            <div class="mt-4">
              <DesignButton v-if="payload.new_token" :href="qUpdatedHref(payload.new_token, traffic)" tone="primary" class="w-full" size="lg" data-testid="q-new-version">
                View the new version
              </DesignButton>
              <p v-else class="text-sm text-ink-2">Ask your manager to send the new link.</p>
            </div>
          </DesignCard>

          <template v-else>
            <DesignCard v-if="state === 'ok'" class="mt-4 p-5" data-testid="q-accept-card">
              <p class="flex items-start gap-2 text-sm"><ShieldCheck class="mt-0.5 h-4 w-4 shrink-0 text-brand-deep" aria-hidden="true" /> Your payment is held until delivery</p>
              <p class="mt-2 flex items-start gap-2 text-sm"><ShieldCheck class="mt-0.5 h-4 w-4 shrink-0 text-brand-deep" aria-hidden="true" /> Track your job with a code</p>

              <template v-if="!auth.isAuthenticated">
                <DesignButton tone="primary" size="lg" class="mt-5 w-full" data-testid="q-accept-off" @click="acceptAndPay">
                  Accept and pay securely
                </DesignButton>
                <p class="mt-3 text-center text-sm text-ink-2">
                  New to Printy?
                  <NuxtLink :to="qSignUpHref(token)" class="font-bold text-role underline">Create an account</NuxtLink>
                </p>
              </template>
              <template v-else>
                <DesignButton tone="primary" size="lg" class="mt-5 w-full" :disabled="accepting" data-testid="q-accept" @click="acceptAndPay">
                  <Loader2 v-if="accepting" class="h-4 w-4 animate-spin" aria-hidden="true" />
                  {{ accepting ? 'Accepting…' : 'Accept and pay securely' }}
                </DesignButton>
                <p v-if="acceptError" role="alert" class="mt-3 rounded-xl border border-red/30 bg-red-soft px-3 py-2 text-sm font-semibold text-red" data-testid="q-accept-error">{{ acceptError }}</p>
              </template>
              <p class="mt-3 text-center text-xs text-ink-3">You'll confirm with M-Pesa before any money moves.</p>
            </DesignCard>

            <template v-if="state === 'accepted' || state === 'paid'">
              <DesignAlert kind="success" class="mt-4" data-testid="q-accepted">
                {{ state === 'paid' ? 'This quote is paid' : "You've accepted this quote" }}{{ payload.job_code ? ` · ${payload.job_code}` : '' }}.
              </DesignAlert>
              <QuotePayPanel
                v-if="showPayPanel"
                class="mt-4"
                :request="payRequest"
                :response="payResponse"
                :total="payload.price?.amount ?? null"
                @paid="onPaid"
              />
              <div v-else-if="payload.job_code" class="mt-4">
                <DesignButton :href="`/track/${encodeURIComponent(payload.job_code)}`" tone="primary" size="lg" class="w-full" data-testid="q-track">
                  Track your job
                </DesignButton>
              </div>
            </template>
          </template>
        </template>
      </template>
    </main>
  </div>
</template>
