import type { MaybeRef } from 'vue'
import { toValue } from 'vue'
import { BRAND_ASSETS } from '~/shared/brand'
import { normalizeSiteUrl, pageSeoHead } from '~/shared/seo'

export interface PageSeoOptions {
  title?: MaybeRef<string>
  description?: MaybeRef<string>
  /** Path resolved against the site URL, or an absolute image URL. */
  image?: string
  /** Keep the page out of search results (auth, tracking, tokens). */
  noindex?: boolean
  type?: 'website' | 'article'
}

/**
 * Per-page SEO: a canonical URL for this route (never the homepage), a
 * description, and matching Open Graph / Twitter tags.
 *
 * The site-wide head in nuxt.config.ts only carries brand defaults; every
 * public page opts in here so /terms does not claim to be https://printy.ke/.
 */
export function usePageSeo(options: PageSeoOptions = {}): void {
  const route = useRoute()
  const config = useRuntimeConfig()
  const siteUrl = normalizeSiteUrl(String(config.public.siteUrl || ''))

  useHead(computed(() => pageSeoHead({
    title: toValue(options.title),
    description: toValue(options.description),
    image: options.image || BRAND_ASSETS.socialPreview,
    noindex: options.noindex,
    type: options.type,
  }, route.path, siteUrl)))
}
