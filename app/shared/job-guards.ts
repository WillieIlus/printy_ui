/**
 * Batch 3 item 2 / QA BUG-025: which manager artwork buttons the backend
 * would accept right now (jobs/artwork_workflow.py, jobs/artwork_confirmation.py).
 *
 * - Accept / Request a fix act on a buyer claim and 400 unless
 *   claim_state === 'claimed'.
 * - "I hold the artwork" 400s once a file is uploaded.
 * - "Ask client to confirm" makes no sense once the client already approved
 *   or is being asked, or once production has started.
 * Nothing is offered on a job that has moved past artwork (production,
 * dispatch, delivered, completed, cancelled).
 */

export const ARTWORK_OPEN_STATUSES = ['draft', 'quoted', 'awaiting_payment', 'payment_confirmed', 'assigned'] as const

export interface ArtworkGuardInput {
  status: string
  artworkUploaded: boolean
  workflow: { source?: string | null, claim_state?: string | null } | null
  confirmationState: string
}

export interface ArtworkActions {
  acceptClaim: boolean
  declineClaim: boolean
  holds: boolean
  askClient: boolean
  any: boolean
}

export function artworkActions(input: ArtworkGuardInput): ArtworkActions {
  const open = (ARTWORK_OPEN_STATUSES as readonly string[]).includes(String(input.status || '').toLowerCase())
  const claimed = input.workflow?.claim_state === 'claimed'
  const managerHolds = input.workflow?.source === 'manager_holds'
  const confirmation = String(input.confirmationState || '')
  const acceptClaim = open && claimed
  const declineClaim = open && claimed
  const holds = open && !input.artworkUploaded && !managerHolds && !claimed
  const askClient = open && input.artworkUploaded && !['requested', 'approved'].includes(confirmation)
  return { acceptClaim, declineClaim, holds, askClient, any: acceptClaim || declineClaim || holds || askClient }
}
