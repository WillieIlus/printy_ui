import { chromium } from '@playwright/test'
import fs from 'node:fs/promises'
import path from 'node:path'

const BASE = 'http://localhost:3000'
const outDir = process.argv[2] || 'qa-artifacts/quote-pay-flow/walkthrough'
await fs.mkdir(outDir, { recursive: true })

const BUYER = {
  id: 33, email: 'qa.buyer@example.com', name: 'QA Buyer', role: 'client', roles: ['client'],
  primary_role: 'client', active_role: 'client', active_dashboard_role: 'client', dashboard_role: 'client',
  can_access_client_dashboard: true, is_email_verified: true, phone: '+254722000111',
}
const MANAGER = {
  id: 34, email: 'qa.manager@example.com', name: 'QA Manager', role: 'partner', roles: ['partner'],
  primary_role: 'partner', active_role: 'partner', active_dashboard_role: 'partner', dashboard_role: 'partner',
  can_access_partner_dashboard: true, is_email_verified: true,
}

const speedOptions = [
  { key: 'standard', label: 'Standard', price: '1228.00', turnaround_hours: 48, ready_label: 'Ready in 2 working days', surcharge_percent: 0, is_estimate: true },
  { key: 'faster', label: 'Faster', price: '1842.00', turnaround_hours: 24, ready_label: 'Ready in 1 working day', surcharge_percent: 50, is_estimate: true },
  { key: 'fastest', label: 'Fastest', price: '2456.00', turnaround_hours: 12, ready_label: 'Ready in 12 hours', surcharge_percent: 100, is_estimate: true },
]
const managerSpeedOptions = [
  { key: 'standard', label: 'Standard', price: '1000.00', turnaround_hours: 48, ready_label: '48 hours', surcharge_percent: 0, is_estimate: true },
  { key: 'faster', label: 'Faster', price: '1500.00', turnaround_hours: 24, ready_label: '24 hours', surcharge_percent: 50, is_estimate: true },
  { key: 'fastest', label: 'Fastest', price: '2000.00', turnaround_hours: 12, ready_label: '12 hours', surcharge_percent: 100, is_estimate: true },
]

function buyerRequest(mode) {
  const priceUpdated = mode === 'price-updated'
  const waiting = mode === 'waiting-artwork'
  const ready = mode === 'ready'
  const accepted = waiting || ready
  return {
    id: 51,
    request_reference: 'QR-20261204-0051',
    code: 'QR-20261204-0051',
    assigned_manager: { id: 34, display_name: 'QA Manager', short_title: 'Print Manager' },
    manager_selection_mode: 'client_selected',
    status: accepted ? 'closed' : 'quoted',
    raw_status: accepted ? 'closed' : 'quoted',
    status_label: accepted ? 'Quote accepted' : 'Quote received',
    customer_name: 'QA Buyer',
    spec_summary: [{
      title: 'Business cards',
      product_name: 'Business cards',
      spec_text: '90 x 55 mm, 350gsm, full colour both sides',
      quantity: 100,
      sides: 'Double-sided',
      color_mode: 'Full colour',
    }],
    delivery: { preference: 'delivery', address: '12 QA Street, Westlands, Nairobi' },
    artwork: {
      state: waiting || ready ? 'uploaded' : 'missing',
      reference: waiting || ready ? 'business-cards.pdf' : '',
      files: waiting || ready ? [{ id: 9, name: 'business-cards.pdf' }] : [],
      review: { state: ready ? 'approved' : 'pending' },
      approved: ready,
      payment_block_reason: ready ? null : waiting ? 'Waiting for your manager to approve the artwork' : 'Upload your artwork to pay',
    },
    latest_response: {
      id: 91,
      quote_reference: 'Q-20261204-0091',
      status: accepted ? 'accepted' : 'sent',
      raw_status: accepted ? 'accepted' : 'sent',
      status_label: accepted ? 'Accepted' : 'Sent',
      total: 1228,
      per_piece: 12.28,
      turnaround_days: 2,
      turnaround_hours: 48,
      estimated_ready_at: '2026-12-06T12:00:00+03:00',
      human_ready_text: 'Ready in 2 working days',
      turnaround_label: 'Standard',
      speed: { key: 'standard', label: 'Standard', turnaround_hours: 48, ready_label: 'Ready in 2 working days', surcharge_percent: 0, is_estimate: true },
      speed_options: speedOptions,
      created_at: '2026-12-04T09:10:00+03:00',
      sent_at: '2026-12-04T09:10:00+03:00',
    },
    created_at: '2026-12-04T09:00:00+03:00',
    updated_at: '2026-12-04T09:10:00+03:00',
  }
}

function buyerResponse(mode) {
  const priceUpdated = mode === 'price-updated'
  const waiting = mode === 'waiting-artwork'
  const ready = mode === 'ready'
  const accepted = waiting || ready
  return {
    id: 91,
    request_id: 51,
    price: '1228.00',
    currency: 'KES',
    turnaround_days: 2,
    turnaround_hours: 48,
    status: accepted ? 'accepted' : 'sent',
    latest_message: '',
    unread_count: 0,
    payment: accepted ? { id: 301, status: 'pending', payer_phone: '254722000111' } : null,
    per_piece: 12.28,
    spec_summary: buyerRequest(mode).spec_summary,
    delivery: buyerRequest(mode).delivery,
    ready_text: 'Ready in 2 working days',
    holder: 'QA Manager',
    price_updated: priceUpdated,
    price_updated_old_total: priceUpdated ? '1100.00' : null,
    price_updated_new_total: priceUpdated ? '1228.00' : null,
    price_acknowledged_at: null,
    date_updated: false,
    date_updated_old: null,
    date_updated_new: null,
    date_acknowledged_at: null,
    due_date: '2026-12-06T12:00:00+03:00',
    speed: buyerRequest(mode).latest_response.speed,
    speed_options: speedOptions,
    created_at: '2026-12-04T09:10:00+03:00',
    updated_at: '2026-12-04T09:10:00+03:00',
  }
}

function managerRow(mode) {
  const sent = mode === 'sent'
  return {
    id: 51,
    reference: 'QR-20261204-0051',
    code: 'QR-20261204-0051',
    quote_request_reference: 'QR-20261204-0051',
    quote_reference: sent ? 'Q-20261204-0091' : null,
    product: 'Business cards',
    status: sent ? 'sent' : 'pending',
    raw_status: sent ? 'sent' : 'pending',
    status_label: sent ? 'Sent' : 'Pending',
    customer_name: 'QA Buyer',
    client_name: 'QA Buyer',
    shop_name: 'QA Press',
    assigned_manager_name: 'QA Manager',
    request_snapshot: {},
    latest_response: sent ? {
      id: 91, status: 'sent', quote_reference: 'Q-20261204-0091', total: 1228,
      sent_at: '2026-12-04T09:10:00+03:00',
    } : null,
    managed_job: null,
    artwork: mode === 'artwork'
      ? {
          state: 'uploaded', reference: 'business-cards.pdf', files: [{ id: 9, name: 'business-cards.pdf', download_url: '' }],
          review: { state: 'pending' }, approved: false,
          payment_block_reason: 'Waiting for your manager to approve the artwork',
        }
      : {
          state: 'missing', reference: '', files: [], review: { state: 'pending' }, approved: false,
          payment_block_reason: 'Upload your artwork to pay',
        },
    client_email: 'qa.buyer@example.com',
    client_phone: '254722000111',
    on_behalf_of_user_id: 33,
    fee_waived: false,
    created_at: '2026-12-04T09:00:00+03:00',
    updated_at: '2026-12-04T09:10:00+03:00',
  }
}

function managerDetail(mode) {
  return {
    id: 51,
    request_reference: 'QR-20261204-0051',
    code: 'QR-20261204-0051',
    assigned_manager: { id: 34, display_name: 'QA Manager', short_title: 'Print Manager' },
    status: mode === 'sent' ? 'quoted' : 'submitted',
    raw_status: mode === 'sent' ? 'quoted' : 'submitted',
    status_label: mode === 'sent' ? 'Quote received' : 'Waiting for quote',
    customer_name: 'QA Buyer',
    delivery: { preference: 'delivery', address: '12 QA Street, Westlands, Nairobi' },
    delivery_address: '12 QA Street, Westlands, Nairobi',
    latest_response: managerRow(mode).latest_response,
    artwork: managerRow(mode).artwork,
    created_at: '2026-12-04T09:00:00+03:00',
    updated_at: '2026-12-04T09:10:00+03:00',
  }
}

function shopOptions() {
  return {
    summary: '100 business cards',
    missing_fields: [],
    results: [{
      shop_id: 10,
      id: 10,
      name: 'QA Press',
      location: 'Nairobi CBD',
      eligible: true,
      production_cost: '1000.00',
      printer_quoted_price: 'KSh 1,000',
      ineligible_reason: '',
      cost_lines: [
        { label: 'Paper', total: '600.00' },
        { label: 'Printing', total: '350.00' },
        { label: 'Finishing', total: '50.00' },
      ],
    }],
    matched_count: 1,
    results_count: 1,
    pricing_snapshot: { source: 'qa' },
  }
}

function pricingPreview() {
  return {
    quote_request_id: 51,
    selected_shop_id: 10,
    breakdown: {
      production_cost: '1000.00',
      markup_pct: '22.80',
      markup_amount: '228.00',
      platform_fee: '91.00',
      client_total: '1228.00',
      broker_client_price: '1228.00',
      fee_waived: false,
    },
    eligible_shops: shopOptions().results,
    missing_fields: [],
  }
}

function prefill() {
  return {
    quote_request_id: 51,
    product_type: 'business_card',
    product_variant: 'standard',
    quantity: 100,
    size: { width_mm: 90, height_mm: 55, label: '90 x 55 mm' },
    paper: { gsm: 350, type: 'matte', tier: 'premium' },
    print: { sides: 'double', color_mode: 'full_colour' },
    finishing: [],
    turnaround: 'standard',
    client_notes: 'Please match the approved brand colours.',
    uploaded_artwork_url: '',
    builder_payload: {},
  }
}

async function routesFor(page, user, mode) {
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url())
    const p = url.pathname.replace(/^\/api/, '')
    const send = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (p === '/auth/login/') return send({ access: 'qa-access', refresh: 'qa-refresh', user })
    if (p === '/auth/me/') return send(user)
    if (p.startsWith('/me/notifications')) return send({ results: [], count: 0, unread_count: 0 })
    if (p === '/dashboard/partner/quotes/') return send({ results: [managerRow(mode)] })
    if (p === '/dashboard/partner/quotes/51/') return send({ role: 'partner', quote: managerRow(mode) })
    if (p === '/profiles/me/manager-profile/') return send({ default_markup_rate: 0.228 })
    if (p === '/dashboard/partner/profile/') return send({ default_markup_rate: 0.228 })
    if (p === '/dashboard/manager/quote-requests/51/prefill/') return send(prefill())
    if (p === '/dashboard/partner/quotes/51/shop-options/') return send(shopOptions())
    if (p === '/dashboard/manager/quote-requests/51/preview-pricing/') return send(pricingPreview())
    if (p === '/workflow/quote-requests/51/') return send(managerDetail(mode))
    if (p.startsWith('/pricing/speed-options/')) return send({ options: managerSpeedOptions })
    if (p === '/client/requests/51/') return send(buyerRequest(mode))
    if (p === '/client/responses/') return send({ results: [buyerResponse(mode)] })
    if (p === '/client/responses/91/accept/') return send({ id: 91, request_id: 51, status: 'accepted', payment_id: 301, payment_status: 'pending' })
    if (p === '/client/responses/91/acknowledge/') return send({ status: 'acknowledged' })
    if (p === '/client/responses/91/acknowledge-date/') return send({ status: 'acknowledged' })
    if (p === '/payments/stk-push/') return send({ payment_id: 301, status: 'pending', checkout_request_id: 'ws_CO_QA', merchant_request_id: 'mr_QA' }, 201)
    if (p === '/payments/301/') return send({ id: 301, status: 'paid', is_terminal: true, is_paid: true, mpesa_receipt_number: 'QAB123XYZ', result_desc: 'The service request is processed successfully.' })
    return send({ detail: 'QA mock: not found', path: p }, 404)
  })
}

async function signIn(page, user, target) {
  await page.goto(`${BASE}/sign-in?redirect=${encodeURIComponent(target)}`, { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(2500)
  const submit = page.locator('form button[type="submit"]')
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await page.locator('input[type="email"]').fill(user.email)
    await page.locator('input[type="password"]').fill('Pass12345')
    await page.waitForTimeout(400)
    if (await submit.isEnabled()) break
  }
  if (!(await submit.isEnabled())) throw new Error('Sign-in form did not hydrate')
  await submit.click()
  await page.waitForURL(url => url.pathname + url.search === target || url.pathname + url.search.startsWith(`${target}&`), { timeout: 15000 })
  await page.waitForTimeout(1100)
}

async function shot(page, name) {
  await page.waitForLoadState('domcontentloaded')
  await page.waitForTimeout(900)
  await page.screenshot({ path: path.join(outDir, name), fullPage: true })
}

async function checkOverflow(page, label) {
  const size = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }))
  const ok = size.scrollWidth <= size.clientWidth && size.bodyScrollWidth <= size.clientWidth
  console.log('overflow', label, ok ? 'OK' : 'FAIL', size)
}

async function open(browser, user, mode, target) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(String(error)))
  await routesFor(page, user, mode)
  await signIn(page, user, target)
  return { context, page, errors }
}

const browser = await chromium.launch()
try {
  for (const mode of ['received', 'price-updated', 'waiting-artwork', 'ready']) {
    const buyer = await open(browser, BUYER, mode, '/app/buyer/orders/51?type=request')
    await shot(buyer.page, `buyer-quote-${mode}-desktop.png`)
    await buyer.page.setViewportSize({ width: 390, height: 844 })
    await shot(buyer.page, `buyer-quote-${mode}-mobile-390.png`)
    await checkOverflow(buyer.page, `buyer ${mode} 390`)
    if (mode === 'ready') {
      await buyer.page.setViewportSize({ width: 1440, height: 1100 })
      await buyer.page.locator('input[type="tel"]').fill('0722000111')
      await buyer.page.getByRole('button', { name: 'Pay with M-Pesa' }).click()
      await buyer.page.waitForTimeout(4500)
      await shot(buyer.page, 'buyer-quote-paid-desktop.png')
      await buyer.page.setViewportSize({ width: 390, height: 844 })
      await shot(buyer.page, 'buyer-quote-paid-mobile-390.png')
      await checkOverflow(buyer.page, 'buyer paid 390')
    }
    console.log(`buyer ${mode} errors`, buyer.errors)
    await buyer.context.close()
  }

  const prepare = await open(browser, MANAGER, 'prepare', '/app/manager/quotes/51')
  await prepare.page.getByRole('button', { name: 'Calculate' }).click()
  await prepare.page.waitForTimeout(1200)
  await shot(prepare.page, 'manager-quote-prepare-desktop.png')
  await prepare.page.setViewportSize({ width: 390, height: 844 })
  await shot(prepare.page, 'manager-quote-prepare-mobile-390.png')
  await checkOverflow(prepare.page, 'manager prepare 390')
  console.log('manager prepare errors', prepare.errors)
  await prepare.context.close()

  const artwork = await open(browser, MANAGER, 'artwork', '/app/manager/quotes/51')
  await shot(artwork.page, 'manager-quote-artwork-approval-desktop.png')
  await artwork.page.setViewportSize({ width: 390, height: 844 })
  await shot(artwork.page, 'manager-quote-artwork-approval-mobile-390.png')
  await checkOverflow(artwork.page, 'manager artwork 390')
  console.log('manager artwork errors', artwork.errors)
  await artwork.context.close()

  const sent = await open(browser, MANAGER, 'sent', '/app/manager/quotes/51')
  await shot(sent.page, 'manager-quote-sent-desktop.png')
  await sent.page.setViewportSize({ width: 390, height: 844 })
  await shot(sent.page, 'manager-quote-sent-mobile-390.png')
  await checkOverflow(sent.page, 'manager sent 390')
  console.log('manager sent errors', sent.errors)
  await sent.context.close()
} finally {
  await browser.close()
}
