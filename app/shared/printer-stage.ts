/**
 * Printer desk stage helpers (batch 3 item 2, QA BUG-028).
 *
 * QC is the printer's own sign-off: five physical checks plus a production
 * proof on file. The server records only the stage transition ("QC passed"),
 * so the ticks are kept on this device per assignment until QC is passed,
 * and no longer reset on reload.
 */

export const QC_CHECKS = [
  'Colour matches approved proof',
  'Trim & alignment correct',
  'Finishing is clean',
  'Quantity verified',
  'Packed & labelled',
] as const

const QC_KEY = 'printy.printer.qc.v1'

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null
  } catch {
    return null
  }
}

function readAll(): Record<string, boolean[]> {
  const raw = storage()?.getItem(QC_KEY)
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw) as unknown
    return parsed && typeof parsed === 'object' ? parsed as Record<string, boolean[]> : {}
  } catch {
    return {}
  }
}

export function readQcTicks(assignmentId: number | null | undefined): boolean[] {
  const empty = QC_CHECKS.map(() => false)
  if (!assignmentId) return empty
  const saved = readAll()[String(assignmentId)]
  return Array.isArray(saved) ? QC_CHECKS.map((_, index) => saved[index] === true) : empty
}

/** Save ticks for one assignment; `null` clears them (after QC is passed). */
export function writeQcTicks(assignmentId: number | null | undefined, ticks: boolean[] | null): void {
  const store = storage()
  if (!store || !assignmentId) return
  const all = readAll()
  if (ticks) all[String(assignmentId)] = QC_CHECKS.map((_, index) => ticks[index] === true)
  else delete all[String(assignmentId)]
  try {
    store.setItem(QC_KEY, JSON.stringify(all))
  } catch { /* storage is best-effort */ }
}

/* ── proof status (JobFileStatus values from the latest proof file) ────── */

const PROOF_LABELS: Record<string, string> = {
  '': 'No proof uploaded yet',
  none: 'No proof uploaded yet',
  uploaded: 'Proof uploaded',
  proof_uploaded: 'Proof uploaded',
  manager_review: 'Proof uploaded · waiting for manager review',
  under_review: 'Proof uploaded · under review',
  manager_approved: 'Proof approved by the manager',
  proof_approved: 'Proof approved',
  approved: 'Proof approved',
  print_ready: 'Proof approved · print ready',
  manager_rejected: 'Manager asked for a new proof',
  proof_rejected: 'Proof rejected · upload a new one',
  rejected: 'Proof rejected · upload a new one',
  revision_requested: 'Changes requested · upload a new proof',
  replaced: 'Proof replaced',
}

const PROOF_REJECTED = new Set(['manager_rejected', 'proof_rejected', 'rejected', 'revision_requested'])

export function proofStatusLabel(status: unknown): string {
  const key = String(status ?? '').trim().toLowerCase()
  return PROOF_LABELS[key] ?? key.replace(/_/g, ' ')
}

/** A reason QC cannot pass yet, or '' when a usable proof is on file. */
export function proofBlocksQc(status: unknown): string {
  const key = String(status ?? '').trim().toLowerCase()
  if (!key || key === 'none') return 'Upload a production proof before passing the quality check.'
  if (PROOF_REJECTED.has(key)) return 'The last proof was rejected. Upload a new proof before passing the quality check.'
  return ''
}


/** Keep the accepted job's first step in the rail after the server drops it. */
export function stablePrinterStages<T extends { key: string }>(
  stages: T[] | null | undefined,
  acceptedAt: string | null | undefined,
): T[] {
  const rows = stages ?? []
  if (!rows.length || rows.some(stage => stage.key === 'accept')) return rows
  return [{
    key: 'accept',
    label: 'Accept job',
    kind: 'accept',
    state: 'done',
    started_at: acceptedAt ?? null,
    completed_at: acceptedAt ?? null,
    time_taken_minutes: null,
    budget_minutes: 60,
    is_overdue: false,
    start_action: '',
    done_action: 'Accept job',
  } as unknown as T, ...rows]
}
