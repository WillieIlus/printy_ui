<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { CheckCheck, Circle, FileClock, LoaderCircle } from 'lucide-vue-next'
import { API } from '~/shared/api-paths'
import { useApi } from '~/composables/useApi'
import {
  HANDOFF_EVENT_TYPES,
  groupOrderEventsByDay,
  orderEventAction,
  orderEventExactTime,
  orderEventRelativeTime,
  receiptState,
  type OrderEvent,
} from '~/shared/order-events'

const props = withDefaults(defineProps<{ orderId: string | number; kind?: 'order' | 'quote' }>(), { kind: 'order' })
const { api } = useApi()
const root = ref<HTMLElement | null>(null)
const events = ref<OrderEvent[]>([])
const loading = ref(false)
const failed = ref(false)
const openReceipt = ref<string | null>(null)
const openExactTime = ref<string | number | null>(null)
const now = useState<number>('printy-minute-clock', () => Date.now())
const groups = computed(() => groupOrderEventsByDay(events.value))
const allowedTypes = new Set<string>(HANDOFF_EVENT_TYPES)
let observer: IntersectionObserver | null = null
let started = false

function actor(event: OrderEvent) {
  const payload = event.payload ?? {}
  const viewerIsActor = payload.actor_is_viewer === true
  if (viewerIsActor) return 'you'
  const name = event.actor_name || (event.actor_role === 'system' ? 'Printy' : '')
  const role = event.actor_role ? ` (${event.actor_role})` : ''
  return `${name || 'Team member'}${role}`
}

function receiptLabel(receipt: OrderEvent['receipts'][number]) {
  const state = receiptState(receipt)
  return state === 'seen' ? `Seen by ${receipt.recipient_name || 'recipient'}` : state === 'delivered' ? 'Delivered' : 'Sent'
}

function receiptTimes(receipt: OrderEvent['receipts'][number]) {
  const parts = []
  if (receipt.delivered_at) parts.push(`Delivered at ${orderEventExactTime(receipt.delivered_at)}`)
  if (receipt.seen_at) parts.push(`Seen at ${orderEventExactTime(receipt.seen_at)}`)
  return parts.join(' · ') || 'Sent'
}

async function fetchTimeline(markSeen = false) {
  loading.value = !started
  failed.value = false
  try {
    const timelinePath = props.kind === 'quote' ? API.quoteRequests.timeline(props.orderId) : API.managedJobs.timeline(props.orderId)
    const result = await api<{ events?: OrderEvent[] } | OrderEvent[]>(timelinePath)
    const received = Array.isArray(result) ? result : result?.events ?? []
    events.value = received.filter(event => allowedTypes.has(event.event_type))
    if (markSeen) {
      const seenPath = props.kind === 'quote' ? API.quoteRequests.markSeen(props.orderId) : API.managedJobs.markSeen(props.orderId)
      // This endpoint is called only after the detail timeline is visible. The
      // backend sets seen_at once, independently from client-side state.
      await api(seenPath, { method: 'POST', body: {} })
    }
    failed.value = false
  } catch {
    failed.value = true
  } finally {
    loading.value = false
    started = true
  }
}

function receiveTimeline() {
  if (!started) void fetchTimeline(true)
}

// Refresh backend receipt timestamps at the same once-a-minute cadence as the
// app-wide clock. This reads persisted delivered_at / seen_at; it never fakes a
// state transition in the browser and does not call mark-seen again.
watch(now, () => {
  if (started && document.visibilityState === 'visible') void fetchTimeline(false)
})

function onVisible(entries: IntersectionObserverEntry[]) {
  if (entries.some(entry => entry.isIntersecting)) {
    observer?.disconnect()
    observer = null
    void receiveTimeline()
  }
}

onMounted(() => {
  if (!root.value) return
  if (typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver(onVisible, { threshold: 0.1 })
    observer.observe(root.value as unknown as Parameters<IntersectionObserver['observe']>[0])
    return
  }
  const rect = root.value.getBoundingClientRect()
  const viewportHeight = document.documentElement.clientHeight
  if (rect.bottom > 0 && rect.top < viewportHeight) void receiveTimeline()
})

onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <section ref="root" class="rounded-2xl border border-line bg-card p-4 sm:p-5" aria-label="Order activity timeline" data-testid="order-event-timeline">
    <div class="flex items-center justify-between gap-3">
      <div>
        <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Handoff activity</p>
        <h2 class="mt-1 text-lg font-bold">Order timeline</h2>
      </div>
      <LoaderCircle v-if="loading" class="size-5 animate-spin text-ink-2" aria-label="Loading activity" />
      <FileClock v-else class="size-5 text-ink-2" aria-hidden="true" />
    </div>
    <p v-if="failed" class="mt-4 rounded-xl bg-paper-2 p-3 text-sm text-ink-2" role="status">Activity history is temporarily unavailable.</p>
    <p v-else-if="!loading && !events.length" class="mt-4 text-sm text-ink-2">No handoff activity yet.</p>

    <div v-for="group in groups" :key="group.day" class="mt-5">
      <h3 class="mb-3 text-xs font-bold uppercase tracking-wide text-ink-2">{{ group.label }}</h3>
      <ol class="relative flex flex-col gap-4 border-l border-line pl-4">
        <li v-for="event in group.events" :key="event.id" class="relative min-w-0 pl-1">
          <span class="absolute -left-[1.43rem] top-1 grid size-5 place-items-center rounded-full border border-line bg-card" aria-hidden="true">
            <CheckCheck v-if="event.event_type === 'artwork_approved' || event.event_type === 'payment_confirmed'" class="size-3 text-delivered" />
            <Circle v-else class="size-2 fill-current text-role" />
          </span>
          <p class="break-words font-semibold">{{ orderEventAction(event.event_type) }}</p>
          <p class="mt-0.5 flex flex-wrap items-center gap-x-1 text-sm text-ink-2">
            <span>by {{ actor(event) }} ·</span>
            <time :datetime="event.created_at">
              <button type="button" class="rounded-sm underline decoration-dotted underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-role" :aria-label="`Exact event time ${orderEventExactTime(event.created_at)}`" :title="orderEventExactTime(event.created_at)" @click="openExactTime = openExactTime === event.id ? null : event.id">
                {{ orderEventRelativeTime(event.created_at, now) }}
              </button>
            </time>
            <span v-if="openExactTime === event.id" class="text-xs" role="status">{{ orderEventExactTime(event.created_at) }} (Africa/Nairobi)</span>
          </p>
          <p v-if="event.payload?.note" class="mt-2 break-words rounded-lg bg-paper-2 px-3 py-2 text-sm text-ink-2">{{ event.payload.note }}</p>

          <div v-if="event.is_sender && event.receipts?.length" class="mt-2 flex flex-wrap gap-2">
            <button
              v-for="receipt in event.receipts"
              :key="String(event.id) + ':' + String(receipt.recipient_user_id)"
              type="button"
              class="relative inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-xs hover:bg-paper-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-role"
              :aria-label="receiptLabel(receipt)"
              :title="receiptLabel(receipt)"
              @click="openReceipt = openReceipt === `${event.id}:${receipt.recipient_user_id}` ? null : `${event.id}:${receipt.recipient_user_id}`"
            >
              <span v-if="receiptState(receipt) === 'sent'" class="font-bold text-ink-3" aria-hidden="true">✓</span>
              <span v-else class="font-bold" :class="receiptState(receipt) === 'seen' ? 'text-blue-600' : 'text-ink-3'" aria-hidden="true">✓✓</span>
              <span class="sr-only">{{ receiptLabel(receipt) }}</span>
              <span v-if="openReceipt === `${event.id}:${receipt.recipient_user_id}`" class="absolute left-0 top-full z-10 mt-1 w-max max-w-[min(18rem,80vw)] rounded-lg border border-line bg-card p-2 text-left font-normal text-ink shadow-lg" role="status">
                {{ receiptTimes(receipt) }}
              </span>
            </button>
          </div>
        </li>
      </ol>
    </div>
  </section>
</template>
