import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { mockApi } from './dashboard-mock.js'

const BASE = process.env.PRINTY_BASE_URL || 'http://localhost:3000'
const OUT = 'figma-export'

// Dashboard routes → role used to authenticate the mocked session.
// Role drives the workspace shell, nav, and which dashboard home renders.
const ROUTES = [
  // Admin (super_admin)
  { name: 'admin-overview', path: '/app/admin', role: 'admin' },
  { name: 'admin-jobs', path: '/app/admin/jobs', role: 'admin' },
  { name: 'admin-quotes', path: '/app/admin/quotes', role: 'admin' },
  { name: 'admin-managers', path: '/app/admin/managers', role: 'admin' },
  { name: 'admin-printers', path: '/app/admin/printers', role: 'admin' },
  { name: 'admin-custody', path: '/app/admin/custody', role: 'admin' },
  { name: 'admin-disputes', path: '/app/admin/disputes', role: 'admin' },
  // Buyer (client)
  { name: 'buyer-overview', path: '/app/buyer', role: 'buyer' },
  { name: 'buyer-new-job', path: '/app/buyer/new', role: 'buyer' },
  { name: 'buyer-job-detail', path: '/app/buyer/jobs/101', role: 'buyer' },
  // Manager (partner)
  { name: 'manager-overview', path: '/app/manager', role: 'manager' },
  { name: 'manager-jobs', path: '/app/manager/jobs', role: 'manager' },
  { name: 'manager-quotes', path: '/app/manager/quotes', role: 'manager' },
  { name: 'manager-clients', path: '/app/manager/clients', role: 'manager' },
  { name: 'manager-rates', path: '/app/manager/rates', role: 'manager' },
  { name: 'manager-setup', path: '/app/manager/setup', role: 'manager' },
  { name: 'manager-quote-detail', path: '/app/manager/quotes/41', role: 'manager' },
  // Printer (production)
  { name: 'printer-overview', path: '/app/printer', role: 'printer' },
  { name: 'printer-shop', path: '/app/printer/shop', role: 'printer' },
  { name: 'printer-rates', path: '/app/printer/rates', role: 'printer' },
  { name: 'printer-setup', path: '/app/printer/setup', role: 'printer' },
  { name: 'printer-payouts', path: '/app/printer/payouts', role: 'printer' },
  { name: 'printer-job-detail', path: '/app/printer/jobs/101', role: 'printer' },
  // Shared (client session)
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
    { name: 'printy_access_token', value: `mock-access-${role}`, url: BASE },
    { name: 'printy_refresh_token', value: `mock-refresh-${role}`, url: BASE },
    { name: 'printy_active_role', value: roleVal, url: BASE },
    { name: 'printy_remember_me', value: '1', url: BASE },
  ]
}

async function capture(route) {
  const browser = await chromium.launch()
  const variants = [
    ['desktop', DESKTOP, `${OUT}/desktop`],
    ['mobile', MOBILE, `${OUT}/mobile`],
  ]
  for (const [label, vp, dir] of variants) {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1 })
    await ctx.addCookies(authCookies(route.role))
    const page = await ctx.newPage()

    // Intercept every API call and answer with mocked data (no backend exists).
    await page.route('**/api/**', async (r) => {
      const method = r.request().method()
      const fullUrl = r.request().url()
      try {
        const { status, body } = mockApi(method, fullUrl, route.role)
        await r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
      } catch (err) {
        await r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: String(err) }) })
      }
    })

    const url = `${BASE}${route.path}`
    try {
      await page.goto(url, { waitUntil: 'networkidle', timeout: 60_000 })
    } catch {
      await page.goto(url, { waitUntil: 'load', timeout: 60_000 })
    }
    await page.waitForLoadState('domcontentloaded').catch(() => {})
    // Let stores settle after hydration + mocked fetches.
    await page.waitForTimeout(1200)

    mkdirSync(dir, { recursive: true })
    await page.screenshot({ path: `${dir}/${route.name}.png`, fullPage: true })
    writeFileSync(`${dir}/${route.name}.html`, await page.content())
    console.log(`OK  [${label}] ${route.name.padEnd(22)} ${route.path}`)
    await ctx.close()
  }
  await browser.close()
}

(async () => {
  for (const r of ROUTES) {
    await capture(r)
  }
  console.log('\nDashboard capture complete.')
})()
