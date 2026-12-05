/**
 * Delivery handover (backend jobs/handover.py, "Prompt 7").
 *
 * The printer (or the manager) marks a finished job dispatched and records a
 * handover code that travels with the parcel. The buyer completes the job by
 * typing the same code ("I received it"). The server stores and compares the
 * code; it is never serialized back, so the UI only validates the shape
 * before sending and maps the server's stable error codes to plain words.
 */
import { getApiErrorCode, getApiErrorPayload } from '~/shared/api'

export const HANDOVER_CODE_MIN_LENGTH = 4
export const HANDOVER_CODE_MAX_LENGTH = 12

/** Managed-job statuses the dispatch endpoint accepts (delivery_services.py). */
export const DISPATCHABLE_STATUSES = ['in_production', 'finishing', 'ready'] as const

/** Card next-action codes that must carry `handover_code` (action_resolver.py). */
export const HANDOVER_ACTION_CODES = ['mark_dispatched', 'coordinate_delivery', 'confirm_delivery'] as const

export const HANDOVER_COMPLETE_MESSAGE = 'Your job is complete.'

/** Same normalisation as the server: letters and digits only, upper case. */
export function normalizeHandoverCode(raw: unknown): string {
  return String(raw ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase()
}

/** Returns an error sentence, or '' when the code can be sent. */
export function handoverCodeProblem(raw: unknown): string {
  const code = normalizeHandoverCode(raw)
  if (!code) return 'Enter the handover code.'
  if (code.length < HANDOVER_CODE_MIN_LENGTH || code.length > HANDOVER_CODE_MAX_LENGTH) {
    return `The handover code must have ${HANDOVER_CODE_MIN_LENGTH} to ${HANDOVER_CODE_MAX_LENGTH} letters or digits.`
  }
  return ''
}

export function canMarkDispatched(status: unknown): boolean {
  return (DISPATCHABLE_STATUSES as readonly string[]).includes(String(status ?? '').toLowerCase())
}

export function requiresHandoverCode(actionCode: unknown, params?: Record<string, unknown> | null): boolean {
  if (params && params.requires_handover_code === true) return true
  return (HANDOVER_ACTION_CODES as readonly string[]).includes(String(actionCode ?? ''))
}

/** A short random code for the printer to write on the parcel (no 0/O/1/I). */
export function suggestHandoverCode(random: () => number = Math.random): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let out = ''
  for (let index = 0; index < 6; index += 1) out += alphabet[Math.floor(random() * alphabet.length) % alphabet.length]
  return `${out.slice(0, 3)}-${out.slice(3)}`
}

/** The server's stable handover error code, if the failure carries one. */
export function handoverErrorCode(error: unknown): string {
  return getApiErrorCode(error) || ''
}

export const HANDOVER_ERROR_COPY: Record<string, string> = {
  handover_code_required: 'Enter the handover code that goes with the parcel.',
  handover_code_invalid: `The handover code must have ${HANDOVER_CODE_MIN_LENGTH} to ${HANDOVER_CODE_MAX_LENGTH} letters or digits.`,
  handover_locked: 'Too many wrong codes. This job is locked. Contact Printy support to complete it.',
}

/**
 * Prefer the server's own sentence (it carries "N attempt(s) left" for a
 * mismatch); fall back to our copy for the stable code.
 */
export function handoverErrorMessage(error: unknown, fallback: string): string {
  const code = handoverErrorCode(error)
  if (code === 'handover_locked') return HANDOVER_ERROR_COPY.handover_locked!
  const detail = getApiErrorPayload(error)?.detail
  if (typeof detail === 'string' && detail.trim()) return detail.trim()
  return HANDOVER_ERROR_COPY[code] || fallback
}
