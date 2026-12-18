/**
 * Pure helpers for the admin payout-run UI (2.3).
 *
 * Everything here is display/selection bookkeeping over values returned by
 * the API. No eligibility or money amount is derived from client-side rules:
 * blockers/executable flags, amounts and fee estimates come from the server
 * payload; the helpers only total selected API amounts and group them for the
 * confirm sheet.
 */

export interface PayoutBlocker {
  code?: string
  detail?: string
  [key: string]: unknown
}

export type PayoutBlockerInput = PayoutBlocker | string

export interface PayoutPhoneInfo {
  id?: number | null
  name?: string
  phone_masked?: string
  phone_status?: string
  verified?: boolean
  [key: string]: unknown
}

export interface PayoutPreviewLine {
  payout_id: number | string
  job_id?: number | string
  job_code?: string
  amount?: string | number | null
  role?: string
  recipient_role?: string
  status?: string
  run_id?: number | string | null
  receipt?: string
  blockers?: PayoutBlockerInput[]
  selectable?: boolean
  disabled?: boolean
  retained_by_printy?: string | number | null
  [key: string]: unknown
}

export interface PayoutPreviewGroup {
  recipient_id?: number | null
  recipient?: PayoutPhoneInfo
  recipient_name?: string
  recipient_phone?: string
  phone_masked?: string
  phone_status?: string
  roles?: string[]
  currency?: string
  job_count?: number
  payout_count?: number
  payout_ids?: Array<number | string>
  total?: string | number | null
  total_amount?: string | number | null
  lines?: PayoutPreviewLine[]
  blockers?: PayoutBlockerInput[]
  executable?: boolean
  estimated_fee?: string | number | null
  [key: string]: unknown
}

export interface PayoutUnpreparedPayee {
  role?: string
  recipient_id?: number | null
  recipient?: PayoutPhoneInfo
  recipient_name?: string
  recipient_phone?: string
  phone_status?: string
  amount?: string | number | null
  blockers?: PayoutBlockerInput[]
  executable?: boolean
  [key: string]: unknown
}

export interface PayoutUnpreparedJob {
  job_id: number | string
  job_code?: string
  job_reference?: string
  needs_preparing?: boolean
  payees?: PayoutUnpreparedPayee[]
  blockers?: PayoutBlockerInput[]
  executable?: boolean
  estimated_fee?: string | number | null
  retained_by_printy?: string | number | null
  [key: string]: unknown
}

export interface PayoutPreview {
  mode?: string
  fee_estimate_configured?: boolean
  available_balance?: string | number | null
  groups?: PayoutPreviewGroup[]
  unprepared_jobs?: PayoutUnpreparedJob[]
  min_amount?: string | number | null
  per_txn_cap?: string | number | null
  estimated_fee_total?: string | number | null
  total_estimated_fee?: string | number | null
  estimated_fee?: string | number | null
  [key: string]: unknown
}

export interface PayoutOutcomeRun {
  id?: number | string
  run_id?: number | string
  amount?: string | number | null
  total_amount?: string | number | null
  status?: string
  idempotency_key?: string
  b2c_conversation_id?: string
  receipt?: string
  [key: string]: unknown
}

export interface PayoutOutcome {
  recipient?: number | string | null
  recipient_id?: number | null
  recipient_name?: string
  recipient_phone?: string
  phone_status?: string
  roles?: string[]
  amount?: string | number | null
  status?: string
  reason?: string
  blockers?: PayoutBlockerInput[]
  run_id?: number | string | null
  run_ids?: Array<number | string>
  runs?: PayoutOutcomeRun[]
  payout_ids?: Array<number | string>
  [key: string]: unknown
}

export interface PayoutRunDetail extends PayoutOutcomeRun {
  status?: string
  receipt?: string
  payouts?: Array<{
    id?: number | string
    payout_id?: number | string
    status?: string
    receipt?: string
    run_id?: number | string | null
    [key: string]: unknown
  }>
  provider_response?: Record<string, unknown>
  [key: string]: unknown
}

export type CustodyBadgeStatus = 'ready_to_pay' | 'waiting_on_buyer' | 'paid' | 'blocked'

export interface CustodyBadge {
  status: CustodyBadgeStatus
  label: 'Ready to pay' | 'Waiting on buyer' | 'Paid' | 'Blocked'
}

export interface CustodyBadgeRow {
  custody_status?: string
  payment_status?: string
  can_release?: boolean
  payout_hold?: boolean
  release_blockers?: PayoutBlockerInput[]
  payout_badge?: string
  custody_badge?: string
}

/**
 * Custody card badge derived only from API verdict fields, never from client
 * money/eligibility rules.
 */
export function custodyPayBadge(row: CustodyBadgeRow | null | undefined): CustodyBadge {
  const source = row ?? {}
  const explicit = String(source.payout_badge || source.custody_badge || '').trim().toLowerCase()
  if (explicit === 'ready_to_pay' || explicit === 'ready to pay') return { status: 'ready_to_pay', label: 'Ready to pay' }
  if (explicit === 'waiting_on_buyer' || explicit === 'waiting on buyer') return { status: 'waiting_on_buyer', label: 'Waiting on buyer' }
  if (explicit === 'paid') return { status: 'paid', label: 'Paid' }
  if (explicit === 'blocked') return { status: 'blocked', label: 'Blocked' }

  const custodyStatus = String(source.custody_status || '').trim().toLowerCase()
  if (custodyStatus === 'released') return { status: 'paid', label: 'Paid' }
  if (source.can_release === true) return { status: 'ready_to_pay', label: 'Ready to pay' }
  if ((Array.isArray(source.release_blockers) && source.release_blockers.length > 0) || source.payout_hold === true) {
    return { status: 'blocked', label: 'Blocked' }
  }
  return { status: 'waiting_on_buyer', label: 'Waiting on buyer' }
}

export function humanizeCode(value: unknown): string {
  const text = String(value ?? '').trim()
  if (!text) return ''
  return text.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').replace(/^./, char => char.toUpperCase())
}

export function phoneStatusLabel(status: unknown): string {
  const value = String(status ?? '').trim().toLowerCase()
  if (value === 'verified') return 'Phone verified'
  if (value === 'unverified') return 'Phone unverified'
  if (value === 'invalid') return 'Phone invalid'
  if (value === 'missing') return 'No phone'
  return value ? humanizeCode(value) : 'Phone status unknown'
}

export function blockerList(blockers: PayoutBlockerInput[] | null | undefined): PayoutBlocker[] {
  if (!Array.isArray(blockers)) return []
  return blockers
    .filter(item => item !== null && item !== undefined)
    .map(item => (typeof item === 'string' ? { detail: item } : item))
}

export function blockerText(blockers: PayoutBlockerInput[] | null | undefined): string {
  return blockerList(blockers)
    .map(item => String(item.detail || humanizeCode(item.code) || '').trim())
    .filter(Boolean)
    .join(' · ')
}

export function isBelowMinimumGroup(group: PayoutPreviewGroup | null | undefined): boolean {
  if (!group) return false
  return blockerList(group.blockers).some((item) => {
    const code = String(item.code || '').trim().toLowerCase()
    const detail = String(item.detail || '').toLowerCase()
    return code === 'below_minimum' || detail.includes('rolls over to next run') || detail.includes('below minimum')
  })
}

export function isGroupBlocked(group: PayoutPreviewGroup | null | undefined): boolean {
  if (!group) return true
  if (group.executable === false) return true
  return blockerList(group.blockers).length > 0
}

export function isLineBlocked(line: PayoutPreviewLine, group: PayoutPreviewGroup): boolean {
  if (isGroupBlocked(group)) return true
  if (blockerList(line.blockers).length > 0) return true
  if (line.selectable === false || line.disabled === true) return true
  return false
}

export function lineBlockerText(line: PayoutPreviewLine, group?: PayoutPreviewGroup | null): string {
  const own = blockerText(line.blockers)
  if (own) return own
  if (group && isGroupBlocked(group)) return blockerText(group.blockers)
  return ''
}

export function groupLines(group: PayoutPreviewGroup | null | undefined): PayoutPreviewLine[] {
  return Array.isArray(group?.lines) ? group!.lines : []
}

export function selectableLineIds(group: PayoutPreviewGroup): number[] {
  if (isGroupBlocked(group)) return []
  return groupLines(group)
    .filter(line => !isLineBlocked(line, group))
    .map(line => Number(line.payout_id))
    .filter(id => Number.isFinite(id) && id > 0)
}

export function groupSelectable(group: PayoutPreviewGroup): boolean {
  return selectableLineIds(group).length > 0
}

export function isUnpreparedJobBlocked(job: PayoutUnpreparedJob | null | undefined): boolean {
  if (!job) return true
  if (job.executable === false) return true
  if (blockerList(job.blockers).length > 0) return true
  const payees = Array.isArray(job.payees) ? job.payees : []
  if (!payees.length) return true
  return payees.some(payee => blockerList(payee.blockers).length > 0 || payee.executable === false)
}

export function unpreparedJobBlockedText(job: PayoutUnpreparedJob | null | undefined): string {
  if (!job) return ''
  const own = blockerText(job.blockers)
  if (own) return own
  const payees = Array.isArray(job.payees) ? job.payees : []
  return payees
    .map(payee => blockerText(payee.blockers))
    .filter(Boolean)
    .join(' · ')
}

export function unpreparedSelectable(job: PayoutUnpreparedJob | null | undefined): boolean {
  return !isUnpreparedJobBlocked(job)
}

export function normalizeMode(mode: unknown): 'sandbox' | 'live' | 'unknown' {
  const value = String(mode ?? '').trim().toLowerCase()
  if (value === 'live') return 'live'
  if (value === 'sandbox') return 'sandbox'
  return 'unknown'
}

export function amountToCents(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.round(value * 100) : 0
  }
  const text = String(value ?? '').trim().replace(/,/g, '')
  if (!text) return 0
  const match = text.match(/^(-?)(\d+)(?:\.(\d+))?$/)
  if (!match) return 0
  const sign = match[1] === '-' ? -1 : 1
  const whole = Number.parseInt(match[2] || '0', 10)
  const fraction = (match[3] || '').padEnd(2, '0').slice(0, 2)
  const cents = Number.parseInt(fraction || '0', 10)
  return sign * ((whole * 100) + (Number.isFinite(cents) ? cents : 0))
}

export function centsToMoneyString(cents: number): string {
  const normalized = Number.isFinite(cents) ? Math.round(cents) : 0
  const sign = normalized < 0 ? '-' : ''
  const absolute = Math.abs(normalized)
  const whole = Math.floor(absolute / 100)
  const fraction = String(absolute % 100).padStart(2, '0')
  return `${sign}${whole}.${fraction}`
}

export function sumMoneyStrings(values: unknown[]): string {
  return centsToMoneyString(values.reduce<number>((total, value) => total + amountToCents(value), 0))
}

export interface PayoutSelectionRecipient {
  key: string
  recipientId: number | null
  name: string
  phoneStatus: string
  roles: string[]
  currency: string
  amount: string
  amountCents: number
  payoutIds: number[]
  jobIds: number[]
}

export interface PayoutSelectionSummary {
  mode: 'sandbox' | 'live' | 'unknown'
  recipients: PayoutSelectionRecipient[]
  sendCount: number
  total: string
  totalCents: number
  payoutIds: number[]
  jobIds: number[]
  feeEstimateConfigured: boolean
  estimatedFee: string | null
  estimatedFeeCents: number | null
  minAmount: string
  perTxnCap: string
}

function recipientKey(recipientId: number | null | undefined, currency: string | undefined, fallback: string): string {
  const id = Number(recipientId)
  if (Number.isFinite(id) && id > 0) return `recipient:${id}:${currency || 'KES'}`
  return `group:${fallback}:${currency || 'KES'}`
}

function ensureRecipient(
  map: Map<string, PayoutSelectionRecipient>,
  key: string,
  data: {
    recipientId: number | null
    name: string
    phoneStatus: string
    role?: string
    currency: string
  },
): PayoutSelectionRecipient {
  let current = map.get(key)
  if (!current) {
    current = {
      key,
      recipientId: data.recipientId,
      name: data.name || 'Recipient',
      phoneStatus: data.phoneStatus || '',
      roles: [],
      currency: data.currency || 'KES',
      amount: '0.00',
      amountCents: 0,
      payoutIds: [],
      jobIds: [],
    }
    map.set(key, current)
  }
  if (data.name && current.name === 'Recipient') current.name = data.name
  if (data.phoneStatus && !current.phoneStatus) current.phoneStatus = data.phoneStatus
  if (data.role && !current.roles.includes(data.role)) current.roles.push(data.role)
  return current
}

export function sanitizeSelection(
  preview: PayoutPreview | null | undefined,
  payoutIds: Array<number | string>,
  jobIds: Array<number | string>,
) {
  const selectablePayouts = new Set<number>()
  for (const group of preview?.groups ?? []) {
    for (const id of selectableLineIds(group)) selectablePayouts.add(id)
  }
  const selectableJobs = new Set<number>()
  for (const job of preview?.unprepared_jobs ?? []) {
    if (unpreparedSelectable(job)) {
      const id = Number(job.job_id)
      if (Number.isFinite(id) && id > 0) selectableJobs.add(id)
    }
  }
  return {
    payoutIds: [...new Set(payoutIds.map(Number).filter(id => Number.isFinite(id) && selectablePayouts.has(id)))].sort((a, b) => a - b),
    jobIds: [...new Set(jobIds.map(Number).filter(id => Number.isFinite(id) && selectableJobs.has(id)))].sort((a, b) => a - b),
  }
}

export function buildSelectionSummary(
  preview: PayoutPreview | null | undefined,
  selectedPayoutIds: Array<number | string>,
  selectedJobIds: Array<number | string>,
): PayoutSelectionSummary {
  const payoutSet = new Set(selectedPayoutIds.map(Number).filter(Number.isFinite))
  const jobSet = new Set(selectedJobIds.map(Number).filter(Number.isFinite))
  const recipients = new Map<string, PayoutSelectionRecipient>()
  const feeConfigured = Boolean(preview?.fee_estimate_configured)
  const selectedUnpreparedJobIds = new Set<number>()
  let estimatedFeeCents = 0
  let hasFeeValue = false

  ;(preview?.groups ?? []).forEach((group, index) => {
    if (isGroupBlocked(group)) return
    const lines = groupLines(group).filter(line => payoutSet.has(Number(line.payout_id)) && !isLineBlocked(line, group))
    if (!lines.length) return
    const recipientId = Number(group.recipient_id ?? group.recipient?.id)
    const normalizedRecipientId = Number.isFinite(recipientId) && recipientId > 0 ? recipientId : null
    const currency = String(group.currency || 'KES')
    const key = recipientKey(normalizedRecipientId, currency, String(index))
    const name = String(group.recipient_name || group.recipient?.name || '')
    const phoneStatus = String(group.phone_status || group.recipient?.phone_status || '')
    const entry = ensureRecipient(recipients, key, {
      recipientId: normalizedRecipientId,
      name,
      phoneStatus,
      currency,
    })
    for (const line of lines) {
      const id = Number(line.payout_id)
      if (Number.isFinite(id) && !entry.payoutIds.includes(id)) entry.payoutIds.push(id)
      entry.amountCents += amountToCents(line.amount)
      const role = String(line.role || line.recipient_role || '').trim()
      if (role && !entry.roles.includes(role)) entry.roles.push(role)
    }
    if (feeConfigured && group.estimated_fee !== null && group.estimated_fee !== undefined && group.estimated_fee !== '') {
      estimatedFeeCents += amountToCents(group.estimated_fee)
      hasFeeValue = true
    }
  })

  ;(preview?.unprepared_jobs ?? []).forEach((job) => {
    if (!jobSet.has(Number(job.job_id)) || !unpreparedSelectable(job)) return
    const payees = Array.isArray(job.payees) ? job.payees : []
    const jobId = Number(job.job_id)
    if (Number.isFinite(jobId) && jobId > 0) selectedUnpreparedJobIds.add(jobId)
    for (const payee of payees) {
      const recipientId = Number(payee.recipient_id ?? payee.recipient?.id)
      const normalizedRecipientId = Number.isFinite(recipientId) && recipientId > 0 ? recipientId : null
      const currency = 'KES'
      const key = recipientKey(normalizedRecipientId, currency, `job-${job.job_id}-${payee.role || ''}`)
      const entry = ensureRecipient(recipients, key, {
        recipientId: normalizedRecipientId,
        name: String(payee.recipient_name || payee.recipient?.name || ''),
        phoneStatus: String(payee.phone_status || payee.recipient?.phone_status || ''),
        role: String(payee.role || ''),
        currency,
      })
      if (Number.isFinite(jobId) && jobId > 0 && !entry.jobIds.includes(jobId)) entry.jobIds.push(jobId)
      entry.amountCents += amountToCents(payee.amount)
    }
    if (feeConfigured && job.estimated_fee !== null && job.estimated_fee !== undefined && job.estimated_fee !== '') {
      estimatedFeeCents += amountToCents(job.estimated_fee)
      hasFeeValue = true
    }
  })

  const recipientList = [...recipients.values()]
    .filter(item => item.amountCents > 0 || item.payoutIds.length > 0 || item.jobIds.length > 0)
    .map(item => ({ ...item, amount: centsToMoneyString(item.amountCents) }))
    .sort((a, b) => a.name.localeCompare(b.name))
  const totalCents = recipientList.reduce((sum, item) => sum + item.amountCents, 0)
  const payoutIds = [...new Set(recipientList.flatMap(item => item.payoutIds))].sort((a, b) => a - b)
  const jobIds = [...selectedUnpreparedJobIds].sort((a, b) => a - b)
  const estimatedFee = feeConfigured ? (hasFeeValue ? centsToMoneyString(estimatedFeeCents) : null) : null

  return {
    mode: normalizeMode(preview?.mode),
    recipients: recipientList,
    sendCount: recipientList.length,
    total: centsToMoneyString(totalCents),
    totalCents,
    payoutIds,
    jobIds,
    feeEstimateConfigured: feeConfigured,
    estimatedFee,
    estimatedFeeCents: feeConfigured && hasFeeValue ? estimatedFeeCents : null,
    minAmount: String(preview?.min_amount ?? ''),
    perTxnCap: String(preview?.per_txn_cap ?? ''),
  }
}

export const TERMINAL_RUN_STATUSES = ['released', 'failed', 'needs_review', 'cancelled'] as const

export function isTerminalRunStatus(status: unknown): boolean {
  return (TERMINAL_RUN_STATUSES as readonly string[]).includes(String(status ?? '').trim().toLowerCase())
}

export function reasonFromRun(run: PayoutRunDetail | PayoutOutcomeRun | null | undefined): string {
  if (!run) return ''
  const provider = (run as PayoutRunDetail).provider_response
  if (provider && typeof provider === 'object') {
    for (const key of ['error', 'reason', 'rejection_reason']) {
      const value = (provider as Record<string, unknown>)[key]
      if (value) return String(value)
    }
  }
  const reason = (run as Record<string, unknown>).reason
  return reason ? String(reason) : ''
}

export function nextPollRunIds(outcomes: PayoutOutcome[] | null | undefined): number[] {
  const ids: number[] = []
  for (const outcome of Array.isArray(outcomes) ? outcomes : []) {
    if (isTerminalRunStatus(outcome.status)) continue
    const candidates: unknown[] = []
    if (outcome.run_id !== null && outcome.run_id !== undefined && outcome.run_id !== '') candidates.push(outcome.run_id)
    if (Array.isArray(outcome.run_ids)) candidates.push(...outcome.run_ids)
    if (Array.isArray(outcome.runs)) {
      for (const run of outcome.runs) {
        if (run && !isTerminalRunStatus(run.status)) candidates.push(run.run_id ?? run.id)
      }
    }
    for (const value of candidates) {
      const id = Number(value)
      if (Number.isFinite(id) && id > 0 && !ids.includes(id)) ids.push(id)
    }
  }
  return ids
}

export function mergeRunIntoOutcome<T extends PayoutOutcome>(outcome: T, run: PayoutRunDetail): T {
  const runId = Number(run.id ?? run.run_id)
  if (!Number.isFinite(runId)) return outcome
  const matches = Number(outcome.run_id) === runId
    || (Array.isArray(outcome.run_ids) && outcome.run_ids.map(Number).includes(runId))
    || (Array.isArray(outcome.runs) && outcome.runs.some(item => Number(item.run_id ?? item.id) === runId))
  if (!matches) return outcome
  const status = String(run.status || outcome.status || '').trim().toLowerCase()
  const updatedRuns = (Array.isArray(outcome.runs) ? outcome.runs : []).map((item) => {
    if (Number(item.run_id ?? item.id) !== runId) return item
    return {
      ...item,
      status: status || item.status,
      receipt: run.receipt ?? item.receipt,
      amount: run.total_amount ?? item.amount,
      idempotency_key: run.idempotency_key ?? item.idempotency_key,
      b2c_conversation_id: run.b2c_conversation_id ?? item.b2c_conversation_id,
    }
  })
  let aggregateStatus = status || outcome.status || ''
  if (updatedRuns.length > 1) {
    const statuses = updatedRuns.map(item => String(item.status || '').trim().toLowerCase())
    if (statuses.every(value => value === 'released')) aggregateStatus = 'released'
    else if (statuses.some(value => value === 'needs_review')) aggregateStatus = 'needs_review'
    else if (statuses.some(value => value === 'failed')) aggregateStatus = 'failed'
    else if (statuses.some(value => value === 'processing')) aggregateStatus = 'processing'
    else aggregateStatus = statuses[0] || aggregateStatus
  }
  return {
    ...outcome,
    status: aggregateStatus,
    reason: reasonFromRun(run) || outcome.reason || '',
    receipt: run.receipt ?? outcome.receipt,
    runs: updatedRuns,
  }
}

export function applyRunToPreviewLines(preview: PayoutPreview | null | undefined, run: PayoutRunDetail): void {
  if (!preview || !Array.isArray(preview.groups)) return
  const rows = Array.isArray(run.payouts) ? run.payouts : []
  if (!rows.length) return
  const byPayoutId = new Map<number, { status?: string; receipt?: string; run_id?: number | string | null }>()
  for (const row of rows) {
    const id = Number(row.payout_id ?? row.id)
    if (!Number.isFinite(id)) continue
    byPayoutId.set(id, row)
  }
  for (const group of preview.groups) {
    for (const line of groupLines(group)) {
      const id = Number(line.payout_id)
      const row = byPayoutId.get(id)
      if (!row) continue
      if (row.status) line.status = row.status
      if (row.receipt) line.receipt = row.receipt
      if (row.run_id !== undefined && row.run_id !== null) line.run_id = row.run_id
    }
  }
}

export function generateIdempotencyToken(prefix = 'payout-run'): string {
  const cryptoObj = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return `${prefix}-${cryptoObj.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}
