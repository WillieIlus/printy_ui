/**
 * Batch 3 item 7: read-only payout and settlement display.
 *
 * Rendered exactly as GET /managed-jobs/<id>/settlement/ returns it: the
 * server's own status label, amounts and message. The UI never computes a
 * payout, never adds amounts and never invents a status. Unknown keys are not
 * guessed at; only the documented fields get a label.
 */

export interface SettlementPayload {
  managed_job_id?: number
  status?: string
  role?: string
  payout_status?: string
  payout_status_label?: string
  disbursement?: string
  automatic_disbursement_available?: boolean
  requires_manual_transfer?: boolean
  disbursed?: boolean
  payout_disbursed?: boolean
  payout_failures?: unknown[]
  message?: string
  expected_production_payout?: string | number | null
  shop_payout?: string | number | null
  expected_manager_payout?: string | number | null
  broker_payout?: string | number | null
  printy_fee?: string | number | null
  [key: string]: unknown
}

export interface SettlementLine {
  key: string
  label: string
  value: string
  money: boolean
}

/** Money fields, in display order, with the label each role reads. */
const MONEY_LABELS: Array<[key: string, label: string]> = [
  ['expected_production_payout', 'Your payout'],
  ['expected_manager_payout', 'Your payout'],
  ['printy_fee', 'Printy fee'],
]

/** Rows of the manager's financial split (detail `settlement` object). */
const SPLIT_LABELS: Array<[key: string, label: string]> = [
  ['client_total', 'Client paid'],
  ['production_cost', 'Production cost'],
  ['shop_payout', 'Printer payout'],
  ['broker_payout', 'Your payout'],
  ['printy_fee', 'Printy fee'],
]

function present(value: unknown): value is string | number {
  return (typeof value === 'string' && value.trim() !== '') || (typeof value === 'number' && Number.isFinite(value))
}

/** The not-available shape the API sends to a role with no settlement view. */
export function settlementAvailable(payload: SettlementPayload | null | undefined): boolean {
  return Boolean(payload && payload.status !== 'not_available' && (payload.payout_status_label || payload.payout_status))
}

export function payoutLines(payload: SettlementPayload | null | undefined): SettlementLine[] {
  if (!payload) return []
  const lines: SettlementLine[] = []
  for (const [key, label] of MONEY_LABELS) {
    const value = payload[key]
    if (present(value)) lines.push({ key, label, value: String(value), money: true })
  }
  return lines
}

export function splitLines(split: Record<string, unknown> | null | undefined): SettlementLine[] {
  if (!split) return []
  return SPLIT_LABELS
    .filter(([key]) => present(split[key]))
    .map(([key, label]) => ({ key, label, value: String(split[key]), money: true }))
}

/** "Yes" / "Not yet" straight from the server flag. */
export function disbursedLabel(payload: SettlementPayload | null | undefined): string {
  if (!payload) return ''
  const flag = payload.payout_disbursed ?? payload.disbursed
  if (flag === undefined || flag === null) return ''
  return flag ? 'Paid out' : 'Not paid out yet'
}

export function disbursementLabel(payload: SettlementPayload | null | undefined): string {
  if (!payload?.disbursement) return ''
  if (payload.disbursement === 'manual') return 'Manual transfer by Printy'
  if (payload.disbursement === 'automatic') return 'Automatic transfer'
  return payload.disbursement
}

/**
 * Batch 4 item 2 (QA BUG-019, display side): the manager's earnings are the
 * settlement endpoint's own figure (expected_manager_payout, else
 * broker_payout), never "client total − production cost". That subtraction
 * showed "Margin 228" while the settlement paid 137 (the Printy fee comes out
 * of the margin). Returns null when the API sent no figure: nothing is guessed.
 */
export interface ManagerEarnings {
  value: string
  status: string
  printyFee: string
}

export function managerEarnings(payload: SettlementPayload | null | undefined): ManagerEarnings | null {
  if (!payload || payload.status === 'not_available') return null
  const value = [payload.expected_manager_payout, payload.broker_payout].find(present)
  if (value === undefined) return null
  return {
    value: String(value),
    status: String(payload.payout_status_label || payload.payout_status || ''),
    printyFee: present(payload.printy_fee) ? String(payload.printy_fee) : '',
  }
}
