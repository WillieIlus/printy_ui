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
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Check, CloudUpload, FileImage, FileText, Upload, X } from 'lucide-vue-next'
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
  quoteManagerName,
} from '~/shared/quote-flow'
import type { ClientQuoteResponse, QuoteRequestSummary } from '~/shared/types'
import { useClientResponsesStore } from '~/stores/responses'
import { formatKShTotal } from '~/utils/money'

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
const dragOver = ref(false)
const isTouch = ref(false)
const uploadProgress = ref<number | null>(null)
const uploadAborted = ref(false)
const uploadSucceeded = ref(false)
const multiFileNote = ref('')
const thumbnailUrl = ref('')
const inputRef = ref<HTMLInputElement | null>(null)
const abortController = ref<AbortController | null>(null)
const artworkInputId = 'quote-artwork-input'

const latest = computed(() => props.request.latest_response ?? null)
const stage = computed(() => buyerQuoteStage(props.request, props.response))
const gate = computed(() => acceptGate(props.request, props.response))
const artwork = computed(() => props.request.artwork ?? null)
const artworkStatus = computed(() => buyerArtworkStatus(artwork.value))
const artworkIsWithManager = computed(() => String(artwork.value?.state || '') === 'with_manager')
const artworkDisplayStatus = computed(() => {
  const base = artworkStatus.value
  const added = uploadSucceeded.value || Boolean(artwork.value?.files?.length) || artwork.value?.state === 'with_manager'
  if (added && base.tone !== 'action' && base.label !== 'Artwork approved') {
    return { ...base, label: 'Artwork added', tone: 'wait' as const }
  }
  return base
})
const responseId = computed(() => props.response?.id ?? latest.value?.id ?? null)
const total = computed(() => props.response?.price ?? latest.value?.total ?? null)
const sender = computed(() => quoteManagerName(props.request.assigned_manager?.display_name) || 'Your manager')
const artworkOpen = computed(() => ['review', 'price_updated'].includes(stage.value))
const blockReason = computed(() => String(artwork.value?.payment_block_reason ?? ''))
const artworkDone = computed(() => uploadSucceeded.value || (blockReason.value !== ARTWORK_BLOCK_UPLOAD && blockReason.value !== ARTWORK_BLOCK_CHANGES))
const accepted = computed(() => stage.value === 'accepted' || stage.value === 'paid')

const steps = computed(() => [
  { key: 'artwork', label: 'Artwork', done: artworkDone.value },
  { key: 'accept', label: 'Accept', done: accepted.value },
  { key: 'approve', label: 'Manager approves artwork', done: !blockReason.value },
  { key: 'pay', label: 'Pay', done: stage.value === 'paid' },
])

function revokeThumbnail() {
  if (thumbnailUrl.value) URL.revokeObjectURL(thumbnailUrl.value)
  thumbnailUrl.value = ''
}

function setPickedFile(picked: File | null) {
  const problem = artworkFileError(picked)
  fileError.value = problem
  file.value = problem ? null : picked
  revokeThumbnail()
  if (!problem && picked && /\.(png|jpe?g)$/i.test(picked.name) && typeof URL.createObjectURL === 'function') {
    try { thumbnailUrl.value = URL.createObjectURL(picked) } catch { thumbnailUrl.value = '' }
  }
  if (!problem && picked) uploadSucceeded.value = false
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
  uploadAborted.value = true
  abortController.value?.abort()
}

function preventWindowDrop(event: DragEvent) {
  event.preventDefault()
}

onMounted(() => {
  isTouch.value = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
  window.addEventListener('dragover', preventWindowDrop)
  window.addEventListener('drop', preventWindowDrop)
})
onBeforeUnmount(() => {
  window.removeEventListener('dragover', preventWindowDrop)
  window.removeEventListener('drop', preventWindowDrop)
  revokeThumbnail()
  abortController.value?.abort()
})

const fileSizeLabel = computed(() => {
  if (!file.value) return ''
  return `${(file.value.size / (1024 * 1024)).toFixed(1)} MB`
})
const isImageFile = computed(() => /\.(png|jpe?g)$/i.test(file.value?.name || ''))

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

async function uploadArtwork() {
  const picked = file.value
  if (!picked || busy.value) return
  busy.value = 'upload'
  error.value = ''
  notice.value = ''
  uploadAborted.value = false
  uploadProgress.value = 0
  const controller = new AbortController()
  abortController.value = controller
  try {
    const form = new FormData()
    form.append('file', picked)
    form.append('name', picked.name)
    await api(API.quoteRequests.attachments(props.request.id), {
      method: 'POST',
      body: form,
      signal: controller.signal,
      onUploadProgress: (percent) => { uploadProgress.value = percent },
    })
    file.value = null
    uploadSucceeded.value = true
    revokeThumbnail()
    if (inputRef.value) inputRef.value.value = ''
    notice.value = 'Artwork uploaded. Your manager will check it.'
    emit('updated')
  } catch (caught) {
    if (uploadAborted.value || controller.signal.aborted) {
      notice.value = 'Upload cancelled.'
    } else {
      error.value = getApiErrorMessage(caught, 'We could not upload that artwork.')
    }
  } finally {
    busy.value = ''
    abortController.value = null
    uploadProgress.value = null
  }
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
        <span class="tabular-nums line-through">{{ response?.price_updated_old_total != null ? formatKShTotal(response.price_updated_old_total) : '' }}</span>
        → <span class="font-bold tabular-nums">{{ formatKShTotal(response?.price_updated_new_total ?? total ?? 0) }}</span>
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
          :class="artworkDisplayStatus.tone === 'ok' ? 'bg-delivered-soft text-delivered' : artworkDisplayStatus.tone === 'wait' ? 'bg-paper-2 text-ink-2' : 'bg-amber-soft text-amber'"
          data-testid="artwork-status"
        >{{ artworkDisplayStatus.label }}</span>
      </div>
      <p class="mt-2 text-sm text-ink-2">{{ artworkStatus.detail }}</p>
      <ul v-if="artwork?.files?.length && artworkStatus.tone === 'action'" class="mt-2 flex flex-col gap-1 text-sm">
        <li v-for="item in artwork.files" :key="item.id" class="flex items-center gap-2"><FileText class="h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" /><span class="truncate">{{ item.name }}</span></li>
      </ul>

      <!-- Uploading / file selected -->
      <div v-if="artworkOpen && (file || busy === 'upload')" class="mt-3" data-testid="artwork-selected">
        <div class="flex items-center gap-3 rounded-2xl border border-line bg-paper-2/50 p-4">
          <img v-if="thumbnailUrl && isImageFile" :src="thumbnailUrl" alt="" class="h-11 w-11 shrink-0 rounded-lg border border-line object-cover">
          <FileImage v-else-if="isImageFile" class="h-8 w-8 shrink-0 text-role" aria-hidden="true" />
          <FileText v-else class="h-8 w-8 shrink-0 text-role" aria-hidden="true" />
          <div class="min-w-0 flex-1">
            <p class="truncate font-semibold" data-testid="artwork-file-name">{{ file?.name }}</p>
            <p class="text-xs text-ink-2">{{ fileSizeLabel }}</p>
          </div>
          <template v-if="busy !== 'upload'">
            <UiButton tone="ghost" size="sm" data-testid="artwork-remove" @click="removeFile">Remove</UiButton>
            <UiButton tone="outline" size="sm" data-testid="artwork-replace" @click="openPicker">Replace</UiButton>
          </template>
        </div>
        <template v-if="busy === 'upload'">
          <div class="mt-3" aria-live="polite" data-testid="artwork-progress-wrap">
            <div class="h-2 overflow-hidden rounded-full bg-paper-2" role="progressbar" :aria-valuenow="uploadProgress ?? 0" aria-valuemin="0" aria-valuemax="100" aria-label="Upload progress">
              <div class="h-full rounded-full bg-role transition-all" :style="{ width: `${uploadProgress ?? 0}%` }" />
            </div>
            <div class="mt-2 flex items-center justify-between gap-3">
              <p class="text-xs font-semibold text-ink-2">Uploading… {{ uploadProgress ?? 0 }}%</p>
              <UiButton tone="ghost" size="sm" data-testid="artwork-cancel" @click="cancelUpload">Cancel</UiButton>
            </div>
          </div>
        </template>
        <UiButton v-else tone="primary" size="lg" class="mt-3 w-full sm:w-auto" :disabled="!file || Boolean(busy)" data-testid="quote-artwork-upload" @click="uploadArtwork"><Upload class="h-4 w-4" aria-hidden="true" /> Upload artwork</UiButton>
        <p v-if="multiFileNote" role="status" aria-live="polite" class="mt-2 text-xs font-semibold text-ink-2">{{ multiFileNote }}</p>
        <input
          :id="artworkInputId"
          ref="inputRef"
          type="file"
          :accept="ARTWORK_ACCEPT"
          class="sr-only"
          data-testid="quote-artwork-file"
          @change="chooseFile"
        >
      </div>

      <!-- Uploaded (server-confirmed file or manager-has-it claim) -->
      <div v-else-if="artwork?.files?.length || artwork?.state === 'with_manager'" class="mt-3 flex items-center gap-3 rounded-2xl border border-delivered/30 bg-delivered-soft/50 p-4" data-testid="artwork-uploaded">
        <span class="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-delivered text-white"><Check class="h-6 w-6" aria-hidden="true" /></span>
        <div class="min-w-0 flex-1">
          <p class="truncate font-bold">{{ artwork.files?.[0]?.name || 'Your artwork' }}</p>
          <p class="text-sm text-ink-2">Artwork uploaded</p>
        </div>
        <UiButton v-if="artworkOpen && !accepted" tone="outline" size="sm" data-testid="artwork-replace-file" :disabled="Boolean(busy)" @click="openPicker">Replace file</UiButton>
        <input
          :id="artworkInputId"
          ref="inputRef"
          type="file"
          :accept="ARTWORK_ACCEPT"
          class="sr-only"
          data-testid="quote-artwork-file"
          @change="chooseFile"
        >
      </div>

      <!-- Empty drop zone -->
      <div v-else-if="artworkOpen && artworkStatus.tone === 'action'" class="mt-3" data-testid="artwork-dropzone-wrap">
        <label
          :for="artworkInputId"
          tabindex="0"
          role="button"
          aria-label="Choose your artwork file"
          :aria-describedby="`${artworkInputId}-hint`"
          class="flex min-h-[180px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 bg-role-soft/30 px-6 py-8 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-role focus-visible:ring-offset-2 sm:min-h-[220px]"
          :class="fileError ? 'border-red bg-red-soft/40' : dragOver ? 'border-solid border-role bg-role-soft/70' : 'border-dashed border-line-strong hover:border-role hover:bg-role-soft/50'"
          data-testid="artwork-dropzone"
          @keydown="onZoneKeydown"
          @dragenter.prevent="onDragOver"
          @dragover.prevent="onDragOver"
          @dragleave.prevent="dragOver = false"
          @drop="onDrop"
        >
          <CloudUpload
            class="h-12 w-12 text-role"
            :class="dragOver && 'animate-bounce'"
            aria-hidden="true"
          />
          <span class="mt-3 text-lg font-bold" role="status" aria-live="polite">
            {{ dragOver ? 'Drop to upload' : isTouch ? 'Tap to choose your artwork' : 'Drag your artwork here' }}
          </span>
          <span v-if="!isTouch" class="mt-1 text-sm text-ink-2">or click to browse</span>
          <span :id="`${artworkInputId}-hint`" class="mt-3 text-xs text-ink-3">PDF, AI, EPS, PNG or JPG · up to 50 MB</span>
          <input
            :id="artworkInputId"
            ref="inputRef"
            type="file"
            :accept="ARTWORK_ACCEPT"
            class="sr-only"
            data-testid="quote-artwork-file"
            @change="chooseFile"
          >
        </label>
        <p v-if="fileError" role="alert" class="mt-2 text-sm font-semibold text-red" data-testid="artwork-file-error">{{ fileError }}</p>
        <p v-if="multiFileNote" role="status" aria-live="polite" class="mt-1 text-xs font-semibold text-ink-2">{{ multiFileNote }}</p>

        <template v-if="!artworkIsWithManager">
          <div class="mt-4 flex items-center gap-3 text-xs font-bold uppercase tracking-wider text-ink-3" aria-hidden="true">
            <span class="h-px flex-1 bg-line" /> or <span class="h-px flex-1 bg-line" />
          </div>
          <UiButton tone="outline" class="mt-3 w-full sm:w-auto" :disabled="Boolean(busy)" data-testid="quote-artwork-claim" @click="claimWithManager">{{ busy === 'claim' ? 'Saving…' : 'My manager already has it' }}</UiButton>
        </template>
      </div>
    </section>

    <!-- Step 2: accept -->
    <section v-if="['review', 'price_updated', 'expired'].includes(stage)" class="rounded-2xl border border-line bg-card p-4" data-testid="accept-step">
      <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Accept</p>
      <p class="mt-1 text-sm">Accepting locks this price{{ latest?.human_ready_text ? ` and ${latest.human_ready_text.toLowerCase()}` : '' }}. You pay next.</p>
      <div v-if="!confirmAccept" class="mt-3">
        <UiButton tone="primary" :disabled="!gate.allowed || Boolean(busy)" data-testid="accept-quote" @click="confirmAccept = true">Accept {{ total != null ? formatKShTotal(total) : 'quote' }}</UiButton>
      </div>
      <div v-else class="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-role/30 bg-role-soft p-3">
        <p class="w-full text-sm font-semibold">Accept {{ total != null ? formatKShTotal(total) : 'this quote' }}? You cannot change the artwork after this.</p>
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
