/**
 * Batch 4:
 *  - BUG-037 (clients): the dashboard said "CLIENTS 1" while the list showed
 *    2 rows, and /app/manager/clients/<id> said "Client not found". Adding a
 *    client the API already had pushed a second copy into the list, and the
 *    detail page only matched the list key. One client = one row, found by
 *    its key or its id.
 *  - BUG-019 (display side): the manager's earnings line is the settlement
 *    the API returns (expected_manager_payout), never price − production cost.
 *
 * Fixture rows mirror the live GET /dashboard/partner/clients/ payload.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { findPartnerClient, partnerClientKey, uniquePartnerClients, upsertPartnerClient } from '~/utils/partner-clients'
import { managerEarnings } from '~/shared/settlement'
import { useManagerStore } from '~/stores/manager'
import { MANAGER_SETTLEMENT, MANAGER_SPLIT } from './fixtures/production-flow'

const apiMock = vi.fn()
vi.mock('~/composables/useApi', () => ({
  useApi: () => ({ api: apiMock, publicApi: apiMock, publicApiNoAuth: apiMock }),
}))

const WANJIKU = { id: 6, client_id: 6, name: 'Wanjiku QA', phone: '254712345678', email: 'wanjiku.qa@example.com', company: '', is_new: false, is_offline: false }
const INVITE = { client_id: null, invite_id: 3, name: 'Offline Ltd', phone: '254700000001', is_offline: true }

describe('partner clients — one client, one row (BUG-037)', () => {
  it('dedupes by client id, keeps invites', () => {
    const rows = uniquePartnerClients([WANJIKU, { ...WANJIKU }, INVITE])
    expect(rows).toHaveLength(2)
    expect(rows.map((row, index) => partnerClientKey(row, index))).toEqual(['6', 'invite-3'])
  })

  it('re-adding an existing client replaces it instead of adding a copy', () => {
    const rows = upsertPartnerClient([WANJIKU, INVITE], { ...WANJIKU, name: 'Wanjiku Q.' })
    expect(rows).toHaveLength(2)
    expect(rows[0]!.name).toBe('Wanjiku Q.')
  })

  it('the detail page finds a client by its key or its id', () => {
    expect(findPartnerClient([WANJIKU, INVITE], '6')?.name).toBe('Wanjiku QA')
    expect(findPartnerClient([WANJIKU, INVITE], 'invite-3')?.name).toBe('Offline Ltd')
    expect(findPartnerClient([{ ...WANJIKU, client_id: null, invite_id: null, id: 9 }], '9')?.name).toBe('Wanjiku QA')
    expect(findPartnerClient([WANJIKU], '1')).toBeNull()
  })

  describe('store', () => {
    beforeEach(() => {
      useManagerStore().$reset()
      apiMock.mockReset()
    })

    it('the list and the dashboard count agree when the API repeats a row', async () => {
      apiMock.mockResolvedValue({ role: 'partner', results: [WANJIKU, { ...WANJIKU }] })
      const manager = useManagerStore()
      await manager.fetchClients()
      expect(manager.clients).toHaveLength(1)
    })

    it('creating a client the API already has keeps one row', async () => {
      const manager = useManagerStore()
      apiMock.mockResolvedValueOnce({ results: [WANJIKU] })
      await manager.fetchClients()
      apiMock.mockResolvedValueOnce({ ...WANJIKU })
      await manager.createClient({ name: 'Wanjiku QA', phone: '0712345678' })
      expect(manager.clients).toHaveLength(1)
    })
  })
})

describe('manager earnings = settlement (BUG-019)', () => {
  it('reads expected_manager_payout from the settlement, not a computed margin', () => {
    const earnings = managerEarnings(MANAGER_SETTLEMENT as never)
    expect(earnings).toEqual({ value: '137.00', status: 'Manual payout pending', printyFee: '91.00' })
    // The old "Margin" line was client_total − production_cost = 228.
    expect(Number(MANAGER_SPLIT.client_total) - Number(MANAGER_SPLIT.production_cost)).toBe(228)
    expect(Number(earnings!.value)).not.toBe(228)
  })

  it('falls back to broker_payout, and shows nothing when the API has no figure', () => {
    expect(managerEarnings({ status: 'pending_completion', broker_payout: '220.00', printy_fee: '146.00', payout_status_label: 'Pending completion' } as never)?.value).toBe('220.00')
    expect(managerEarnings({ status: 'not_available' } as never)).toBeNull()
    expect(managerEarnings(null)).toBeNull()
  })
})
