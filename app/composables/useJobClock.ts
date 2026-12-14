import { onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * One lifecycle-safe clock shared by every ticket on the page. Tickets never
 * poll: they read the same ticking ref and recompute their display only.
 */
const now = ref(Date.now())
let subscribers = 0
let timer: ReturnType<typeof setInterval> | null = null

function start() {
  if (typeof window === 'undefined') return
  now.value = Date.now()
  if (timer) return
  timer = setInterval(() => { now.value = Date.now() }, 30_000)
}

function stop() {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}

export function useJobClock() {
  onMounted(() => {
    subscribers += 1
    start()
  })
  onBeforeUnmount(() => {
    subscribers = Math.max(0, subscribers - 1)
    if (subscribers === 0) stop()
  })
  return now
}
