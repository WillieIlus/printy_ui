<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  FlaskConical,
  ShieldAlert,
} from 'lucide-vue-next'
import AdminShell from '~/components/admin/Shell.vue'
import AdminPageHeader from '~/components/admin/PageHeader.vue'
import AdminSection from '~/components/admin/Section.vue'
import AdminStateBlock from '~/components/admin/StateBlock.vue'
import AdminStatusBadge from '~/components/admin/StatusBadge.vue'
import AdminSheet from '~/components/admin/Sheet.vue'
import AdminPayoutExternalSheet from '~/components/admin/PayoutExternalSheet.vue'
import { useAdminDetail } from '~/composables/useAdminDetail'
import { useApi } from '~/composables/useApi'
import { API } from '~/shared/api-paths'
import { getApiErrorMessage } from '~/shared/api'
import { ADMIN_ROOT, humanizeKey, type AdminCrumb } from '~/shared/admin'
import {
  applyRunToPreviewLines,
  blockerText,
  buildSelectionSummary,
  generateIdempotencyToken,
  groupLines,
  groupSelectable,
  isBelowMinimumGroup,
  isGroupBlocked,
  isLineBlocked,
  isUnpreparedJobBlocked,
  mergeRunIntoOutcome,
  nextPollRunIds,
  normalizeMode,
  phoneStatusLabel,
  sanitizeSelection,
  selectableLineIds,
  unpreparedJobBlockedText,
  unpreparedSelectable,
  type PayoutOutcome,
  type PayoutPreview,
  type PayoutPreviewGroup,
  type PayoutPreviewLine,
  type PayoutRunDetail,
  type PayoutUnpreparedJob,
} from '~/shared/payout-run'
import { formatKSh } from '~/utils/money'

definePageMeta({ layout: false, middleware: 'proto-role' })
useHead({ title: 'Payout run · Admin desk' })

const POLL_INTERVAL_MS = 4000

const { api } = useApi()
const {
  data,
  loading,
  refreshing,
  error,
  forbidden,
  load,
  refresh,
  retry,
} = useAdminDetail<PayoutPreview>({
  path: () => API.admin.payoutRun,
})

const crumbs = computed<AdminCrumb[]>(() => [
  { label: 'Admin desk', to: ADMIN_ROOT },
  { label: 'Payout run' },
])

const groups = computed<PayoutPreviewGroup[]>(() => (Array.isArray(data.value?.groups) ? data.value!.groups : []))
const unpreparedJobs = computed<PayoutUnpreparedJob[]>(() => (Array.isArray(data.value?.unprepared_jobs) ? data.value!.unprepared_jobs : []))
const mode = computed(() => normalizeMode(data.value?.mode))
const isLive = computed(() => mode.value === 'live')
const modeLabel = computed(() => (mode.value === 'live' ? 'LIVE' : mode.value === 'sandbox' ? 'SANDBOX' : 'CHECKING MODE'))
const modeDescription = computed(() => {
  if (mode.value === 'live') return 'Live payments. Real money will be sent to recipients.'
  if (mode.value === 'sandbox') return 'Sandbox mode. No live money moves.'
  return 'Reading payment mode from the server.'
})
const availableBalance = computed(() => {
  const value = data.value?.available_balance
  return value === null || value === undefined ? null : value
})
const feeEstimateConfigured = computed(() => Boolean(data.value?.fee_estimate_configured))
const hasEmptyState = computed(() => !loading.value && !error.value && !forbidden.value && !groups.value.length && !unpreparedJobs.value.length)

const expandedGroups = ref<Record<string, boolean>>({})
const selectedPayoutIds = ref<number[]>([])
const selectedJobIds = ref<number[]>([])

watch(data, (preview) => {
  if (!preview) return
  const clean = sanitizeSelection(preview, selectedPayoutIds.value, selectedJobIds.value)
  selectedPayoutIds.value = clean.payoutIds
  selectedJobIds.value = clean.jobIds
})

const summary = computed(() => buildSelectionSummary(data.value, selectedPayoutIds.value, selectedJobIds.value))

function groupKey(group: PayoutPreviewGroup, index: number) {
  return `${group.recipient_id ?? group.recipient?.id ?? 'group'}:${group.currency || 'KES'}:${index}`
}

function groupName(group: PayoutPreviewGroup) {
  return String(group.recipient_name || group.recipient?.name || 'Recipient')
}

function groupPhone(group: PayoutPreviewGroup) {
  return String(group.recipient_phone || group.phone_masked || group.recipient?.phone_masked || '')
}

function groupPhoneStatus(group: PayoutPreviewGroup) {
  return String(group.phone_status || group.recipient?.phone_status || '')
}

function groupTotal(group: PayoutPreviewGroup) {
  return group.total ?? group.total_amount ?? ''
}

function groupRoles(group: PayoutPreviewGroup) {
  return Array.isArray(group.roles) ? group.roles.filter(Boolean).map(role => humanizeKey(role)).join(', ') : ''
}

function groupBlockerText(group: PayoutPreviewGroup) {
  return blockerText(group.blockers)
}

function lineJobLabel(line: PayoutPreviewLine) {
  return String(line.job_code || (line.job_id ? `Job #${line.job_id}` : 'Job'))
}

function lineRoleLabel(line: PayoutPreviewLine) {
  return humanizeKey(line.role || line.recipient_role || '')
}

function lineBlockedReason(line: PayoutPreviewLine, group: PayoutPreviewGroup) {
  return blockerText(line.blockers) || groupBlockerText(group)
}

function toggleExpanded(key: string) {
  expandedGroups.value = { ...expandedGroups.value, [key]: !expandedGroups.value[key] }
}

function toggleLine(line: PayoutPreviewLine, group: PayoutPreviewGroup) {
  if (isLineBlocked(line, group)) return
  const id = Number(line.payout_id)
  if (!Number.isFinite(id) || id <= 0) return
  selectedPayoutIds.value = selectedPayoutIds.value.includes(id)
    ? selectedPayoutIds.value.filter(value => value !== id)
    : [...selectedPayoutIds.value, id]
}

function groupAllSelected(group: PayoutPreviewGroup) {
  const ids = selectableLineIds(group)
  return ids.length > 0 && ids.every(id => selectedPayoutIds.value.includes(id))
}

function groupSomeSelected(group: PayoutPreviewGroup) {
  const ids = selectableLineIds(group)
  return ids.some(id => selectedPayoutIds.value.includes(id)) && !groupAllSelected(group)
}

function toggleGroup(group: PayoutPreviewGroup) {
  const ids = selectableLineIds(group)
  if (!ids.length) return
  if (groupAllSelected(group)) {
    selectedPayoutIds.value = selectedPayoutIds.value.filter(id => !ids.includes(id))
  } else {
    selectedPayoutIds.value = [...new Set([...selectedPayoutIds.value, ...ids])]
  }
}

function jobSelected(job: PayoutUnpreparedJob) {
  return selectedJobIds.value.includes(Number(job.job_id))
}

function toggleJob(job: PayoutUnpreparedJob) {
  if (!unpreparedSelectable(job)) return
  const id = Number(job.job_id)
  if (!Number.isFinite(id) || id <= 0) return
  selectedJobIds.value = selectedJobIds.value.includes(id)
    ? selectedJobIds.value.filter(value => value !== id)
    : [...selectedJobIds.value, id]
}

function jobCode(job: PayoutUnpreparedJob) {
  return String(job.job_code || job.job_reference || `Job #${job.job_id}`)
}

function jobPayeeSummary(job: PayoutUnpreparedJob) {
  const payees = Array.isArray(job.payees) ? job.payees : []
  return payees.map((payee) => {
    const role = humanizeKey(payee.role || 'Payout')
    const name = String(payee.recipient_name || payee.recipient?.name || 'Recipient')
    return `${role} · ${name} · ${formatKSh(payee.amount) || '—'}`
  })
}

// ---- confirm + execute ----------------------------------------------------

const sendSheetOpen = ref(false)
const confirmToken = ref('')
const sending = ref(false)
const sendError = ref('')
const outcomes = ref<PayoutOutcome[]>([])

function openConfirm() {
  if (sending.value || summary.value.sendCount === 0) return
  sendError.value = ''
  confirmToken.value = generateIdempotencyToken('payout-run')
  sendSheetOpen.value = true
}

function closeConfirm() {
  if (sending.value) return
  sendSheetOpen.value = false
  sendError.value = ''
}

function outcomeListFromResponse(response: Record<string, any> | null | undefined): PayoutOutcome[] {
  if (!response) return []
  const list = Array.isArray(response.outcomes)
    ? response.outcomes
    : (Array.isArray(response.results) ? response.results : [])
  return list.filter((item: unknown): item is PayoutOutcome => Boolean(item && typeof item === 'object'))
}

async function confirmSend() {
  if (sending.value) return
  if (summary.value.sendCount === 0) {
    sendError.value = 'Select at least one job first.'
    return
  }
  if (!confirmToken.value) confirmToken.value = generateIdempotencyToken('payout-run')
  sending.value = true
  sendError.value = ''
  const body = {
    payout_ids: summary.value.payoutIds,
    job_ids: summary.value.jobIds,
    idempotency_token: confirmToken.value,
  }
  try {
    const response = await api<Record<string, any>>(API.admin.payoutRunExecute, {
      method: 'POST',
      body,
    })
    const list = outcomeListFromResponse(response)
    outcomes.value = list
    sendSheetOpen.value = false
    const failedPayoutIds: number[] = []
    for (const outcome of list) {
      if (String(outcome.status || '').toLowerCase() !== 'failed') continue
      for (const id of Array.isArray(outcome.payout_ids) ? outcome.payout_ids : []) {
        const numeric = Number(id)
        if (Number.isFinite(numeric) && numeric > 0) failedPayoutIds.push(numeric)
      }
    }
    selectedJobIds.value = []
    selectedPayoutIds.value = [...new Set(failedPayoutIds)]
    await load(true)
    startPolling()
  } catch (err: unknown) {
    sendError.value = getApiErrorMessage(err, "We couldn't send these payouts.")
  } finally {
    sending.value = false
  }
}

// ---- polling ---------------------------------------------------------------

const activeRunIds = ref<number[]>([])
let pollTimer: ReturnType<typeof setTimeout> | null = null

function clearPollTimer() {
  if (pollTimer) {
    clearTimeout(pollTimer)
    pollTimer = null
  }
}

function schedulePoll(delay = POLL_INTERVAL_MS) {
  clearPollTimer()
  if (!nextPollRunIds(outcomes.value).length) return
  if (typeof document !== 'undefined' && document.hidden) return
  pollTimer = setTimeout(() => {
    pollTimer = null
    void pollActiveRuns()
  }, delay)
}

function startPolling() {
  activeRunIds.value = nextPollRunIds(outcomes.value)
  if (!activeRunIds.value.length) {
    clearPollTimer()
    return
  }
  schedulePoll(POLL_INTERVAL_MS)
}

async function pollActiveRuns() {
  if (typeof document !== 'undefined' && document.hidden) return
  const ids = nextPollRunIds(outcomes.value)
  activeRunIds.value = ids
  if (!ids.length) {
    clearPollTimer()
    return
  }
  await Promise.all(ids.map(async (runId) => {
    try {
      const payload = await api<PayoutRunDetail>(API.admin.payoutRunDetail(runId))
      const detail: PayoutRunDetail = {
        ...(payload || {}),
        id: payload?.id ?? payload?.run_id ?? runId,
        run_id: payload?.run_id ?? payload?.id ?? runId,
      }
      outcomes.value = outcomes.value.map(outcome => mergeRunIntoOutcome(outcome, detail))
      applyRunToPreviewLines(data.value, detail)
    } catch {
      // Transient poll error: keep the run active and try again next tick.
    }
  }))
  activeRunIds.value = nextPollRunIds(outcomes.value)
  if (activeRunIds.value.length) schedulePoll(POLL_INTERVAL_MS)
  else clearPollTimer()
}

function onVisibilityChange() {
  if (typeof document === 'undefined') return
  if (document.hidden) {
    clearPollTimer()
    return
  }
  if (nextPollRunIds(outcomes.value).length) schedulePoll(0)
}

onMounted(() => {
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibilityChange)
})

onBeforeUnmount(() => {
  clearPollTimer()
  if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibilityChange)
})

// ---- mark paid externally (e.g. below-minimum groups) ---------------------

const externalSheetOpen = ref(false)
const externalTarget = ref<{ payoutIds: number[]; label: string } | null>(null)
const externalBusy = ref(false)
const externalError = ref('')
const externalTargetLabel = computed(() => externalTarget.value?.label || '')

function openExternalGroup(group: PayoutPreviewGroup) {
  const ids = (Array.isArray(group.payout_ids) ? group.payout_ids : groupLines(group).map(line => line.payout_id))
    .map(Number)
    .filter(id => Number.isFinite(id) && id > 0)
  if (!ids.length) return
  externalTarget.value = { payoutIds: [...new Set(ids)], label: groupName(group) }
  externalError.value = ''
  externalSheetOpen.value = true
}

function closeExternal() {
  if (externalBusy.value) return
  externalSheetOpen.value = false
  externalError.value = ''
}

async function submitExternal(reference: string) {
  if (externalBusy.value) return
  const target = externalTarget.value
  if (!target || !target.payoutIds.length) return
  externalBusy.value = true
  externalError.value = ''
  try {
    await api(API.admin.payoutRunMarkPaidExternally, {
      method: 'POST',
      body: { payout_ids: target.payoutIds, reference },
    })
    externalSheetOpen.value = false
    await load(true)
  } catch (err: unknown) {
    externalError.value = getApiErrorMessage(err, "We couldn't mark these payouts paid externally.")
  } finally {
    externalBusy.value = false
  }
}

function outcomeLabel(outcome: PayoutOutcome) {
  return String(outcome.recipient_name || outcome.recipient || 'Recipient')
}

function outcomeReason(outcome: PayoutOutcome) {
  return String(outcome.reason || blockerText(outcome.blockers) || '')
}

function outcomeKey(outcome: PayoutOutcome, index: number) {
  return `${outcome.run_id ?? outcome.recipient_id ?? outcome.recipient ?? 'outcome'}-${index}`
}
</script>

<template>
  <AdminShell :crumbs="crumbs" :busy="loading || refreshing || sending" @refresh="refresh">
    <AdminPageHeader
      eyebrow="Money"
      title="Payout run"
      description="Pay completed jobs with one M-Pesa B2C send per recipient. Amounts, eligibility and fee estimates come from the server."
    />

    <!-- Always-visible mode banner from the API mode field. -->
    <div
      class="mt-4 flex items-start gap-3 rounded-2xl border p-4 shadow-card"
      :class="isLive
        ? 'border-red/60 bg-red text-white'
        : (mode === 'sandbox' ? 'border-amber/50 bg-amber-soft text-ink' : 'border-line bg-card text-ink-2')"
      role="status"
      aria-live="polite"
      data-testid="payout-mode-banner"
      :data-mode="mode"
    >
      <ShieldAlert v-if="isLive" class="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <FlaskConical v-else-if="mode === 'sandbox'" class="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <AlertTriangle v-else class="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <div class="min-w-0">
        <p class="font-mono text-[11px] font-bold uppercase tracking-[0.18em]">{{ modeLabel }}</p>
        <p class="mt-1 break-words text-sm" :class="isLive ? 'text-white/90' : 'text-ink-2'">{{ modeDescription }}</p>
      </div>
    </div>

    <div class="mb-3 mt-3 flex flex-wrap items-center gap-2 text-xs text-ink-2">
      <span class="rounded-full border border-line bg-card px-2.5 py-1 font-mono text-[10.5px]">Minimum {{ formatKSh(data?.min_amount) || '—' }}</span>
      <span class="rounded-full border border-line bg-card px-2.5 py-1 font-mono text-[10.5px]">Per send cap {{ formatKSh(data?.per_txn_cap) || '—' }}</span>
      <span v-if="availableBalance !== null" class="rounded-full border border-line bg-card px-2.5 py-1 font-mono text-[10.5px]">Available balance {{ formatKSh(availableBalance) || '—' }}</span>
    </div>

    <AdminStateBlock v-if="loading" kind="loading" />
    <AdminStateBlock v-else-if="forbidden" kind="forbidden" :message="error" />
    <AdminStateBlock v-else-if="error" kind="error" :message="error" @retry="retry" />
    <AdminStateBlock
      v-else-if="hasEmptyState"
      kind="empty"
      title="Nothing ready to pay."
      message="Completed jobs ready for payout will appear here."
    />

    <div v-else class="space-y-5">
      <AdminSection
        v-if="groups.length"
        title="Recipients"
        eyebrow="Ready to pay"
        description="One B2C send per recipient. Expand a recipient to choose jobs."
      >
        <ul class="space-y-3" data-testid="payout-groups">
          <li
            v-for="(group, index) in groups"
            :key="groupKey(group, index)"
            class="min-w-0 rounded-2xl border border-line bg-card shadow-card"
            :data-testid="`payout-group-${group.recipient_id ?? index}`"
          >
            <div class="flex items-start gap-2 p-3 sm:p-4">
              <label
                class="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl hover:bg-paper-2"
                :class="!groupSelectable(group) ? 'cursor-not-allowed opacity-50' : ''"
              >
                <span class="sr-only">Select all eligible jobs for {{ groupName(group) }}</span>
                <input
                  type="checkbox"
                  class="h-5 w-5 accent-ink"
                  :checked="groupAllSelected(group)"
                  :indeterminate="groupSomeSelected(group)"
                  :disabled="!groupSelectable(group)"
                  :aria-label="`Select all eligible jobs for ${groupName(group)}`"
                  :data-testid="`payout-group-checkbox-${group.recipient_id ?? index}`"
                  @change="toggleGroup(group)"
                >
              </label>

              <button
                type="button"
                class="min-h-11 min-w-0 flex-1 rounded-xl px-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-role"
                :aria-expanded="Boolean(expandedGroups[groupKey(group, index)])"
                :data-testid="`payout-group-toggle-${group.recipient_id ?? index}`"
                @click="toggleExpanded(groupKey(group, index))"
              >
                <span class="flex min-w-0 flex-wrap items-center gap-2">
                  <span class="break-words text-sm font-bold text-ink">{{ groupName(group) }}</span>
                  <AdminStatusBadge
                    :status="groupPhoneStatus(group) || 'unknown'"
                    :label="phoneStatusLabel(groupPhoneStatus(group))"
                  />
                  <span v-if="groupRoles(group)" class="text-[11px] text-ink-2">{{ groupRoles(group) }}</span>
                </span>
                <span class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-2">
                  <span v-if="groupPhone(group)" class="font-mono">{{ groupPhone(group) }}</span>
                  <span>{{ group.job_count ?? groupLines(group).length }} job{{ (group.job_count ?? groupLines(group).length) === 1 ? '' : 's' }}</span>
                  <span aria-hidden="true">·</span>
                  <span class="font-mono font-semibold text-ink">{{ formatKSh(groupTotal(group)) || '—' }}</span>
                </span>
                <span v-if="isBelowMinimumGroup(group)" class="mt-1 block text-xs font-semibold text-amber">Rolls over to next run</span>
                <span v-else-if="isGroupBlocked(group)" class="mt-1 block break-words text-xs text-red">{{ groupBlockerText(group) || 'Blocked' }}</span>
              </button>

              <span class="mt-2 inline-flex h-8 w-8 shrink-0 items-center justify-center text-ink-3" aria-hidden="true">
                <ChevronDown v-if="expandedGroups[groupKey(group, index)]" class="h-4 w-4" />
                <ChevronRight v-else class="h-4 w-4" />
              </span>
            </div>

            <div v-if="isBelowMinimumGroup(group)" class="border-t border-line px-4 py-3">
              <button
                type="button"
                class="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-line bg-card px-4 text-sm font-semibold text-ink hover:bg-paper-2 disabled:opacity-50 sm:w-auto"
                :disabled="externalBusy && externalTarget?.label === groupName(group)"
                :data-testid="`payout-external-group-${group.recipient_id ?? index}`"
                @click="openExternalGroup(group)"
              >
                Mark paid externally
              </button>
            </div>

            <div v-if="expandedGroups[groupKey(group, index)]" class="border-t border-line px-3 pb-3 pt-2 sm:px-4 sm:pb-4">
              <div v-if="!groupLines(group).length" class="px-1 py-2 text-xs text-ink-2">No jobs in this group.</div>
              <ul v-else class="space-y-2">
                <li v-for="line in groupLines(group)" :key="line.payout_id" class="min-w-0">
                  <label
                    class="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-line bg-paper-2/20 p-3"
                    :class="isLineBlocked(line, group) ? 'cursor-not-allowed opacity-70' : 'hover:bg-paper-2/50'"
                  >
                    <input
                      type="checkbox"
                      class="mt-0.5 h-5 w-5 shrink-0 accent-ink"
                      :checked="selectedPayoutIds.includes(Number(line.payout_id))"
                      :disabled="isLineBlocked(line, group)"
                      :aria-label="`Select ${lineJobLabel(line)} for ${groupName(group)}`"
                      :data-testid="`payout-line-checkbox-${line.payout_id}`"
                      @change="toggleLine(line, group)"
                    >
                    <span class="min-w-0 flex-1">
                      <span class="flex flex-wrap items-center justify-between gap-2">
                        <span class="break-words font-mono text-xs font-semibold text-ink">{{ lineJobLabel(line) }}</span>
                        <AdminStatusBadge :status="line.status" :label="humanizeKey(line.status)" />
                      </span>
                      <span class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-2">
                        <span v-if="lineRoleLabel(line)">{{ lineRoleLabel(line) }}</span>
                        <span class="font-mono font-semibold text-ink">{{ formatKSh(line.amount) || '—' }}</span>
                      </span>
                      <span v-if="lineBlockedReason(line, group)" class="mt-1 block break-words text-xs text-red">
                        {{ lineBlockedReason(line, group) }}
                      </span>
                    </span>
                  </label>
                </li>
              </ul>
            </div>
          </li>
        </ul>
      </AdminSection>

      <AdminSection
        v-if="unpreparedJobs.length"
        title="Unprepared jobs"
        eyebrow="Needs preparing"
        description="Completed jobs with no payout rows yet. They will be prepared when you send."
      >
        <ul class="space-y-3" data-testid="payout-unprepared-jobs">
          <li v-for="job in unpreparedJobs" :key="job.job_id" class="min-w-0">
            <label
              class="flex min-h-11 cursor-pointer items-start gap-3 rounded-2xl border border-line bg-card p-4 shadow-card"
              :class="!unpreparedSelectable(job) ? 'cursor-not-allowed opacity-70' : 'hover:bg-paper-2/40'"
            >
              <input
                type="checkbox"
                class="mt-0.5 h-5 w-5 shrink-0 accent-ink"
                :checked="jobSelected(job)"
                :disabled="!unpreparedSelectable(job)"
                :aria-label="`Select unprepared job ${jobCode(job)}`"
                :data-testid="`payout-unprepared-checkbox-${job.job_id}`"
                @change="toggleJob(job)"
              >
              <span class="min-w-0 flex-1">
                <span class="flex flex-wrap items-center gap-2">
                  <span class="break-words font-mono text-sm font-semibold text-ink">{{ jobCode(job) }}</span>
                  <span class="inline-flex items-center rounded-full border border-amber/30 bg-amber-soft px-2.5 py-1 text-[11px] font-semibold leading-none text-amber">needs preparing</span>
                </span>
                <span v-if="jobPayeeSummary(job).length" class="mt-2 block space-y-0.5">
                  <span v-for="summaryLine in jobPayeeSummary(job)" :key="summaryLine" class="block break-words text-xs text-ink-2">{{ summaryLine }}</span>
                </span>
                <span v-if="isUnpreparedJobBlocked(job) && unpreparedJobBlockedText(job)" class="mt-2 block break-words text-xs text-red">
                  {{ unpreparedJobBlockedText(job) }}
                </span>
              </span>
            </label>
          </li>
        </ul>
      </AdminSection>

      <AdminSection v-if="outcomes.length" title="Send outcomes" eyebrow="Results">
        <ul class="space-y-3" data-testid="payout-outcomes">
          <li
            v-for="(outcome, index) in outcomes"
            :key="outcomeKey(outcome, index)"
            class="min-w-0 rounded-xl border border-line bg-card p-4"
            data-testid="payout-outcome"
          >
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="break-words text-sm font-bold text-ink">{{ outcomeLabel(outcome) }}</p>
                <p class="mt-0.5 font-mono text-xs text-ink-2">{{ formatKSh(outcome.amount) || '—' }}</p>
              </div>
              <AdminStatusBadge :status="outcome.status" :label="humanizeKey(outcome.status)" />
            </div>
            <p v-if="outcomeReason(outcome)" class="mt-2 break-words text-xs text-red">{{ outcomeReason(outcome) }}</p>
            <p v-if="outcome.run_id" class="mt-1 font-mono text-[10px] text-ink-3">Run #{{ outcome.run_id }}</p>
          </li>
        </ul>
      </AdminSection>

      <div
        class="sticky bottom-0 z-20 -mx-4 mt-6 border-t border-line bg-paper/95 px-4 py-3 shadow-card backdrop-blur sm:mx-0 sm:rounded-2xl sm:border"
        data-testid="payout-run-footer"
      >
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div class="min-w-0">
            <p class="font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] text-ink-3">Selected total</p>
            <p class="mt-0.5 break-words font-mono text-lg font-bold text-ink">{{ formatKSh(summary.total) || formatKSh('0') }}</p>
            <p class="text-xs text-ink-2">
              {{ summary.sendCount }} recipient{{ summary.sendCount === 1 ? '' : 's' }} (= {{ summary.sendCount }} send{{ summary.sendCount === 1 ? '' : 's' }})
            </p>
            <p v-if="summary.feeEstimateConfigured" class="text-xs text-ink-2">
              Estimated fee: {{ summary.estimatedFee !== null ? (formatKSh(summary.estimatedFee) || '—') : '—' }}
            </p>
            <p v-else class="text-xs text-ink-2">Fee estimate not configured</p>
          </div>
          <button
            type="button"
            class="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-ink px-5 text-sm font-semibold text-white hover:bg-ink-2 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            :disabled="sending || summary.sendCount === 0"
            data-testid="payout-send-selected"
            @click="openConfirm"
          >
            {{ sending ? 'Sending…' : 'Send selected' }}
          </button>
        </div>
      </div>
    </div>

    <AdminSheet
      :open="sendSheetOpen"
      title="Confirm payout send"
      eyebrow="Send selected"
      description="Review each recipient and amount before sending. The server validates eligibility again."
      :busy="sending"
      :error="sendError"
      sheet-id="payout-run-confirm-sheet"
      @close="closeConfirm"
    >
      <div
        class="rounded-xl border p-3"
        :class="isLive ? 'border-red/50 bg-red text-white' : 'border-amber/40 bg-amber-soft text-ink'"
        data-testid="payout-confirm-mode"
      >
        <p class="font-mono text-[11px] font-bold uppercase tracking-[0.16em]">{{ modeLabel }}</p>
        <p class="mt-0.5 text-xs" :class="isLive ? 'text-white/90' : 'text-ink-2'">{{ modeDescription }}</p>
      </div>

      <ul class="mt-3 space-y-2">
        <li
          v-for="recipient in summary.recipients"
          :key="recipient.key"
          class="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-paper-2/25 px-3 py-2.5"
        >
          <span class="min-w-0 break-words text-sm font-semibold text-ink">{{ recipient.name }}</span>
          <span class="font-mono text-sm font-semibold text-ink">{{ formatKSh(recipient.amount) || '—' }}</span>
        </li>
      </ul>

      <dl class="mt-3 space-y-1.5 text-sm">
        <div class="flex items-center justify-between gap-3">
          <dt class="text-ink-2">Total</dt>
          <dd class="font-mono font-bold text-ink">{{ formatKSh(summary.total) || formatKSh('0') }}</dd>
        </div>
        <div class="flex items-center justify-between gap-3">
          <dt class="text-ink-2">Recipients / sends</dt>
          <dd class="font-semibold text-ink">{{ summary.sendCount }} recipient{{ summary.sendCount === 1 ? '' : 's' }} · {{ summary.sendCount }} send{{ summary.sendCount === 1 ? '' : 's' }}</dd>
        </div>
        <div v-if="summary.feeEstimateConfigured" class="flex items-center justify-between gap-3">
          <dt class="text-ink-2">Estimated fee</dt>
          <dd class="font-mono font-semibold text-ink">{{ summary.estimatedFee !== null ? (formatKSh(summary.estimatedFee) || '—') : '—' }}</dd>
        </div>
        <div v-else class="text-xs text-ink-2">Fee estimate not configured</div>
      </dl>

      <template #footer>
        <button
          type="button"
          class="inline-flex min-h-11 items-center justify-center rounded-xl border border-line bg-card px-4 text-sm font-semibold text-ink hover:bg-paper-2 disabled:opacity-50"
          :disabled="sending"
          @click="closeConfirm"
        >
          Cancel
        </button>
        <button
          type="button"
          class="inline-flex min-h-11 items-center justify-center rounded-xl bg-ink px-4 text-sm font-semibold text-white hover:bg-ink-2 disabled:cursor-not-allowed disabled:opacity-50"
          :disabled="sending || summary.sendCount === 0"
          data-testid="payout-confirm-send"
          @click="confirmSend"
        >
          {{ sending ? 'Sending…' : 'Confirm & send' }}
        </button>
      </template>
    </AdminSheet>

    <AdminPayoutExternalSheet
      :open="externalSheetOpen"
      :recipient-label="externalTargetLabel"
      :busy="externalBusy"
      :error="externalError"
      sheet-id="payout-run-external-sheet"
      @close="closeExternal"
      @submit="submitExternal"
    />
  </AdminShell>
</template>
