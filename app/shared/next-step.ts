import type { NextStep } from '~/shared/types'

export type StatusBadgeVariant = 'needs-you' | 'waiting' | 'done' | 'neutral'

export interface NextStepLineView {
  variant: StatusBadgeVariant
  badge: string
  text: string
  to?: string
  overdue: boolean
}

type Dict = Record<string, unknown>

function obj(value: unknown): Dict | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Dict : null
}

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

/**
 * Read the server's next-step projection from a list row or a card envelope.
 * The UI never derives the owner or the action; it only chooses a presentation.
 */
export function readNextStep(payload: unknown): NextStep | null {
  const source = obj(payload)
  if (!source) return null
  const direct = obj(source.next_step) ?? obj(source.nextStep)
  if (direct) return direct as unknown as NextStep
  const workflow = obj(source.workflow)
  if (!workflow) return null
  const owner = obj(workflow.owner)
  const action = obj(workflow.next_action)
  if (!owner && !action) return null
  return {
    current_stage: '',
    stage_label: '',
    owner_role: str(owner?.role) || 'none',
    is_mine: Boolean(workflow.is_action_needed),
    next_action: {
      key: str(action?.code) || 'none',
      label: str(action?.label) || 'No action needed',
      target: str(action?.target) || null,
    },
    due_at: str(workflow.due_at) || null,
    waiting_since: null,
    overdue_level: workflow.is_late ? 'late' : 'none',
  }
}

/** The one definition every manager surface uses for "waiting on manager". */
export function managerOwnsNextStep(step: NextStep | null | undefined): boolean {
  return step?.owner_role === 'manager'
}

export function roleLabel(role: string | null | undefined): string {
  if (role === 'buyer') return 'buyer'
  if (role === 'manager') return 'manager'
  if (role === 'printer') return 'printer'
  return 'Printy'
}

/** Display-only duration formatting. The timestamp comes from the server. */
export function formatWaitingDuration(
  waitingSince: string | null | undefined,
  now = Date.now(),
): string {
  if (!waitingSince) return ''
  const since = Date.parse(waitingSince)
  if (!Number.isFinite(since)) return ''
  const minutes = Math.max(0, Math.floor((now - since) / 60_000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'}`
  const days = Math.floor(hours / 24)
  return `${days} ${days === 1 ? 'day' : 'days'}`
}

export function nextStepLine(
  step: NextStep | null | undefined,
  completed = false,
  now = Date.now(),
): NextStepLineView | null {
  if (completed) {
    return { variant: 'done', badge: 'Done', text: 'Completed', overdue: false }
  }
  if (!step || !step.owner_role || step.owner_role === 'none') return null

  const overdue = step.overdue_level === 'late'
  if (step.is_mine) {
    const key = str(step.next_action?.key)
    const label = str(step.next_action?.label)
    if (!label || key === 'none') return null
    return {
      variant: 'needs-you',
      badge: 'Needs you',
      text: `· ${label}`,
      to: str(step.next_action?.target) || undefined,
      overdue,
    }
  }

  const duration = formatWaitingDuration(step.waiting_since, now)
  return {
    variant: 'waiting',
    badge: 'Waiting',
    text: `on ${roleLabel(step.owner_role)}${duration ? ` · ${duration}` : ''}`,
    overdue,
  }
}
