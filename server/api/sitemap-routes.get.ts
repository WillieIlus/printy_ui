import { PUBLIC_SEO_ROUTES } from '../../app/shared/seo'

interface SeoRoute {
  loc: string
  changefreq: string
  priority: number
}

/**
 * Machine-readable view of the same list /sitemap.xml is built from.
 * Kept for tooling that wants the routes without parsing XML.
 */
export default defineEventHandler((): SeoRoute[] => {
  return PUBLIC_SEO_ROUTES.map(route => ({
    loc: route.path,
    changefreq: route.changefreq,
    priority: route.priority,
  }))
})
