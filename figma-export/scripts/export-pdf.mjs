import { chromium } from '@playwright/test'
import { mkdirSync, existsSync } from 'node:fs'
import { mockApi } from './dashboard-mock.js'

const BASE = process.env.PRINTY_BASE_URL || 'http://localhost:3000'
const OUT = 'figma-export/pdf'

// role: null -> public page (no auth cookies, so guest middleware won't redirect)
// role: 'admin'|'buyer'|'manager'|'printer' -> dashboard (auth cookies + mocked API)
const ROUTES = [
  { name: 'component-sheet', path: '/figma-export-preview', role: null },
  // public
  { name: 'marketing-home', path: '/', role: null },
  { name: 'marketing-about', path: '/about', role: null },
  { name: 'marketing-how-it-works', path: '/how-it-works', role: null },
  { name: 'marketing-for-managers', path: '/for-managers', role: null },
  { name: 'marketing-for-shops', path: '/for-shops', role: null },
  { name: 'marketing-help', path: '/help', role: null },
  { name: 'marketing-contact', path: '/contact', role: null },
  { name: 'marketing-quote', path: '/quote', role: null },
  { name: 'marketing-privacy', path: '/privacy', role: null },
  { name: 'marketing-terms', path: '/terms', role: null },
  { name: 'marketing-legal', path: '/legal', role: null },
  { name: 'auth-sign-in', path: '/sign-in', role: null },
  { name: 'auth-sign-up', path: '/sign-up', role: null },
  { name: 'auth-forgot-password', path: '/auth/forgot-password', role: null },
  { name: 'auth-reset-password', path: '/auth/reset-password', role: null },
  { name: 'auth-confirm-email', path: '/auth/confirm-email', role: null },
  { name: 'track-index', path: '/track', role: null },
  // dashboards
  { name: 'admin-overview', path: '/app/admin', role: 'admin' },
  { name: 'admin-jobs', path: '/app/admin/jobs', role: 'admin' },
  { name: 'admin-quotes', path: '/app/admin/quotes', role: 'admin' },
  { name: 'admin-managers', path: '/app/admin/managers', role: 'admin' },
  { name: 'admin-printers', path: '/app/admin/printers', role: 'admin' },
  { name: 'admin-custody', path: '/app/admin/custody', role: 'admin' },
  { name: 'admin-disputes', path: '/app/admin/disputes', role: 'admin' },
  { name: 'buyer-overview', path: '/app/buyer', role: 'buyer' },
  { name: 'buyer-new-job', path: '/app/buyer/new', role: 'buyer' },
  { name: 'buyer-job-detail', path: '/app/buyer/jobs/101', role: 'buyer' },
  { name: 'manager-overview', path: '/app/manager', role: 'manager' },
  { name: 'manager-jobs', path: '/app/manager/jobs', role: 'manager' },
  { name: 'manager-quotes', path: '/app/manager/quotes', role: 'manager' },
  { name: 'manager-clients', path: '/app/manager/clients', role: 'manager' },
  { name: 'manager-rates', path: '/app/manager/rates', role: 'manager' },
  { name: 'manager-setup', path: '/app/manager/setup', role: 'manager' },
  { name: 'manager-quote-detail', path: '/app/manager/quotes/41', role: 'manager' },
  { name: 'printer-overview', path: '/app/printer', role: 'printer' },
  { name: 'printer-shop', path: '/app/printer/shop', role: 'printer' },
  { name: 'printer-rates', path: '/app/printer/rates', role: 'printer' },
  { name: 'printer-setup', path: '/app/printer/setup', role: 'printer' },
  { name: 'printer-payouts', path: '/app/printer/payouts', role: 'printer' },
  { name: 'printer-job-detail', path: '/app/printer/jobs/101', role: 'printer' },
  { name: 'app-messages', path: '/app/messages', role: 'buyer' },
  { name: 'app-settings', path: '/app/settings', role: 'buyer' },
  { name: 'app-offline-claim', path: '/app/offline-claim', role: 'buyer' },
  { name: 'app-client-invite', path: '/app/client-invite', role: 'buyer' },
]

const DESKTOP = { width: 1440, height: 1000 }
const MOBILE = { width: 390, height: 900 }

function authCookies(role) {
  const roleVal = role === 'admin' ? 'super_admin' : role
  return [
    { name: 'printy_access_token', value: 'mock-access-' + role, url: BASE },
    { name: 'printy_refresh_token', value: 'mock-refresh-' + role, url: BASE },
    { name: 'printy_active_role', value: roleVal, url: BASE },
    { name: 'printy_remember_me', value: '1', url: BASE },
  ]
}

async function newPage(browser, vp, route) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1 })
  if (route.role) await ctx.addCookies(authCookies(route.role))
  const page = await ctx.newPage()
  await page.route('**/api/**', async (r) => {
    const method = r.request().method()
    const fullUrl = r.request().url()
    try {
      const { status, body } = mockApi(method, fullUrl, route.role ?? 'buyer')
      await r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    } catch {
      await r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'mock-failed' }) })
    }
  })
  try {
    await page.goto(BASE + route.path, { waitUntil: 'networkidle', timeout: 60000 })
  } catch {
    await page.goto(BASE + route.path, { waitUntil: 'load', timeout: 60000 })
  }
  await page.waitForLoadState('domcontentloaded').catch(() => {})
  await page.evaluate(() => document.fonts.ready).catch(() => {})
  await page.waitForTimeout(1100)
  return { page, ctx }
}

async function exportOne(route) {
  const browser = await chromium.launch()
  const variants = [
    ['desktop', DESKTOP, OUT + '/desktop'],
    ['mobile', MOBILE, OUT + '/mobile'],
  ]
  for (const [label, vp, dir] of variants) {
    mkdirSync(dir, { recursive: true })
    const outPath = dir + '/' + route.name + '.pdf'
    if (existsSync(outPath)) {
      console.log('SKIP [' + label + '] ' + route.name + ' (already exported)')
      continue
    }
    let done = false
    let method = ''

    // Primary: single-page PDF at exact content size (clean single sheet).
    for (let attempt = 1; attempt <= 2 && !done; attempt++) {
      try {
        const { page, ctx } = await newPage(browser, vp, route)
        try {
          const height = await page.evaluate(() => document.documentElement.scrollHeight)
          await page.pdf({
            path: outPath,
            width: vp.width + 'px',
            height: height + 'px',
            printBackground: true,
            margin: { top: '0px', bottom: '0px', left: '0px', right: '0px' },
            preferCSSPageSize: false,
          })
          done = true
          method = 'single ' + vp.width + 'x' + height + 'px'
        } finally {
          await ctx.close().catch(() => {})
        }
      } catch (err) {
        console.log('RETRY [' + label + '] ' + route.name + ' attempt ' + attempt + ': ' + err.message)
      }
    }

    // Fallback: paginated A3 landscape (standard wide format, renders reliably).
    if (!done) {
      try {
        const { page, ctx } = await newPage(browser, vp, route)
        try {
          await page.pdf({
            path: outPath,
            width: '420mm',
            height: '297mm',
            printBackground: true,
            margin: { top: '0mm', bottom: '0mm', left: '0mm', right: '0mm' },
            preferCSSPageSize: false,
          })
          done = true
          method = 'A3 landscape (paginated)'
        } finally {
          await ctx.close().catch(() => {})
        }
      } catch (err) {
        console.log('FAIL [' + label + '] ' + route.name + ' - ' + route.path + ': ' + err.message)
      }
    }

    if (done) {
      console.log('OK  [' + label + '] ' + route.name.padEnd(22) + ' ' + route.path + '  (' + method + ')')
    }
  }
  await browser.close()
}

(async () => {
  for (const r of ROUTES) {
    await exportOne(r)
  }
  console.log('\nPDF export complete.')
})()
