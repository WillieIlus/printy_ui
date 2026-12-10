import { describe, expect, it } from 'vitest'
import {
  HANDOFF_EVENT_TYPES,
  groupOrderEventsByDay,
  orderEventRelativeTime,
  receiptState,
} from '../app/shared/order-events'
import { countdownLabel, countdownUrgency } from '../app/shared/q-quote'

const minute = 60_000

describe('order handoff event presentation', () => {
  it('accepts only the declared handoff event types', () => {
    expect(HANDOFF_EVENT_TYPES).toEqual([
      'quote_sent', 'artwork_uploaded', 'artwork_approved', 'artwork_rejected',
      'payment_confirmed', 'production_update', 'dispatched',
    ])
  })

  it('uses the requested relative ladder without a seconds ticker', () => {
    const now = Date.parse('2026-12-10T09:00:00Z')
    expect(orderEventRelativeTime(new Date(now - 59_000).toISOString(), now)).toBe('just now')
    expect(orderEventRelativeTime(new Date(now - 5 * minute).toISOString(), now)).toBe('5 min ago')
    expect(orderEventRelativeTime(new Date(now - 2 * 60 * minute).toISOString(), now)).toBe('2 h ago')
  })

  it('groups events by Nairobi calendar day and derives ticks from persisted timestamps', () => {
    const event = {
      id: 1,
      event_type: 'quote_sent' as const,
      created_at: '2026-12-09T22:00:00Z',
      is_sender: true,
      receipts: [],
    }
    expect(groupOrderEventsByDay([event])[0]?.day).toBe('2026-12-10')
    expect(receiptState({ recipient_user_id: 7, delivered_at: null, seen_at: null })).toBe('sent')
    expect(receiptState({ recipient_user_id: 7, delivered_at: '2026-12-10T08:00:00Z', seen_at: null })).toBe('delivered')
    expect(receiptState({ recipient_user_id: 7, delivered_at: '2026-12-10T08:00:00Z', seen_at: '2026-12-10T08:02:00Z' })).toBe('seen')
  })

  it('formats a real quote expiry by minute and urgency', () => {
    const now = Date.parse('2026-12-10T09:00:00Z')
    expect(countdownLabel(new Date(now + 5 * 60 * minute + 20 * minute).toISOString(), now)).toBe('Expires in 5h 20m')
    expect(countdownUrgency(new Date(now + 90 * minute).toISOString(), now)).toBe('amber')
    expect(countdownUrgency(new Date(now + 20 * minute).toISOString(), now)).toBe('red')
    expect(countdownLabel(new Date(now - 1).toISOString(), now)).toBe('Expired')
  })
})
