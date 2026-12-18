import type { AttentionProjection, AttentionReason } from './types'

const TERMINAL_STATUSES = new Set([
  'completed',
  'paid',
  'cancelled',
  'canceled',
  'disputed',
  'closed',
  'rejected',
  'declined',
  'expired',
  'voided',
  'superseded',
  'archived',
])

const TERMINAL_OVERDUE_LEVELS = new Set(['done', 'cancelled', 'canceled', 'disputed'])

export interface AttentionVisibility {
  completed?: boolean
  status?: string | null
  overdueLevel?: string | null
  example?: boolean
}

/** The server's primary reason for a card (primary_code, falling back to the first reason). */
export function attentionReason(attention?: AttentionProjection | null): AttentionReason | null {
  if (!attention?.needs_you) return null
  const reasons = Array.isArray(attention.reasons) ? attention.reasons : []
  const primary = attention.primary_code
    ? reasons.find(reason => reason.code === attention.primary_code)
    : null
  return primary ?? reasons[0] ?? null
}

/** The server's action label for a card; empty when the server says it needs nobody. */
export function attentionLabel(attention?: AttentionProjection | null): string {
  return String(attentionReason(attention)?.label || '').trim()
}

/**
 * Render the server's answer only. Terminal cards never dot, even if a stale
 * payload still carried needs_you=true; overdue alone never creates a dot
 * because it is never consulted here.
 */
export function showsAttention(attention?: AttentionProjection | null, view: AttentionVisibility = {}): boolean {
  if (!attention?.needs_you) return false
  if (view.example || view.completed) return false
  if (TERMINAL_STATUSES.has(String(view.status || '').toLowerCase())) return false
  if (TERMINAL_OVERDUE_LEVELS.has(String(view.overdueLevel || '').toLowerCase())) return false
  return true
}
