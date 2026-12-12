<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { BadgeCheck } from 'lucide-vue-next'
import UiButton from '~/components/UiButton.vue'
import UiCard from '~/components/UiCard.vue'
import UiAlert from '~/components/UiAlert.vue'
import CalculatorFields from '~/components/calculator/CalculatorFields.vue'
import PricePanel from '~/components/calculator/PricePanel.vue'
import SpeedOptions from '~/components/calculator/SpeedOptions.vue'
import { getApiErrorMessage } from '~/shared/api'
import { isPublicCalculatorProduct } from '~/shared/calculator-config'
import { ARTWORK_ACCEPT, ARTWORK_HINT, artworkFileError } from '~/shared/quote-flow'
import { useCalculatorStore } from '~/stores/calculator'
import { useIntakeStore } from '~/stores/intake'
import type { RecommendedPrintManager } from '~/shared/types'

definePageMeta({ layout: 'buyer', middleware: 'proto-role' })
useHead({ title: 'Get a price estimate' })

const store = useCalculatorStore()
const intake = useIntakeStore()

const manager = ref<RecommendedPrintManager | null>(null)
const delivery = ref('')
const artwork = ref<File | null>(null)
const withManager = ref(false)
const error = ref('')
const busy = ref(false)
const created = ref<{ code: string; id: number | null; manager: string; waitingManager: boolean } | null>(null)
const pendingManager = computed(() => store.pendingManagerSelection())

const canSubmit = computed(() => Boolean(store.spec) && Number(store.spec?.quantity) > 0 && !store.quantityError && delivery.value.trim().length > 0 && !busy.value)

let refreshTimer: ReturnType<typeof setTimeout> | null = null
function queueRefresh() {
  if (refreshTimer) clearTimeout(refreshTimer)
  refreshTimer = setTimeout(() => { store.refreshPreview().catch(() => {}) }, 250)
}

watch(() => store.spec, () => { if (store.configStatus === 'ready') queueRefresh() }, { deep: true })

function syncPendingManager() {
  const pending = pendingManager.value
  if (!pending || manager.value) return
  const match = intake.managers.find((row) => {
    if (pending.id && row.id === pending.id) return true
    return Boolean(pending.name) && row.display_name.toLowerCase() === pending.name.toLowerCase()
  })
  if (match) manager.value = match
}

async function loadManagers() {
  if (!store.spec?.product_type) return
  await intake.fetchRecommendedManagers({
    product_type: store.spec.product_type,
    quantity: store.spec.quantity,
  }).catch(() => {})
  syncPendingManager()
}

watch(() => [store.spec?.product_type, store.spec?.quantity], loadManagers)

onMounted(async () => {
  try {
    await store.loadConfig()
    const restored = store.restore()
    const available = (store.config?.products ?? []).filter(item => isPublicCalculatorProduct(item.key))
    const first = available[0]
    if (!restored || !available.some(item => item.key === restored.product_type)) {
      if (first) store.setProduct(first.key)
    }
    await store.refreshPreview()
    await loadManagers()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'The live calculator could not load. Refresh to try again.')
  }
})

function chooseManager(next: RecommendedPrintManager | null) {
  manager.value = next
  if (next) {
    store.rememberManagerSelection({ publicId: '', id: next.id, name: next.display_name })
  } else if (pendingManager.value) {
    store.forgetPendingManagerSelection()
  }
}

async function submit() {
  error.value = ''
  if (!store.spec) { error.value = 'Choose a product to price first.'; return }
  if (Number(store.spec.quantity) < 1) { error.value = 'Enter how many pieces you need.'; return }
  if (store.quantityError) { error.value = store.quantityError; return }
  if (!delivery.value.trim()) { error.value = 'Tell us where to deliver.'; return }

  busy.value = true
  try {
    if (manager.value?.id) {
      store.rememberManagerSelection({ publicId: '', id: manager.value.id, name: manager.value.display_name })
    }
    let artworkRef: { token: string; filename: string } | null = null
    if (artwork.value) {
      const uploaded = await store.uploadGuestArtwork(artwork.value)
      artworkRef = { token: uploaded.artwork_token, filename: uploaded.filename }
    }
    // QA BUG-013 / BUG-023: the address and the "manager has it" claim are
    // stored on the request so every desk sees them.
    const result = await store.requestQuote(store.spec, store.preview, artworkRef, {
      deliveryAddress: delivery.value,
      artworkWithManager: withManager.value && !artworkRef,
    })
    const first = Array.isArray(result.quoteRequests) ? result.quoteRequests[0] ?? null : null
    const assigned = first?.assigned_manager ?? null
    created.value = {
      code: first?.code || first?.request_reference || 'Quote requested',
      id: first?.id ?? null,
      manager: manager.value?.display_name || assigned?.display_name || 'Your manager',
      waitingManager: Boolean(assigned?.is_printy_fallback),
    }
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'We could not send your quote request. Try again.')
  } finally {
    busy.value = false
  }
}

const fileError = ref('')

function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  // QA BUG-024: check the type as well as the size before uploading.
  const problem = artworkFileError(file)
  if (problem) {
    fileError.value = problem
    artwork.value = null
    input.value = ''
    return
  }
  fileError.value = ''
  artwork.value = file
  if (file) withManager.value = false
}

watch(withManager, (value) => { if (value) { artwork.value = null; fileError.value = '' } })
</script>

<template>
  <div>
    <p class="eyebrow">Buyer desk</p>
    <h1 class="mb-6 text-3xl font-bold">Get a price estimate</h1>

    <UiCard v-if="created">
      <h2 class="text-xl font-bold">Quotation requested.</h2>
      <p v-if="created.waitingManager" class="my-3 rounded-xl bg-mint p-3 text-sm">
        No manager is free right now. Your request is queued and we will match one within about 30 minutes. You'll be notified when that happens.
      </p>
      <p v-else class="my-3 text-sm text-ink-2">{{ created.manager }} will send one clear price for your review.</p>
      <p class="text-sm font-bold tabular-nums">{{ created.code }}</p>
      <div class="mt-4 flex flex-wrap gap-2">
        <UiButton v-if="created.id" :to="`/app/buyer/orders/${created.id}?type=request`">Open this quote</UiButton>
        <UiButton to="/app/buyer" tone="outline">Back to orders</UiButton>
      </div>
    </UiCard>

    <template v-else>
      <p v-if="manager" class="mb-4 rounded-xl bg-mint p-3 text-sm">Your selected manager, <strong>{{ manager.display_name }}</strong>, will handle this request.</p>
      <p v-else-if="pendingManager?.name" class="mb-4 rounded-xl bg-mint p-3 text-sm">The manager you picked, <strong>{{ pendingManager.name }}</strong>, will handle this request.</p>

      <UiCard>
        <div v-if="!store.config?.products?.length" class="rounded-xl border border-dashed border-line-strong bg-card/60 p-5 text-sm text-ink-2">
          The live calculator is loading its product list. If this stays empty, refresh to try again.
        </div>
        <template v-else>
          <CalculatorFields />
          <div class="mt-6"><PricePanel /></div>
          <div class="mt-6"><SpeedOptions /></div>
        </template>
      </UiCard>

      <h2 class="mt-8 text-2xl font-bold">Choose your manager</h2>
      <p class="mt-1 text-sm text-ink-2">Your managers rank first. Pick one, or let Printy assign a verified manager.</p>
      <div class="mt-4 grid gap-3 md:grid-cols-3">
        <button type="button" class="rounded-2xl border p-4 text-left" :class="manager === null ? 'border-role bg-role-soft' : 'border-line bg-card'" @click="chooseManager(null)">
          <strong class="block">Let Printy assign</strong>
          <span class="block text-sm text-ink-2">We pick an available verified manager for this job.</span>
        </button>
        <button
          v-for="row in intake.managers"
          :key="row.id"
          type="button"
          class="rounded-2xl border p-4 text-left"
          :class="manager?.id === row.id ? 'border-role bg-role-soft' : 'border-line bg-card'"
          @click="chooseManager(row)"
        >
          <strong class="flex items-center gap-1.5">{{ row.display_name }}<BadgeCheck v-if="row.is_verified" class="h-4 w-4 text-delivered" aria-hidden="true" /></strong>
          <span class="block text-sm text-ink-2">{{ row.brand_name || row.recommendation_reason }}</span>
          <span v-if="row.is_client_manager" class="mt-2 block text-xs font-bold uppercase tracking-wider text-role">Your manager</span>
        </button>
      </div>
      <p v-if="intake.loading" class="mt-3 text-sm text-ink-2">Loading managers…</p>
      <p v-else-if="!intake.managers.length" class="mt-3 text-sm text-ink-2">No recommended manager is available for this job yet. Printy will assign one when you submit.</p>

      <UiCard class="mt-6">
        <p class="eyebrow">Artwork</p>
        <label class="mt-3 block">
          <span class="font-bold">{{ artwork ? artwork.name : 'Choose an artwork file' }}</span>
          <span class="mt-1 block text-xs text-ink-2">{{ ARTWORK_HINT }}</span>
          <input type="file" :accept="ARTWORK_ACCEPT" :disabled="withManager" class="mt-3 block max-w-full text-sm" data-testid="artwork-file" @change="onFile">
        </label>
        <p v-if="fileError" role="alert" class="mt-2 text-xs font-semibold text-red">{{ fileError }}</p>
        <label class="mt-4 flex items-center gap-2 text-sm">
          <input v-model="withManager" type="checkbox" data-testid="artwork-with-manager">
          My manager already has the artwork
        </label>
        <p class="mt-1 text-xs text-ink-2">Not ready? Add it on the quote page before you accept. Your manager approves the artwork before you pay.</p>
      </UiCard>

      <UiCard class="mt-6">
        <label class="field">Deliver to
          <input v-model="delivery" data-testid="deliver-to" maxlength="240" placeholder="Westlands, near Sarit Centre">
          <span class="text-xs font-normal tracking-normal text-ink-2">Area, street or landmark, phone for the rider</span>
        </label>
      </UiCard>

      <UiAlert v-if="error" class="mt-4">{{ error }}</UiAlert>
      <UiButton class="mt-6" :disabled="!canSubmit" @click="submit">{{ busy ? 'Sending…' : 'Request quote' }}</UiButton>
    </template>
  </div>
</template>
