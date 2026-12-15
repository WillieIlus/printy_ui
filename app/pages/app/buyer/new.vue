<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { BadgeCheck, CloudUpload, FileImage, FileText } from 'lucide-vue-next'
import UiButton from '~/components/UiButton.vue'
import UiCard from '~/components/UiCard.vue'
import UiAlert from '~/components/UiAlert.vue'
import CalculatorFields from '~/components/calculator/CalculatorFields.vue'
import PricePanel from '~/components/calculator/PricePanel.vue'
import SpeedOptions from '~/components/calculator/SpeedOptions.vue'
import { getApiErrorMessage } from '~/shared/api'
import { ARTWORK_ACCEPT, ARTWORK_HINT, artworkFileError, quoteManagerName, waitingForPrintyManager } from '~/shared/quote-flow'
import { useCalculatorStore } from '~/stores/calculator'
import { useIntakeStore } from '~/stores/intake'
import { API } from '~/shared/api-paths'
import { isSpec, normalizeSpec } from '~/shared/calculator-spec'
import { useApi } from '~/composables/useApi'
import type { CalculatorDraft, RecommendedPrintManager } from '~/shared/types'

definePageMeta({ layout: 'buyer', middleware: 'proto-role', key: route => `${route.path}:${route.query.reorder ?? ''}` })
useHead({ title: 'Get a price estimate' })

const store = useCalculatorStore()
const intake = useIntakeStore()
const { api } = useApi()
const reorder = useRoute().query.reorder
const isReorder = reorder !== undefined
const reorderDraft = ref<number | null>(null)
let disposed = false

const manager = ref<RecommendedPrintManager | null>(null)
const delivery = ref('')
const artwork = ref<File | null>(null)
const withManager = ref(false)
const error = ref('')
const busy = ref(false)
const fileError = ref('')
const dragOver = ref(false)
const isTouch = ref(false)
const inputRef = ref<HTMLInputElement | null>(null)
const thumbnailUrl = ref('')
const multiFileNote = ref('')
const uploadProgress = ref<number | null>(null)
const uploadAbort = ref<AbortController | null>(null)
const submitPhase = ref<'' | 'uploading' | 'sending'>('')
const created = ref<{ code: string; id: number | null; manager: string; waitingManager: boolean } | null>(null)
const pendingManager = computed(() => isReorder ? null : store.pendingManagerSelection())

// A change to the form invalidates the old price even during the preview debounce.
const currentPreview = computed(() => store.previewStatus === 'ready'
  && JSON.stringify(store.spec) === JSON.stringify(store.previewSpec))
const canSubmit = computed(() => Boolean(store.spec) && Number(store.spec?.quantity) > 0
  && !store.quantityError && !store.paperError && delivery.value.trim().length > 0 && !busy.value
  && (!isReorder || currentPreview.value))
const calculatorSummary = computed(() => {
  const spec = store.spec
  if (!spec) return 'Tap to choose a product'
  const label = store.config?.products?.find(product => product.key === spec.product_type)?.label || 'Print job'
  const quantity = Number(spec.quantity)
  const pieces = Number.isFinite(quantity) && quantity > 0 ? ` · ${quantity.toLocaleString('en-KE')} pieces` : ''
  const price = store.previewStatus === 'ready' ? String(store.preview?.display_price_text || '').trim() : ''
  return `${label}${pieces}${price ? ` · ${price}` : ''} — tap to change product, paper or quantity`
})

let refreshTimer: ReturnType<typeof setTimeout> | null = null
function queueRefresh() {
  if (refreshTimer) clearTimeout(refreshTimer)
  refreshTimer = setTimeout(() => { store.refreshPreview().catch(() => {}) }, 250)
}

watch(() => store.spec, () => { if (store.configStatus === 'ready' && (!isReorder || reorderDraft.value)) queueRefresh() }, { deep: true })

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

watch(() => [store.spec?.product_type, store.spec?.quantity], () => {
  if (!isReorder || reorderDraft.value) void loadManagers()
})

onBeforeUnmount(() => {
  disposed = true
  if (refreshTimer) clearTimeout(refreshTimer)
  window.removeEventListener('dragover', preventWindowDrop)
  window.removeEventListener('drop', preventWindowDrop)
  revokeThumbnail()
  uploadAbort.value?.abort()
})

onMounted(async () => {
  isTouch.value = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
  window.addEventListener('dragover', preventWindowDrop)
  window.addEventListener('drop', preventWindowDrop)
  try {
    await store.loadConfig()
    if (disposed) return
    if (isReorder) {
      if (typeof reorder !== 'string' || !/^[1-9]\d*$/.test(reorder)) {
        error.value = 'This reorder link is not valid.'
        return
      }
      const draft = await api<CalculatorDraft>(API.quoteDrafts.detail(reorder))
      if (disposed) return
      const inputs = draft.calculator_inputs_snapshot
      if (draft.id !== Number(reorder) || !draft.source_job_id || draft.raw_status !== 'draft'
        || draft.generated_request_ids?.length || !isSpec(inputs) || !Number.isSafeInteger(inputs.quantity) || inputs.quantity < 1) {
        error.value = 'This quote is no longer available to reorder.'
        return
      }
      const product = store.selectableProducts.find(p => p.key === inputs.product_type)
      if (!product) {
        error.value = 'This product is not available for reorder right now.'
        return
      }
      // Keep the saved choices, without adding today's product defaults or past prices.
      store.setQuantityError('')
      store.spec = normalizeSpec(inputs, { ...product, defaults: {} }, store.config)
      await store.refreshPreview()
      if (disposed) return
      reorderDraft.value = draft.id
      await loadManagers()
      return
    }
    store.restoreSelection()
    await store.refreshPreview()
    await loadManagers()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'The live calculator could not load. Refresh to try again.')
  }
})

function chooseManager(next: RecommendedPrintManager | null) {
  manager.value = next
  if (isReorder) return
  if (next) {
    store.rememberManagerSelection({ publicId: '', id: next.id, name: next.display_name })
  } else if (pendingManager.value) {
    store.forgetPendingManagerSelection()
  }
}

async function submit() {
  if (busy.value || (isReorder && !canSubmit.value)) return
  error.value = ''
  if (!store.spec) { error.value = 'Choose a product to price first.'; return }
  if (Number(store.spec.quantity) < 1) { error.value = 'Enter how many pieces you need.'; return }
  if (store.quantityError) { error.value = store.quantityError; return }
  if (!delivery.value.trim()) { error.value = 'Tell us where to deliver.'; return }

  busy.value = true
  error.value = ''
  try {
    if (!isReorder && manager.value?.id) {
      store.rememberManagerSelection({ publicId: '', id: manager.value.id, name: manager.value.display_name })
    }
    let artworkRef: { token: string; filename: string } | null = null
    if (artwork.value) {
      submitPhase.value = 'uploading'
      uploadProgress.value = 0
      const controller = new AbortController()
      uploadAbort.value = controller
      const uploaded = await store.uploadGuestArtwork(
        artwork.value,
        percent => { uploadProgress.value = percent },
        controller.signal,
      )
      artworkRef = { token: uploaded.artwork_token, filename: uploaded.filename }
      submitPhase.value = 'sending'
      uploadProgress.value = null
    } else {
      submitPhase.value = 'sending'
    }
    // QA BUG-013 / BUG-023: the address and the "manager has it" claim are
    // stored on the request so every desk sees them.
    const result = await store.requestQuote(store.spec, store.preview, artworkRef, {
      reorder: reorderDraft.value ? {
        draftId: reorderDraft.value,
        manager: manager.value ? { id: manager.value.id, publicId: '', name: manager.value.display_name } : null,
      } : undefined,
      deliveryAddress: delivery.value,
      artworkWithManager: withManager.value && !artworkRef,
    })
    const first = Array.isArray(result.quoteRequests) ? result.quoteRequests[0] ?? null : null
    const assigned = first?.assigned_manager ?? null
    created.value = {
      code: first?.code || first?.request_reference || 'Quote requested',
      id: first?.id ?? null,
      manager: quoteManagerName(assigned?.display_name || manager.value?.display_name) || 'Your manager',
      waitingManager: first ? waitingForPrintyManager(first) : false,
    }
  } catch (caught) {
    const aborted = (caught as { name?: string })?.name === 'AbortError'
    error.value = aborted ? 'Upload cancelled.' : getApiErrorMessage(caught, 'We could not send your quote request. Try again.')
  } finally {
    busy.value = false
    submitPhase.value = ''
    uploadProgress.value = null
    uploadAbort.value = null
  }
}

function revokeThumbnail() {
  if (thumbnailUrl.value) URL.revokeObjectURL(thumbnailUrl.value)
  thumbnailUrl.value = ''
}

function setPickedFile(picked: File | null) {
  const problem = artworkFileError(picked)
  fileError.value = problem
  artwork.value = problem ? null : picked
  revokeThumbnail()
  if (!problem && picked && /\.(png|jpe?g)$/i.test(picked.name) && typeof URL.createObjectURL === 'function') {
    try { thumbnailUrl.value = URL.createObjectURL(picked) } catch { thumbnailUrl.value = '' }
  }
  if (!problem && picked) withManager.value = false
}

function chooseFile(event: Event) {
  const input = event.target as HTMLInputElement
  setPickedFile(input.files?.[0] ?? null)
  if (fileError.value) input.value = ''
}

function openPicker() {
  if (busy.value) return
  inputRef.value?.click()
}

function onZoneKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    openPicker()
  }
}

function onDragOver(event: DragEvent) {
  event.preventDefault()
  if (!busy.value) dragOver.value = true
}

function onDrop(event: DragEvent) {
  event.preventDefault()
  dragOver.value = false
  if (busy.value) return
  const files = Array.from(event.dataTransfer?.files ?? [])
  if (!files.length) return
  multiFileNote.value = files.length > 1 ? 'Only the first file was used.' : ''
  setPickedFile(files[0] ?? null)
}

function removeFile() {
  setPickedFile(null)
  multiFileNote.value = ''
  if (inputRef.value) inputRef.value.value = ''
}

function cancelUpload() {
  uploadAbort.value?.abort()
}

function preventWindowDrop(event: DragEvent) {
  event.preventDefault()
}

const fileSizeLabel = computed(() => {
  if (!artwork.value) return ''
  return `${(artwork.value.size / (1024 * 1024)).toFixed(1)} MB`
})
const isImageFile = computed(() => /\.(png|jpe?g)$/i.test(artwork.value?.name || ''))

watch(withManager, (value) => {
  if (value) {
    artwork.value = null
    fileError.value = ''
    multiFileNote.value = ''
    revokeThumbnail()
    if (inputRef.value) inputRef.value.value = ''
  }
})
</script>

<template>
  <div>
    <p class="eyebrow">Buyer desk</p>
    <h1 class="mb-6 text-3xl font-bold">Get a price estimate</h1>

    <UiCard v-if="isReorder && !reorderDraft">
      <p v-if="error" role="alert">{{ error }}</p>
      <p v-else role="status">Checking your new price…</p>
      <UiButton v-if="error" class="mt-4" to="/app/buyer" tone="outline">Back to orders</UiButton>
    </UiCard>
    <UiCard v-else-if="created">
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
      <p v-if="isReorder" class="mb-4 text-sm text-ink-2">Check the details and the new price before you request a quote. Artwork from the previous job isn’t copied.</p>
      <p v-if="manager" class="mb-4 rounded-xl bg-mint p-3 text-sm">Your selected manager, <strong>{{ manager.display_name }}</strong>, will handle this request.</p>
      <p v-else-if="pendingManager?.name" class="mb-4 rounded-xl bg-mint p-3 text-sm">The manager you picked, <strong>{{ pendingManager.name }}</strong>, will handle this request.</p>

      <details class="group rounded-2xl border border-line bg-card shadow-card" data-testid="buyer-calculator-fold">
        <summary class="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-5 py-4 [&::-webkit-details-marker]:hidden">
          <span class="min-w-0">
            <span class="block font-bold">Calculator</span>
            <span class="mt-0.5 block truncate text-xs text-ink-2">{{ calculatorSummary }}</span>
          </span>
          <span class="shrink-0 text-xs font-bold uppercase tracking-wider text-role group-open:hidden">Open</span>
          <span class="hidden shrink-0 text-xs font-bold uppercase tracking-wider text-ink-2 group-open:inline">Close</span>
        </summary>
        <div class="border-t border-line p-5">
          <div v-if="!store.selectableProducts.length" class="rounded-xl border border-dashed border-line-strong bg-card/60 p-5 text-sm text-ink-2">
            {{ store.configStatus === 'ready' ? 'No product can be priced right now. Check back shortly.' : 'The live calculator is loading its product list. If this stays empty, refresh to try again.' }}
          </div>
          <template v-else>
            <CalculatorFields />
            <div class="mt-6"><PricePanel /></div>
            <div class="mt-6"><SpeedOptions /></div>
          </template>
        </div>
      </details>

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
      <p v-else-if="!intake.managers.length" class="mt-3 text-sm text-ink-2">No recommended manager is available for this job yet. You can still request a quote.</p>

      <UiCard class="mt-6">
        <p class="eyebrow">Artwork</p>

        <div v-if="artwork && !withManager" class="mt-3" data-testid="artwork-selected">
          <div class="flex items-center gap-3 rounded-2xl border border-line bg-paper-2/50 p-4">
            <img v-if="thumbnailUrl && isImageFile" :src="thumbnailUrl" alt="" class="h-14 w-14 shrink-0 rounded-lg border border-line object-cover">
            <FileImage v-else-if="isImageFile" class="h-9 w-9 shrink-0 text-role" aria-hidden="true" />
            <FileText v-else class="h-9 w-9 shrink-0 text-role" aria-hidden="true" />
            <div class="min-w-0 flex-1">
              <p class="truncate font-bold" data-testid="artwork-file-name">{{ artwork.name }}</p>
              <p class="text-xs text-ink-2">{{ fileSizeLabel }}</p>
            </div>
            <template v-if="submitPhase !== 'uploading'">
              <UiButton tone="ghost" size="sm" data-testid="artwork-remove" :disabled="busy" @click="removeFile">Remove</UiButton>
              <UiButton tone="outline" size="sm" data-testid="artwork-replace" :disabled="busy" @click="openPicker">Replace</UiButton>
            </template>
          </div>
          <div v-if="submitPhase === 'uploading'" class="mt-3" aria-live="polite" data-testid="artwork-progress-wrap">
            <div class="h-2 overflow-hidden rounded-full bg-paper-2" role="progressbar" :aria-valuenow="uploadProgress ?? 0" aria-valuemin="0" aria-valuemax="100" aria-label="Upload progress">
              <div class="h-full rounded-full bg-role transition-all" :style="{ width: `${uploadProgress ?? 0}%` }" />
            </div>
            <div class="mt-2 flex items-center justify-between gap-3">
              <p class="text-xs font-semibold text-ink-2">Uploading… {{ uploadProgress ?? 0 }}%</p>
              <UiButton tone="ghost" size="sm" data-testid="artwork-cancel" @click="cancelUpload">Cancel</UiButton>
            </div>
          </div>
          <p v-if="multiFileNote" role="status" aria-live="polite" class="mt-2 text-xs font-semibold text-ink-2">{{ multiFileNote }}</p>
          <input
            id="buyer-artwork-input"
            ref="inputRef"
            type="file"
            :accept="ARTWORK_ACCEPT"
            class="sr-only"
            data-testid="artwork-file"
            :disabled="busy"
            @change="chooseFile"
          >
        </div>

        <div v-else-if="withManager" class="mt-3 flex flex-wrap items-center gap-3 rounded-2xl border border-delivered/30 bg-delivered-soft/50 p-4" data-testid="artwork-with-manager-note">
          <span class="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-delivered text-white" aria-hidden="true">✓</span>
          <div class="min-w-0 flex-1">
            <p class="font-bold">Your manager already has the artwork</p>
            <p class="text-xs text-ink-2">You can add a file later on the quote page before you accept.</p>
          </div>
          <UiButton tone="outline" size="sm" :disabled="busy" @click="withManager = false">Upload a file instead</UiButton>
        </div>

        <div v-else class="mt-3" data-testid="artwork-dropzone-wrap">
          <label
            for="buyer-artwork-input"
            tabindex="0"
            role="button"
            aria-label="Choose your artwork file"
            aria-describedby="buyer-artwork-hint"
            class="flex min-h-[170px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 bg-role-soft/30 px-6 py-7 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-role focus-visible:ring-offset-2 sm:min-h-[200px]"
            :class="fileError ? 'border-red bg-red-soft/40' : dragOver ? 'border-solid border-role bg-role-soft/70' : 'border-dashed border-line-strong hover:border-role hover:bg-role-soft/50'"
            data-testid="artwork-dropzone"
            @keydown="onZoneKeydown"
            @dragenter.prevent="onDragOver"
            @dragover.prevent="onDragOver"
            @dragleave.prevent="dragOver = false"
            @drop="onDrop"
          >
            <CloudUpload class="h-11 w-11 text-role" :class="dragOver && 'animate-bounce'" aria-hidden="true" />
            <span class="mt-3 text-lg font-bold" role="status" aria-live="polite">
              {{ dragOver ? 'Drop to upload' : isTouch ? 'Tap to choose your artwork' : 'Drag your artwork here' }}
            </span>
            <span v-if="!isTouch" class="mt-1 text-sm text-ink-2">or click to browse</span>
            <span id="buyer-artwork-hint" class="mt-3 text-xs text-ink-3">{{ ARTWORK_HINT }}</span>
            <input
              id="buyer-artwork-input"
              ref="inputRef"
              type="file"
              :accept="ARTWORK_ACCEPT"
              class="sr-only"
              data-testid="artwork-file"
              :disabled="busy"
              @change="chooseFile"
            >
          </label>
          <p v-if="fileError" role="alert" class="mt-2 text-sm font-semibold text-red" data-testid="artwork-file-error">{{ fileError }}</p>
          <p v-if="multiFileNote" role="status" aria-live="polite" class="mt-1 text-xs font-semibold text-ink-2">{{ multiFileNote }}</p>
          <div class="mt-4 flex items-center gap-3 text-xs font-bold uppercase tracking-wider text-ink-3" aria-hidden="true">
            <span class="h-px flex-1 bg-line" /> or <span class="h-px flex-1 bg-line" />
          </div>
          <UiButton
            tone="outline"
            class="mt-3 w-full sm:w-auto"
            data-testid="artwork-with-manager"
            :disabled="busy"
            @click="withManager = true"
          >My manager already has it</UiButton>
        </div>

        <p class="mt-3 text-xs text-ink-2">Not ready? Add it on the quote page before you accept. Your manager approves the artwork before you pay.</p>
      </UiCard>

      <UiCard class="mt-6">
        <label class="field">Deliver to
          <input v-model="delivery" data-testid="deliver-to" maxlength="240" placeholder="Westlands, near Sarit Centre">
          <span class="text-xs font-normal tracking-normal text-ink-2">Area, street or landmark, phone for the rider</span>
        </label>
      </UiCard>

      <UiAlert v-if="error" class="mt-4">{{ error }}</UiAlert>
      <div v-if="submitPhase === 'uploading'" class="mt-4 max-w-md" aria-live="polite" data-testid="submit-progress-wrap">
        <div class="h-2 overflow-hidden rounded-full bg-paper-2" role="progressbar" :aria-valuenow="uploadProgress ?? 0" aria-valuemin="0" aria-valuemax="100" aria-label="Artwork upload progress">
          <div class="h-full rounded-full bg-role transition-all" :style="{ width: `${uploadProgress ?? 0}%` }" />
        </div>
        <div class="mt-2 flex items-center justify-between gap-3">
          <p class="text-xs font-semibold text-ink-2">Uploading artwork… {{ uploadProgress ?? 0 }}%</p>
          <UiButton tone="ghost" size="sm" data-testid="submit-cancel" @click="cancelUpload">Cancel</UiButton>
        </div>
      </div>
      <p v-if="submitPhase === 'sending'" class="mt-3 text-sm font-semibold text-ink-2" role="status" aria-live="polite" data-testid="submit-sending">
        Sending your request to your manager…
      </p>
      <UiButton class="mt-6" :disabled="!canSubmit" data-testid="request-quote-submit" @click="submit">
        {{ submitPhase === 'uploading' ? `Uploading artwork… ${uploadProgress ?? 0}%` : busy ? 'Sending…' : 'Request quote' }}
      </UiButton>
    </template>
  </div>
</template>
