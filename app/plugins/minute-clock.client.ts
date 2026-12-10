/** One app-wide clock. Card rows and timeline items subscribe to this state;
 * none of them own timers or schedule per-item updates. */
export default defineNuxtPlugin(() => {
  const now = useState<number>('printy-minute-clock', () => Date.now())
  const delay = 60_000 - (Date.now() % 60_000)
  window.setTimeout(() => {
    now.value = Date.now()
    window.setInterval(() => { now.value = Date.now() }, 60_000)
  }, delay)
})
