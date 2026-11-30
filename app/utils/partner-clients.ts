import type { PartnerClientRow } from '~/shared/types'

/**
 * Stable key for a manager's client row. The clients endpoint is a list with
 * no dedicated detail route, so the list is the single source and this key is
 * shared by the list and the detail page so they always agree.
 */
export function partnerClientKey(client: PartnerClientRow, index = 0): string {
  if (client.client_id !== null && client.client_id !== undefined) {
    return String(client.client_id)
  }
  if (client.invite_id !== null && client.invite_id !== undefined) {
    return `invite-${client.invite_id}`
  }
  return `row-${index}`
}
