import { buildSitemapXml } from '../../app/shared/seo'

/**
 * /sitemap.xml is generated from PUBLIC_SEO_ROUTES so it can never drift from
 * the pages that actually exist. robots.txt points crawlers here.
 */
export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event)
  setHeader(event, 'content-type', 'application/xml; charset=utf-8')
  return buildSitemapXml(String(config.public.siteUrl || 'https://printy.ke'))
})
