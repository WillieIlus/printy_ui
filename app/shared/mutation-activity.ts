/**
 * In-memory count of non-GET API requests (user actions) currently in flight.
 * The live desk poller skips its tick while any action mutation is running so
 * a poll can never race a write the user just made (1.5).
 */
let activeMutations = 0

export function beginMutation(): void {
  activeMutations += 1
}

export function endMutation(): void {
  activeMutations = Math.max(0, activeMutations - 1)
}

export function isMutationInFlight(): boolean {
  return activeMutations > 0
}

/** Test/teardown helper: never called by production flows. */
export function resetMutationActivity(): void {
  activeMutations = 0
}
