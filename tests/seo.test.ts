/**
 * SEO plumbing: every page gets its own canonical (never the homepage), and
 * the sitemap lists exactly the public, indexable pages.
 */
import { describe, expect, it } from 'vitest'
import { PUBLIC_SEO_ROUTES, absoluteUrl, buildSitemapXml, canonicalUrl, normalizeSiteUrl, pageSeoHead } from '~/shared/seo'

const SITE = 'https://printy.ke'

describe('canonicalUrl', () => {
  it('keeps the homepage canonical at the root', () => {
    expect(canonicalUrl('/', SITE)).toBe('https://printy.ke/')
  })

  it('gives every other page its own canonical', () => {
    expect(canonicalUrl('/terms', SITE)).toBe('https://printy.ke/terms')
    expect(canonicalUrl('/join/manager', SITE)).toBe('https://printy.ke/join/manager')
  })

  it('drops query strings, fragments and trailing slashes', () => {
    expect(canonicalUrl('/sign-up?role=manager&email=a%40b.com', SITE)).toBe('https://printy.ke/sign-up')
    expect(canonicalUrl('/help#payment', SITE)).toBe('https://printy.ke/help')
    expect(canonicalUrl('/terms/', SITE)).toBe('https://printy.ke/terms')
  })

  it('normalises the site URL', () => {
    expect(normalizeSiteUrl('https://printy.ke///')).toBe('https://printy.ke')
    expect(canonicalUrl('/help', 'https://printy.ke/')).toBe('https://printy.ke/help')
  })
})

describe('sitemap', () => {
  const xml = buildSitemapXml(SITE)

  it('lists every indexable route exactly once', () => {
    for (const route of PUBLIC_SEO_ROUTES) {
      const loc = route.path === '/' ? `${SITE}/` : `${SITE}${route.path}`
      expect(xml.split(`<loc>${loc}</loc>`).length - 1, loc).toBe(1)
    }
  })

  it('never lists noindex or private areas', () => {
    for (const path of ['/track', '/app', '/sign-in', '/sign-up', '/auth', '/client', '/about']) {
      expect(xml).not.toContain(`<loc>${SITE}${path}`)
    }
  })

  it('is a valid urlset document', () => {
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')
    expect(xml.trim().endsWith('</urlset>')).toBe(true)
  })

  it('every sitemap route resolves to a real page', () => {
    const router = useRouter()
    for (const route of PUBLIC_SEO_ROUTES) {
      expect(router.resolve(route.path).matched.length, route.path).toBeGreaterThan(0)
    }
  })
})

describe('page head', () => {
  it('terms gets its own canonical, not the homepage', () => {
    const head = pageSeoHead({ title: 'Terms of service', description: 'The rules for buying print.' }, '/terms', SITE)
    expect(head.title).toBe('Terms of service')
    expect(head.link).toEqual([{ rel: 'canonical', href: 'https://printy.ke/terms' }])
    expect(head.meta).toContainEqual({ property: 'og:url', content: 'https://printy.ke/terms' })
    expect(head.meta).toContainEqual({ name: 'description', content: 'The rules for buying print.' })
  })

  it('the manager invite uses its own preview image', () => {
    const head = pageSeoHead({ title: 'Become a Printy manager', image: '/branding/social/printy-manager-invite-v2.png' }, '/join/manager', SITE)
    expect(head.meta).toContainEqual({ property: 'og:image', content: 'https://printy.ke/branding/social/printy-manager-invite-v2.png' })
    expect(head.meta).toContainEqual({ property: 'og:image:width', content: '1200' })
    expect(head.meta).toContainEqual({ property: 'og:image:height', content: '630' })
  })

  it('noindex pages say so and never leak a query into the canonical', () => {
    const head = pageSeoHead({ title: 'Sign Up', noindex: true }, '/sign-up?role=manager', SITE)
    expect(head.meta).toContainEqual({ name: 'robots', content: 'noindex,nofollow' })
    expect(head.link).toEqual([{ rel: 'canonical', href: 'https://printy.ke/sign-up' }])
  })

  it('resolves image paths and keeps absolute URLs', () => {
    expect(absoluteUrl('/branding/social/printy-social-preview.png', SITE)).toBe('https://printy.ke/branding/social/printy-social-preview.png')
    expect(absoluteUrl('https://cdn.example.com/card.png', SITE)).toBe('https://cdn.example.com/card.png')
  })
})
