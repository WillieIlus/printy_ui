/**
 * Batch 4 item 4 (QA BUG-037 and the desk navigation brief): one navigation
 * model per desk, used for the side navigation (desktop), the tab strip
 * (mobile) and the breadcrumbs. Pure, so it is unit-tested.
 */
import type { Crumb } from './breadcrumbs'

export type DeskRole = 'buyer' | 'manager' | 'printer'

export type AttentionNavBucket = 'total' | 'jobs' | 'quotes'

export interface DeskNavItem {
  label: string
  to: string
  /** Other paths that belong to this section (e.g. /app/printer/setup). */
  also?: string[]
  /** Which GET /me/attention/ bucket this tab badges. */
  attention?: AttentionNavBucket
}

export const DESK_HOME: Record<DeskRole, string> = {
  buyer: '/app/buyer',
  manager: '/app/manager',
  printer: '/app/printer',
}

export const DESK_LABEL: Record<DeskRole, string> = {
  buyer: 'Buyer desk',
  manager: 'Manager desk',
  printer: 'Printer desk',
}

export function deskNav(role: DeskRole): DeskNavItem[] {
  if (role === 'buyer') {
    return [
      { label: 'Orders', to: '/app/buyer', also: ['/app/buyer/orders'], attention: 'total' },
      { label: 'New quote', to: '/app/buyer/new' },
      { label: 'Notifications', to: '/notifications', attention: 'total' },
      { label: 'Settings', to: '/app/settings' },
    ]
  }
  if (role === 'manager') {
    return [
      { label: 'Calculator', to: '/app/manager' },
      { label: 'Quotes', to: '/app/manager/quotes', attention: 'quotes' },
      { label: 'Jobs', to: '/app/manager/jobs', attention: 'jobs' },
      { label: 'Clients', to: '/app/manager/clients', attention: 'total' },
      { label: 'Setup', to: '/app/manager/setup' },
      { label: 'Notifications', to: '/notifications', attention: 'total' },
      { label: 'Settings', to: '/app/settings' },
    ]
  }
  return [
    { label: 'Jobs', to: '/app/printer', also: ['/app/printer/jobs'], attention: 'jobs' },
    { label: 'Prices', to: '/app/printer/rates' },
    { label: 'Setup', to: '/app/printer/shop', also: ['/app/printer/setup'] },
    { label: 'Notifications', to: '/notifications', attention: 'total' },
    { label: 'Settings', to: '/app/settings' },
  ]
}

function under(path: string, base: string): boolean {
  return path === base || path.startsWith(`${base}/`)
}

/** The nav section a path belongs to: the longest matching prefix wins. */
export function activeSection(role: DeskRole, path: string): DeskNavItem | null {
  let best: DeskNavItem | null = null
  let bestLength = -1
  for (const item of deskNav(role)) {
    for (const base of [item.to, ...(item.also ?? [])]) {
      if (under(path, base) && base.length > bestLength) {
        best = item
        bestLength = base.length
      }
    }
  }
  return best
}

function humanizeSegment(segment: string): string {
  if (/^\d+$/.test(segment)) return `#${segment}`
  const text = decodeURIComponent(segment).replace(/[-_]+/g, ' ').trim()
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : ''
}

/**
 * "Manager desk › Jobs › Job QR-20261204-0004". The last crumb has no link.
 * `leaf` is what the page is showing (published with useBreadcrumbLeaf).
 */
export function deskCrumbs(role: DeskRole, path: string, leaf = ''): Crumb[] {
  const home = DESK_HOME[role]
  const crumbs: Crumb[] = [{ label: DESK_LABEL[role], to: home }]
  const section = activeSection(role, path)
  if (section) crumbs.push({ label: section.label, to: section.to })
  const sectionBases = section ? [section.to, ...(section.also ?? [])] : []
  const deeper = !sectionBases.includes(path)
  const label = leaf.trim() || (deeper ? humanizeSegment(path.split('/').filter(Boolean).slice(-1)[0] || '') : '')
  if (label) crumbs.push({ label })
  const last = crumbs[crumbs.length - 1]
  if (last) delete last.to
  return crumbs
}

export function isNavActive(role: DeskRole, item: DeskNavItem, path: string): boolean {
  return activeSection(role, path)?.to === item.to
}
