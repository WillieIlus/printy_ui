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

/**
 * QA BUG-037: the dashboard said "CLIENTS 1" while the list showed 2 rows.
 * Adding a client who is already on the list returns the existing row
 * (is_new: false); the store unshifted it again, so the list held a duplicate
 * that the dashboard's fresh fetch did not. One row per client key.
 */
export function uniquePartnerClients(rows: PartnerClientRow[]): PartnerClientRow[] {
  const seen = new Set<string>()
  const out: PartnerClientRow[] = []
  rows.forEach((row, index) => {
    const key = partnerClientKey(row, index)
    if (key.startsWith('row-') || !seen.has(key)) out.push(row)
    seen.add(key)
  })
  return out
}

/** Upsert a created/returned client at the top of the list without duplicating it. */
export function upsertPartnerClient(rows: PartnerClientRow[], created: PartnerClientRow): PartnerClientRow[] {
  const key = partnerClientKey(created)
  return uniquePartnerClients([created, ...rows.filter((row, index) => partnerClientKey(row, index) !== key)])
}

/** The detail page's lookup: the list key, or the row's own id (old links). */
export function findPartnerClient(rows: PartnerClientRow[], slug: string): PartnerClientRow | null {
  const bySlug = rows.find((row, index) => partnerClientKey(row, index) === slug)
  if (bySlug) return bySlug
  return rows.find(row => (row as { id?: number | string | null }).id !== undefined && String((row as { id?: number | string | null }).id) === slug) ?? null
}
