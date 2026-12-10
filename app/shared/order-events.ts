export type OrderEventType =
  | 'quote_sent'
  | 'artwork_uploaded'
  | 'artwork_approved'
  | 'artwork_rejected'
  | 'payment_confirmed'
  | 'production_update'
  | 'dispatched'

export interface OrderEventReceipt {
  recipient_user_id: number | string
  recipient_name?: string | null
  delivered_at: string | null
  seen_at: string | null
}

export interface OrderEvent {
  id: number | string
  event_type: OrderEventType
  actor_user_id?: number | string | null
  actor_role?: string | null
  actor_name?: string | null
  created_at: string
  payload?: Record<string, unknown> | null
  /** True only when the authenticated viewer is the event's sender. */
  is_sender: boolean
  receipts: OrderEventReceipt[]
}

export const HANDOFF_EVENT_TYPES: readonly OrderEventType[] = [
  'quote_sent',
  'artwork_uploaded',
  'artwork_approved',
  'artwork_rejected',
  'payment_confirmed',
  'production_update',
  'dispatched',
]

const MINUTE = 60_000

/** Required relative ladder, shared by cards and the activity log. */
export function orderEventRelativeTime(value: string | null | undefined, now = Date.now()): string {
  if (!value) return ''
  const timestamp = new Date(value).getTime()
  if (!Number.isFinite(timestamp)) return ''
  const elapsed = Math.max(0, now - timestamp)
  if (elapsed < MINUTE) return 'just now'
  if (elapsed < 60 * MINUTE) return `${Math.floor(elapsed / MINUTE)} min ago`
  if (elapsed < 24 * 60 * MINUTE) return `${Math.floor(elapsed / (60 * MINUTE))} h ago`
  const date = new Date(timestamp)
  const dayKey = (value: Date) => value.toLocaleDateString('en-CA', { timeZone: 'Africa/Nairobi' })
  const yesterdayKey = dayKey(new Date(now - 24 * 60 * MINUTE))
  if (dayKey(date) === yesterdayKey) return 'Yesterday'
  return date.toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Nairobi' })
}

export function orderEventExactTime(value: string | null | undefined): string {
  if (!value) return ''
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  return date.toLocaleString('en-KE', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    timeZone: 'Africa/Nairobi',
  })
}

export function orderEventAction(type: OrderEventType): string {
  const labels: Record<OrderEventType, string> = {
    quote_sent: 'Quote sent',
    artwork_uploaded: 'Artwork uploaded',
    artwork_approved: 'Artwork approved',
    artwork_rejected: 'Artwork changes requested',
    payment_confirmed: 'Payment confirmed',
    production_update: 'Production updated',
    dispatched: 'Order dispatched',
  }
  return labels[type]
}

export function receiptState(receipt: OrderEventReceipt): 'sent' | 'delivered' | 'seen' {
  if (receipt.seen_at) return 'seen'
  if (receipt.delivered_at) return 'delivered'
  return 'sent'
}

export function groupOrderEventsByDay(events: OrderEvent[], timeZone = 'Africa/Nairobi') {
  const groups = new Map<string, OrderEvent[]>()
  for (const event of events) {
    const day = new Date(event.created_at).toLocaleDateString('en-CA', { timeZone })
    groups.set(day, [...(groups.get(day) ?? []), event])
  }
  return [...groups.entries()].map(([day, dayEvents]) => ({
    day,
    label: new Date(`${day}T12:00:00`).toLocaleDateString('en-KE', {
      weekday: 'long', day: 'numeric', month: 'long', timeZone,
    }),
    events: dayEvents,
  }))
}
