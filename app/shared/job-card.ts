/** Types for the one role-aware job card envelope (law 23-24). */
import type { ViewerRole } from './vocabulary'
import type { AttentionProjection, JobTicketProjection, ManagerTrustFields } from './types'

export interface JobCardStage {
  key: string
  label: string
}

export interface JobCardOwner {
  role: string
  label: string
}

export interface JobCardNextAction {
  code: string
  label: string
  actor: string
  params?: Record<string, unknown>
}

export interface JobWorkflowStage {
  key: string
  label: string
  index: number
  state: 'done' | 'current' | 'upcoming' | string
  is_current: boolean
  is_done: boolean
  is_action_needed: boolean
  substate?: string
  started_at?: string | null
  completed_at?: string | null
}

export interface JobWorkflowCurrent {
  key: string
  index: number
  label: string
  substate: string
  state: 'done' | 'current' | string
}

export interface JobWorkflow {
  stages: JobWorkflowStage[]
  current: JobWorkflowCurrent
  completed: boolean
  cancelled: boolean
  disputed: boolean
  owner: { role: string; label: string }
  next_action: { code: string; label: string; target?: string | null; actor: string; params?: Record<string, unknown> }
  is_action_needed: boolean
  due_at: string | null
  is_late: boolean
}

export interface JobCardThreadItem {
  id: string
  type: string
  at: string | null
  actor: { role: string; name: string }
  title: string
  body?: string
  stage?: string | null
  metadata?: Record<string, unknown>
}

export interface JobCardSecondaryAction {
  code: string
  label: string
}

export interface JobCardParty extends ManagerTrustFields {
  id: number
  name: string
  verified?: boolean | null
  display_name?: string | null
  photo_url?: string | null
}

export interface JobCardJob {
  id: number
  code: string
  title: string
  stage: JobCardStage
  owner: JobCardOwner
  next_action: JobCardNextAction
  workflow?: JobWorkflow
  due?: Record<string, unknown>
  thread: JobCardThreadItem[]
  secondary_actions: JobCardSecondaryAction[]
  intake_path?: string
  manager?: JobCardParty
  client?: JobCardParty
  shop?: JobCardParty
  internal_status?: string
  internal_status_label?: string
  ticket?: JobTicketProjection | null
  attention?: AttentionProjection | null
}

export interface JobCardEnvelope {
  id: string
  viewer: { role: ViewerRole }
  jobs: JobCardJob[]
}

export interface JobCardPerformResponse {
  applied: boolean
  code: string
  idempotent?: boolean
  card: JobCardEnvelope
  /** "Your job is complete." after a successful confirm_delivery. */
  message?: string
}
