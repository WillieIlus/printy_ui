/**
 * Item 6 — "How it works" pointed at /how-it-works, a route that does not
 * exist. Every public footer / marketing link must land on a real page or a
 * real anchor.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { getRouteRules } from '#app'
import SiteFooter from '~/components/layout/SiteFooter.vue'
import * as nav from '~/utils/design/nav'

// Namespace import so this file still runs against older nav.ts versions.
const navModule = nav as Record<string, unknown>
const footerLinks = (navModule.SITE_FOOTER_LINKS ?? []) as Array<{ label: string, href: string }>
const marketingNav = (navModule.DESIGN_MARKETING_NAV ?? []) as Array<{ label: string, href: string }>

// app/pages/[legal].vue matches ANY single segment but throws a 404 for
// everything except these three, so router.resolve() alone would accept
// /how-it-works. Keep this list in sync with that page.
const LEGAL_PAGES = ['terms', 'privacy', 'help']
const homeSource = readFileSync(resolve(__dirname, '../app/pages/index.vue'), 'utf8')

function landsOnRealPage(href: string): { ok: boolean, why: string } {
  const router = useRouter()
  const [pathAndQuery = '', hash] = href.split('#')
  const resolved = router.resolve(pathAndQuery || '/')
  if (!resolved.matched.length) return { ok: false, why: `no route for ${href}` }
  if (resolved.matched.some(record => record.path === '/:legal()' || record.path === '/:legal')) {
    const legal = String(resolved.params.legal ?? '')
    if (!LEGAL_PAGES.includes(legal)) return { ok: false, why: `${href} hits [legal].vue, which 404s "${legal}"` }
  }
  if (hash) {
    if (resolved.path !== '/') return { ok: false, why: `anchor check only knows the homepage (${href})` }
    if (!homeSource.includes(`id="${hash}"`)) return { ok: false, why: `homepage has no id="${hash}"` }
  }
  return { ok: true, why: '' }
}

describe('public links', () => {
  it('the footer has a "How it works" link to the homepage section', async () => {
    const wrapper = await mountSuspended(SiteFooter)
    const link = wrapper.findAll('a').find(anchor => anchor.text() === 'How it works')
    expect(link, 'How it works link').toBeTruthy()
    expect(link!.attributes('href')).toBe('/#how-it-works')
  })

  it('the public header offers both sign in and sign up to signed-out visitors', async () => {
    const DefaultLayout = (await import('~/layouts/default.vue')).default
    const wrapper = await mountSuspended(DefaultLayout, { slots: { default: '<div />' } })
    const links = wrapper.findAll('a')
    expect(links.find(link => link.text() === 'Sign in')?.attributes('href')).toBe('/sign-in')
    expect(links.find(link => link.text() === 'Sign up')?.attributes('href')).toBe('/sign-up')
  })

  it('the public header has no dead price shortcut', async () => {
    const DefaultLayout = (await import('~/layouts/default.vue')).default
    const wrapper = await mountSuspended(DefaultLayout, { slots: { default: '<div />' } })
    const links = wrapper.findAll('a')
    expect(links.some(link => /price/i.test(link.text()))).toBe(false)
    expect(links.some(link => link.attributes('href') === '/#price')).toBe(false)
  })

  it('every footer link lands on a real page', async () => {
    const wrapper = await mountSuspended(SiteFooter)
    const hrefs = wrapper.findAll('a').map(anchor => anchor.attributes('href') ?? '')
    expect(hrefs.length).toBeGreaterThan(3)
    for (const href of hrefs) {
      expect(landsOnRealPage(href), href).toEqual({ ok: true, why: '' })
    }
  })

  it.each([...footerLinks, ...marketingNav].map(link => [link.label, link.href]))(
    '%s (%s) lands on a real page',
    (_label, href) => {
      expect(landsOnRealPage(href)).toEqual({ ok: true, why: '' })
    },
  )

  it('an unknown single-segment URL is recognised as dead by this check', () => {
    expect(landsOnRealPage('/no-such-page').ok).toBe(false)
  })

  // The deployed footer linked /how-it-works; old links must redirect, not 404.
  it.each([
    ['/how-it-works', '/#how-it-works'],
    ['/for-managers', '/sign-up?role=manager'],
    ['/for-shops', '/sign-up?role=printer'],
  ])('legacy %s redirects to %s', async (legacy, target) => {
    const rules = await getRouteRules({ path: legacy })
    const redirect = rules.redirect as { to?: string, statusCode?: number } | string | undefined
    const to = typeof redirect === 'string' ? redirect : redirect?.to
    expect(to).toBe(target)
    expect(landsOnRealPage(target)).toEqual({ ok: true, why: '' })
  })
})
