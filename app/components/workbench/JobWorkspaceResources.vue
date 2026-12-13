<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { API } from '~/shared/api-paths'
import { getApiErrorMessage, normalizeApiList } from '~/shared/api'
import { deliveryText, type DeliveryLike } from '~/shared/quote-flow'
import { useMpesaStore } from '~/stores/mpesa'
import type { ClientJobFileRecord, CanonicalJobResult, ManagerJobDetailPayload, JobAssignment } from '~/shared/types'
import type { ViewerRole } from '~/shared/vocabulary'

const props = defineProps<{ jobId: number; viewerRole: ViewerRole; actionCode: string }>()
const emit = defineEmits<{ updated: [] }>()
const { api, getMediaUrl } = useApi()
const mpesa = useMpesaStore()
const auth = useAuthStore()
const files = ref<ClientJobFileRecord[]>([])
const canonical = ref<CanonicalJobResult | null>(null)
const assignment = ref<JobAssignment | null>(null)
const artworkClaimed = ref(false)
const pricing = ref<Record<string, unknown> | null>(null)
const error = ref('')
const detailError = ref('')
const notice = ref('')
const busy = ref(false)
const loading = ref(false)
const file = ref<File | null>(null)
const note = ref('')
const phone = ref('')
const paymentStarted = ref(false)
const reviewFileId = ref<number | null>(null)
const openingFileId = ref<number | null>(null)
const mayUploadArtwork = computed(() => props.actionCode === 'upload_artwork' || (props.viewerRole === 'manager' && props.actionCode === 'review_artwork'))
const mayReview = computed(() => props.viewerRole === 'manager' && ['review_artwork', 'approve_artwork'].includes(props.actionCode))
const paymentAction = computed(() => props.viewerRole === 'buyer' && ['pay', 'make_payment', 'pay_job', 'pay_with_mpesa', 'complete_payment'].includes(props.actionCode))
const productionRows = computed(() => {
  const c = canonical.value
  if (!c || props.viewerRole === 'buyer') return []
  const rows: Array<[string, unknown]> = [
    ['Press sheet', c.press_sheet], ['Imposition (up)', c.ups],
    ['Good sheets', c.good_sheets], ['Billed sheets', c.sheets_billed],
  ]
  if (props.viewerRole === 'manager' || props.viewerRole === 'admin') {
    // Batch 4 item 2 (BUG-019): no "Margin" here. It was client total − cost,
    // which is not what the manager is paid; the job card shows the settlement.
    rows.push(['Production cost', pricing.value?.production_cost], ['Client total', pricing.value?.client_total], ['Printer payout', c.printer_payout])
  }
  const spec = c.spec_summary
  if (spec) for (const key of ['quantity', 'paper', 'paper_label', 'gsm', 'size', 'sides', 'colour_mode']) rows.push([key.replaceAll('_', ' '), spec[key]])
  const delivery = c.delivery
  // QA BUG-013: the canonical payload names it `address` (api/canonical_jobs.py
  // _delivery_for_job); reading only `delivery_address` hid it on every desk.
  if (delivery) {
    rows.push(['Deliver to', deliveryText(delivery as DeliveryLike)])
    for (const key of ['courier', 'tracking_reference', 'tracking_number']) rows.push([key.replaceAll('_', ' '), delivery[key]])
  }
  return rows.filter((row): row is [string, string | number] => (typeof row[1] === 'string' && row[1] !== '') || typeof row[1] === 'number')
})
let generation = 0
async function load() {
  const request = ++generation
  loading.value = true
  error.value = ''
  detailError.value = ''
  files.value = []
  canonical.value = null
  assignment.value = null
  artworkClaimed.value = false
  pricing.value = null
  reviewFileId.value = null
  const id = props.jobId
  try {
    const result = await api<ClientJobFileRecord[] | { results: ClientJobFileRecord[] }>(API.managedJobs.files(id))
    if (request === generation) files.value = normalizeApiList(result) as ClientJobFileRecord[]
  } catch (caught) { if (request === generation) error.value = getApiErrorMessage(caught, 'Could not load job files. Retry before reviewing artwork.') }
  if (request !== generation) return
  // Do not even request an internal endpoint for buyers.
  try {
    if (props.viewerRole === 'manager' || props.viewerRole === 'admin') {
      const result = await api<ManagerJobDetailPayload>(API.partner.job(id))
      if (request === generation) { canonical.value = result.canonical ?? null; pricing.value = result.job?.pricing ?? null; artworkClaimed.value = result.job?.artwork_workflow?.claim_state === 'claimed' }
    } else if (props.viewerRole === 'printer') {
      const result = await api<JobAssignment[] | { results: JobAssignment[] }>(API.assignments.list)
      if (request === generation) { assignment.value = (normalizeApiList(result) as JobAssignment[]).find(item => item.managed_job === id) ?? null; canonical.value = assignment.value?.canonical ?? null }
    }
  } catch (caught) { if (request === generation) detailError.value = getApiErrorMessage(caught, 'Production details could not be loaded. No sample values are shown.') }
  if (request === generation) loading.value = false
}
async function upload() {
  if (!file.value || busy.value || !(mayUploadArtwork.value || props.viewerRole === 'printer')) return
  busy.value = true; error.value = ''; notice.value = ''
  try {
    const form = new FormData()
    form.append('file', file.value)
    const proof = props.viewerRole === 'printer'
    if (proof) form.append('file_type', 'proof')
    form.append('note', note.value.trim())
    await api(proof ? API.managedJobs.proofs(props.jobId) : API.managedJobs.artwork(props.jobId), { method: 'POST', body: form })
    file.value = null
    await load()
    notice.value = proof ? 'Production proof uploaded.' : 'Artwork uploaded.'
    emit('updated')
  } catch (caught) { error.value = getApiErrorMessage(caught, 'Upload failed. Your file has not been confirmed.') }
  finally { busy.value = false }
}
function chooseFile(event: Event) {
  const input = event.target as HTMLInputElement
  const picked = input.files?.[0]
  input.value = ''
  error.value = ''
  if (!picked) return
  if (picked.size > 50 * 1024 * 1024 || !/\.(pdf|png|jpe?g|ai|eps|psd)$/i.test(picked.name)) {
    file.value = null; error.value = 'Choose a PDF, PNG, JPG, AI, EPS or PSD file up to 50 MB.'; return
  }
  file.value = picked
}
async function review(approve: boolean) {
  if (!mayReview.value || !reviewFileId.value || busy.value) return
  if (!approve && !note.value.trim()) { error.value = 'Explain the changes needed before requesting a revision.'; return }
  busy.value = true; error.value = ''; notice.value = ''
  try {
    const endpoint = approve ? API.jobFiles.approve(reviewFileId.value) : API.jobFiles.requestRevision(reviewFileId.value)
    await api(endpoint, { method: 'POST', body: { note: note.value.trim() } })
    await load(); notice.value = approve ? 'File approved.' : 'Revision requested.'; emit('updated')
  } catch (caught) { error.value = getApiErrorMessage(caught, 'Could not save the file review.') }
  finally { busy.value = false }
}
async function pay() {
  if (!paymentAction.value || busy.value) return
  if (!/^(?:\+?254|0)[17]\d{8}$/.test(phone.value.trim())) { error.value = 'Enter a valid Kenyan M-Pesa phone number.'; return }
  busy.value = true; error.value = ''
  // Reuse the real server-priced checkout. Never mark a job paid locally.
  try { paymentStarted.value = true; await mpesa.initiate(phone.value.trim(), 0, { managedJobId: props.jobId }) }
  finally { busy.value = false }
}
async function checkPayment() { if (!paymentStarted.value) return; await mpesa.poll(); if (mpesa.phase === 'paid') emit('updated') }
async function managerArtwork(action: 'manager_accept' | 'manager_decline' | 'request_confirmation') {
  if (props.viewerRole !== 'manager' || busy.value) return
  if (action === 'manager_decline' && !note.value.trim()) { error.value = 'Explain why the artwork claim cannot be accepted.'; return }
  busy.value = true; error.value = ''; notice.value = ''
  try {
    await api(action === 'request_confirmation' ? API.managedJobs.artworkConfirmationRequest(props.jobId) : API.managedJobs.artworkWorkflow(props.jobId), {
      method: 'POST', body: action === 'request_confirmation' ? { note: note.value.trim() } : { action, note: note.value.trim(), reason: note.value.trim() },
    })
    await load(); notice.value = 'Artwork decision saved.'; emit('updated')
  } catch (caught) { error.value = getApiErrorMessage(caught, 'Could not save the artwork decision.') }
  finally { busy.value = false }
}
async function reportIssue() {
  if (props.viewerRole !== 'printer' || !assignment.value || busy.value) return
  if (!note.value.trim()) { error.value = 'Describe the production issue first.'; return }
  busy.value = true; error.value = ''; notice.value = ''
  try {
    await api(API.assignments.reportIssue(assignment.value.id), { method: 'POST', body: { note: note.value.trim() } })
    notice.value = 'Production issue reported.'; emit('updated')
  } catch (caught) { error.value = getApiErrorMessage(caught, 'Could not report the production issue.') }
  finally { busy.value = false }
}
function fileUrl(item: ClientJobFileRecord) {
  const raw = item.download_url
  if (!raw || !/^(https?:\/\/|\/[^/])/.test(raw)) return ''
  return getMediaUrl(raw) ?? ''
}

async function openFile(item: ClientJobFileRecord) {
  const url = fileUrl(item)
  if (!url || openingFileId.value) return
  openingFileId.value = item.id
  error.value = ''
  try {
    const target = new URL(url, window.location.origin)
    const apiOrigin = new URL(getMediaUrl('/api/') || '/api/', window.location.origin).origin
    if (target.origin !== apiOrigin && target.origin !== window.location.origin) throw new Error('Unknown file host')
    if (!target.pathname.startsWith('/api/')) throw new Error('Invalid file path')
    const path = target.pathname + target.search
    const load = () => fetch(path, { credentials: 'same-origin', redirect: 'error' })
    let response = await load()
    if (response.status === 401) {
      await auth.refreshSession()
      response = await load()
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const blob = await response.blob()
    const objectUrl = URL.createObjectURL(blob)
    const opened = window.open(objectUrl, '_blank', 'noopener,noreferrer')
    if (!opened) {
      const link = document.createElement('a')
      link.href = objectUrl
      link.download = item.original_filename || 'print-file'
      link.click()
    }
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
  } catch {
    error.value = 'That file could not be opened. Refresh the page and try again; if it continues, ask Printy support to check your file permission.'
  } finally {
    openingFileId.value = null
  }
}
onMounted(load)
watch(() => [props.jobId, props.viewerRole, props.actionCode] as const, () => { file.value = null; paymentStarted.value = false; phone.value = ''; notice.value = ''; note.value = ''; void load() })
</script>

<template>
  <section id="job-resources" class="workspace-resources mt-5 rounded-2xl border border-white/20 bg-white/5 p-4 text-white" aria-label="Job files and production details">
    <div class="flex flex-wrap items-center justify-between gap-2"><h4 class="font-bold">Job workspace</h4><button type="button" class="resource-secondary" :disabled="loading || busy" @click="load">{{ loading ? 'Refreshing…' : 'Refresh details' }}</button></div>
    <p v-if="error" role="alert" class="mt-3 text-sm text-red-200">{{ error }}</p>
    <p v-if="notice" role="status" class="mt-3 text-sm text-green-200">{{ notice }}</p>
    <p v-if="detailError" role="alert" class="mt-3 text-sm text-red-200">{{ detailError }}</p>
    <dl v-if="productionRows.length" class="my-4 grid gap-2 text-sm"><div v-for="[label, value] in productionRows" :key="label" class="flex flex-wrap justify-between gap-2 border-b border-white/10 pb-2"><dt class="capitalize text-white/75">{{ label }}</dt><dd class="break-words font-medium">{{ value }}</dd></div></dl>
    <form v-if="paymentAction" class="my-4 space-y-3" @submit.prevent="pay">
      <label class="block text-sm">M-Pesa phone number<input v-model="phone" type="tel" autocomplete="tel" required placeholder="07…" class="resource-input" /></label>
      <button class="resource-primary" type="submit" :disabled="busy || (paymentStarted && (mpesa.phase === 'pending' || mpesa.phase === 'initiated'))">Send M-Pesa prompt</button>
      <p v-if="paymentStarted && mpesa.phase" role="status" class="text-sm">Payment: {{ mpesa.phase }}<span v-if="mpesa.receipt"> · {{ mpesa.receipt }}</span></p>
      <p v-if="paymentStarted && mpesa.errorMessage" role="alert" class="text-sm text-red-200">{{ mpesa.errorMessage }}</p>
      <button v-if="paymentStarted && mpesa.paymentId" type="button" class="resource-secondary" :disabled="busy" @click="checkPayment">Check payment status</button>
    </form>
    <div v-if="viewerRole === 'manager' && mayReview" class="my-4 flex flex-wrap gap-2">
      <button type="button" class="resource-primary" :disabled="busy" @click="managerArtwork('request_confirmation')">Request buyer sign-off</button>
      <template v-if="artworkClaimed"><button type="button" class="resource-secondary" :disabled="busy" @click="managerArtwork('manager_accept')">Confirm artwork held</button><button type="button" class="resource-secondary" :disabled="busy" @click="managerArtwork('manager_decline')">Decline artwork claim</button></template>
    </div>
    <h5 class="mt-4 text-sm font-semibold">Files & artwork</h5>
    <p v-if="!loading && !files.length && !error" class="mt-2 text-sm text-white/75">No files attached yet.</p>
    <ul class="mt-2 space-y-2"><li v-for="item in files" :key="item.id" class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/5 p-3 text-sm"><span class="min-w-0 break-all">{{ item.original_filename }} · v{{ item.version }} · {{ item.status }}</span><a v-if="fileUrl(item)" :href="fileUrl(item)" target="_blank" rel="noopener noreferrer" class="resource-secondary">Open file ↗</a></li></ul>
    <div v-if="mayReview" class="mt-4"><label class="block text-sm">File to review<select v-model="reviewFileId" class="resource-input"><option :value="null" disabled>Select an artwork file</option><option v-for="item in files.filter(f => f.file_type === 'artwork')" :key="item.id" :value="item.id">{{ item.original_filename }} · v{{ item.version }}</option></select></label></div>
    <label v-if="mayReview || mayUploadArtwork || viewerRole === 'printer'" class="mt-4 block text-sm">{{ mayReview ? 'Review / revision note' : 'Upload note' }}<textarea v-model="note" rows="2" class="resource-input" /></label>
    <div v-if="mayReview" class="mt-3 flex flex-wrap gap-2"><button type="button" class="resource-primary" :disabled="busy || !reviewFileId" @click="review(true)">Approve selected file</button><button type="button" class="resource-secondary" :disabled="busy || !reviewFileId" @click="review(false)">Request revision</button></div>
    <button v-if="viewerRole === 'printer' && assignment" type="button" class="resource-secondary mt-3" :disabled="busy" @click="reportIssue">Report production issue</button>
    <form v-if="mayUploadArtwork || viewerRole === 'printer'" class="mt-4 space-y-3" @submit.prevent="upload"><label class="block text-sm">{{ viewerRole === 'printer' ? 'Attach production / quality check proof' : 'Attach artwork' }}<input type="file" accept=".pdf,.png,.jpg,.jpeg,.ai,.eps,.psd" class="resource-input" :disabled="busy" @change="chooseFile" /></label><p v-if="file" class="break-all text-sm">Selected: {{ file.name }}</p><button type="submit" class="resource-primary" :disabled="busy || !file">{{ busy ? 'Uploading…' : viewerRole === 'printer' ? 'Upload proof' : 'Upload artwork' }}</button></form>
    <p class="mt-4 text-xs leading-relaxed text-white/70">Changes stay on this job. Stage completion is confirmed by the server; file approvals and uploads do not automatically advance production.</p>
  </section>
</template>

<style scoped>
.resource-input{display:block;width:100%;min-height:44px;margin-top:6px;border:1px solid #ffffff40;border-radius:10px;padding:10px;background:#ffffff0c;color:white}.resource-input option{background:#201c18}.resource-primary,.resource-secondary{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:10px 16px;border-radius:24px;font-size:13px;font-weight:600}.resource-primary{background:var(--workflow-accent,#0b7a52);color:white}.resource-secondary{border:1px solid #ffffff40;color:inherit}.resource-primary:disabled,.resource-secondary:disabled{opacity:.5;cursor:not-allowed}
</style>
