/**
 * Item 7 — every page requested /track/_payload.json and got a 404
 * (QA BUG-034).
 *
 * Nuxt prefetches the payload of a prerendered route when a <NuxtLink> to it
 * is visible (the footer links /track on every page). The payload is generated
 * as its own prerender route, `<route>/_payload.json`, so a broader
 * `prerender: false` rule (here '/track/**') silently stopped it from being
 * written.
 */
import { describe, expect, it } from 'vitest'
import { getRouteRules } from '#app'

// Public routes prerendered in nuxt.config.ts routeRules.
const PRERENDERED = ['/', '/track', '/terms', '/privacy', '/help', '/join/manager', '/auth/forgot-password', '/auth/reset-password', '/auth/confirm-email', '/auth/change-password']

function payloadPath(route: string) {
  return route === '/' ? '/_payload.json' : `${route}/_payload.json`
}

describe('prerendered routes ship their payload', () => {
  it.each(PRERENDERED)('%s is prerendered and so is its _payload.json', async (route) => {
    const page = await getRouteRules({ path: route })
    expect(page.prerender, `${route} should be prerendered`).toBe(true)
    const payload = await getRouteRules({ path: payloadPath(route) })
    expect(payload.prerender, `${payloadPath(route)} must not be excluded from prerender`).not.toBe(false)
  })

  it('token lookups under /track/ are still not prerendered', async () => {
    const rules = await getRouteRules({ path: '/track/ABC123' })
    expect(rules.prerender).toBe(false)
  })

  it.each(['/app', '/app/buyer', '/app/buyer/new', '/app/manager', '/app/manager/quotes', '/app/manager/jobs', '/app/printer', '/notifications', '/client/abc', '/q/token'])('%s is never prerendered into a signed-out redirect stub', async (route) => {
    const rules = await getRouteRules({ path: route })
    expect(rules.prerender).toBe(false)
  })
})
