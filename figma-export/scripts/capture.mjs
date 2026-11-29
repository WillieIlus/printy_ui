import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

const BASE = process.env.PRINTY_BASE_URL || 'http://localhost:3000'
const OUT = 'figma-export'

// Public-site templates (auto-detected from app/pages + app/layouts, public scope).
// Token-gated dynamic routes (/track/[token], /notifications/[id], /client/[token])
// are excluded — they render auth walls without valid tokens.
const ROUTES = [
  { name: 'component-sheet', path: '/figma-export-preview' },
  { name: 'marketing-home', path: '/' },
  { name: 'marketing-about', path: '/about' },
  { name: 'marketing-how-it-works', path: '/how-it-works' },
  { name: 'marketing-for-managers', path: '/for-managers' },
  { name: 'marketing-for-shops', path: '/for-shops' },
  { name: 'marketing-help', path: '/help' },
  { name: 'marketing-contact', path: '/contact' },
  { name: 'marketing-quote', path: '/quote' },
  { name: 'marketing-privacy', path: '/privacy' },
  { name: 'marketing-terms', path: '/terms' },
  { name: 'marketing-legal', path: '/legal' },
  { name: 'auth-sign-in', path: '/sign-in' },
  { name: 'auth-sign-up', path: '/sign-up' },
  { name: 'auth-forgot-password', path: '/forgot-password' },
  { name: 'auth-reset-password', path: '/reset-password' },
  { name: 'auth-change-password', path: '/change-password' },
  { name: 'auth-confirm-email', path: '/confirm-email' },
  { name: 'track-index', path: '/track' },
  { name: 'notifications-index', path: '/notifications' },
]

const DESKTOP = { width: 1440, height: 1000 }
const MOBILE = { width: 390, height: 900 }

async function capture(route) {
  const browser = await chromium.launch()
  const variants = [
    ['desktop', DESKTOP, `${OUT}/desktop`],
    ['mobile', MOBILE, `${OUT}/mobile`],
  ]
  for (const [label, vp, dir] of variants) {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1 })
    const page = await ctx.newPage()
    const url = `${BASE}${route.path}`
    try {
      await page.goto(url, { waitUntil: 'networkidle', timeout: 60_000 })
    } catch {
      await page.goto(url, { waitUntil: 'load', timeout: 60_000 })
    }
    await page.waitForLoadState('domcontentloaded').catch(() => {})
    await page.waitForTimeout(900)
    mkdirSync(dir, { recursive: true })
    const png = `${dir}/${route.name}.png`
    await page.screenshot({ path: png, fullPage: true })
    const html = `${dir}/${route.name}.html`
    writeFileSync(html, await page.content())
    console.log(`OK  [${label}] ${route.name.padEnd(26)} ${route.path}`)
    await ctx.close()
  }
  await browser.close()
}

(async () => {
  for (const r of ROUTES) {
    await capture(r)
  }
  console.log('\nCapture complete.')
})()
