import { describe, expect, it } from 'vitest'
import { isForeignAuthSyncMessage } from '~/shared/auth-sync'

describe('cross-tab auth sync messages', () => {
  it('ignores a tab\'s own auth change so login/logout never reloads the page that started it', () => {
    expect(isForeignAuthSyncMessage({ type: 'printy-identity-changed', source: 'tab-a' }, 'tab-a')).toBe(false)
  })

  it('accepts the same event from another tab', () => {
    expect(isForeignAuthSyncMessage({ type: 'printy-identity-changed', source: 'tab-b' }, 'tab-a')).toBe(true)
  })

  it('ignores legacy and malformed messages', () => {
    expect(isForeignAuthSyncMessage('changed', 'tab-a')).toBe(false)
    expect(isForeignAuthSyncMessage({ type: 'printy-identity-changed' }, 'tab-a')).toBe(false)
    expect(isForeignAuthSyncMessage(null, 'tab-a')).toBe(false)
  })
})
