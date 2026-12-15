/**
 * Cross-tab auth-change notifications.
 *
 * BroadcastChannel delivers a message to every other BroadcastChannel with the
 * same name in the same origin — including another channel object created in
 * the same document. Creating a throwaway sender channel in notifyAuthChanged
 * therefore made the page reload itself right after login/logout, aborting the
 * navigation that was supposed to leave the current page. Every sender carries
 * a per-tab id and listeners ignore their own messages.
 */
const CHANNEL_NAME = 'printy-identity'
const MESSAGE_TYPE = 'printy-identity-changed'

function makeTabId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID()
    }
  } catch {
    /* fall through */
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

export const AUTH_SYNC_TAB_ID = makeTabId()

export function isForeignAuthSyncMessage(data: unknown, tabId: string = AUTH_SYNC_TAB_ID): boolean {
  if (!data || typeof data !== 'object') return false
  const message = data as { type?: unknown; source?: unknown }
  return message.type === MESSAGE_TYPE
    && typeof message.source === 'string'
    && message.source !== ''
    && message.source !== tabId
}

let senderChannel: BroadcastChannel | null = null

export function notifyAuthChanged(): void {
  if (typeof BroadcastChannel === 'undefined') return
  try {
    if (!senderChannel) senderChannel = new BroadcastChannel(CHANNEL_NAME)
    senderChannel.postMessage({ type: MESSAGE_TYPE, source: AUTH_SYNC_TAB_ID })
  } catch {
    /* cross-tab sync is an enhancement, never a navigation blocker */
  }
}

export function listenForAuthChanges(onOtherTabChange: () => void): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {}
  let channel: BroadcastChannel
  try {
    channel = new BroadcastChannel(CHANNEL_NAME)
  } catch {
    return () => {}
  }
  channel.onmessage = (event: MessageEvent) => {
    if (isForeignAuthSyncMessage(event.data)) onOtherTabChange()
  }
  return () => {
    try {
      channel.close()
    } catch {
      /* noop */
    }
  }
}
