/**
 * One source of truth for what search engines may index and what belongs in
 * /sitemap.xml.
 *
 * Only public, indexable pages go in PUBLIC_SEO_ROUTES. The app, auth screens,
 * tracking and client token links are deliberately noindex (see routeRules in
 * nuxt.config.ts), so they must never appear in the sitemap.
 */

export interface SeoRoute {
  /** Absolute path on the site, e.g. "/join/manager". */
  path: string
  changefreq: 'daily' | 'weekly' | 'monthly' | 'yearly'
  priority: number
}

export const PUBLIC_SEO_ROUTES: readonly SeoRoute[] = [
  { path: '/', changefreq: 'weekly', priority: 1 },
  { path: '/join/manager', changefreq: 'monthly', priority: 0.8 },
  { path: '/help', changefreq: 'monthly', priority: 0.5 },
  { path: '/terms', changefreq: 'monthly', priority: 0.4 },
  { path: '/privacy', changefreq: 'monthly', priority: 0.4 },
  { path: '/legal', changefreq: 'monthly', priority: 0.3 },
] as const

export const DEFAULT_SEO_DESCRIPTION =
  'Printy helps Kenyan print buyers estimate jobs, review quotes, pay, and track production in one workflow.'

/** Trim trailing slashes so canonical URLs never double up. */
export function normalizeSiteUrl(siteUrl: string): string {
  const value = siteUrl.trim().replace(/\/+$/, '')
  return value || 'https://printy.ke'
}

/**
 * Absolute canonical URL for a route. Query strings and fragments never become
 * part of a canonical: /sign-up?role=manager canonicalises to /sign-up.
 */
export function canonicalUrl(path: string, siteUrl: string): string {
  const base = normalizeSiteUrl(siteUrl)
  const clean = (path.split(/[?#]/)[0] ?? '/').trim()
  if (!clean || clean === '/') return `${base}/`
  const withSlash = clean.startsWith('/') ? clean : `/${clean}`
  return `${base}${withSlash.replace(/\/+$/, '')}`
}

/** Render the sitemap exactly as /sitemap.xml serves it. */
export function buildSitemapXml(siteUrl: string, routes: readonly SeoRoute[] = PUBLIC_SEO_ROUTES): string {
  const base = normalizeSiteUrl(siteUrl)
  const urls = routes
    .map((route) => {
      const loc = route.path === '/' ? `${base}/` : `${base}${route.path}`
      return [
        '  <url>',
        `    <loc>${loc}</loc>`,
        `    <changefreq>${route.changefreq}</changefreq>`,
        `    <priority>${route.priority.toFixed(1)}</priority>`,
        '  </url>',
      ].join('\n')
    })
    .join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
}

export interface PageSeoInput {
  title?: string
  description?: string
  /** Absolute image URL, or a path resolved against the site URL. */
  image?: string
  noindex?: boolean
  type?: 'website' | 'article'
}

/** The exact head a page should carry. Pure, so it is easy to test. */
export function pageSeoHead(input: PageSeoInput, path: string, siteUrl: string) {
  const canonical = canonicalUrl(path, siteUrl)
  const image = absoluteUrl(input.image || '', siteUrl)
  const title = input.title?.trim() || 'Printy'
  const description = input.description?.trim() || DEFAULT_SEO_DESCRIPTION

  return {
    title,
    meta: [
      { name: 'description', content: description },
      ...(input.noindex ? [{ name: 'robots', content: 'noindex,nofollow' }] : []),
      { property: 'og:type', content: input.type ?? 'website' },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:url', content: canonical },
      { property: 'og:image', content: image },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: title },
      { name: 'twitter:description', content: description },
      { name: 'twitter:image', content: image },
    ],
    link: [{ rel: 'canonical', href: canonical }],
  }
}

/** Resolve a path like /branding/x.png against the site, leaving full URLs alone. */
export function absoluteUrl(pathOrUrl: string, siteUrl: string): string {
  if (/^https?:\/\//.test(pathOrUrl)) return pathOrUrl
  const base = normalizeSiteUrl(siteUrl)
  return `${base}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`
}
