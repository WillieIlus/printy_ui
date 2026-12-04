import { chromium } from '@playwright/test'
import fs from 'node:fs/promises'
import path from 'node:path'

const BASE = 'http://localhost:3000'
const outDir = process.argv[2] || 'qa-artifacts/frontend-consistency/after'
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
const PRINTER = {
  id: 35, email: 'qa.printer@example.com', name: 'QA Printer', role: 'production', roles: ['production'],
  primary_role: 'production', active_role: 'production', active_dashboard_role: 'production', dashboard_role: 'production',
  can_access_production_dashboard: true, is_email_verified: true,
}

const stages = [
  { key: 'quote', label: 'Quote', index: 1, state: 'done', is_current: false, is_done: true, is_action_needed: false, sub: 'Quote accepted' },
  { key: 'artwork', label: 'Artwork', index: 2, state: 'done', is_current: false, is_done: true, is_action_needed: false, sub: 'Artwork approved' },
  { key: 'payment', label: 'Payment', index: 3, state: 'done', is_current: false, is_done: true, is_action_needed: false, sub: 'Payment held' },
  { key: 'production', label: 'Production', index: 4, state: 'current', is_current: true, is_done: false, is_action_needed: false, sub: 'Printing' },
  { key: 'finishing', label: 'Finishing', index: 5, state: 'upcoming', is_current: false, is_done: false, is_action_needed: false, sub: 'Finishing' },
  { key: 'qc', label: 'Quality check', index: 6, state: 'upcoming', is_current: false, is_done: false, is_action_needed: false, sub: 'Quality check' },
  { key: 'delivery', label: 'Delivery', index: 7, state: 'upcoming', is_current: false, is_done: false, is_action_needed: false, sub: 'Ready for dispatch' },
]

function cardFor(role) {
  const owner = role === 'buyer'
    ? { role: 'manager', label: 'Waiting on your manager' }
    : { role: 'printer', label: 'Waiting on the printer' }
  return {
    id: '51',
    viewer: { role },
    jobs: [{
      id: 51,
      code: 'QR-20261204-0051',
      title: '100 business cards',
      stage: { key: 'production', label: 'Production' },
      owner,
      next_action: { code: 'none', label: 'Printing', actor: 'printer', params: { job_id: 51 } },
      workflow: {
        stages,
        current: { key: 'production', index: 4, label: 'Production', substate: 'Printing', state: 'current' },
        completed: false, cancelled: false, disputed: false,
        owner, next_action: { code: 'none', label: 'Printing', target: null, actor: 'printer' },
        is_action_needed: false, due_at: '2026-12-06T12:00:00+03:00', is_late: false,
      },
      due: { due_at: '2026-12-06T12:00:00+03:00' },
      thread: [
        { id: 'e1', type: 'stage', at: '2026-12-04T10:00:00+03:00', actor: { role: 'manager', name: 'QA Manager' }, title: 'Production started', body: '' },
        { id: 'e2', type: 'payment', at: '2026-12-04T09:40:00+03:00', actor: { role: 'buyer', name: 'QA Buyer' }, title: 'Payment held in escrow', body: '' },
      ],
      secondary_actions: [],
      manager: { id: 34, name: 'QA Manager' },
      client: { id: 33, name: 'QA Buyer' },
      shop: { id: 10, name: 'QA Press' },
      internal_status: 'in_production',
      delivery: { address: '12 QA Street, Westlands, Nairobi', method: 'delivery' },
    }],
  }
}

function buyerJob() {
  return {
    id: 51, reference: 'MJ-20261204-0051', job_reference: 'MJ-20261204-0051', code: 'MJ-20261204-0051',
    quote_request_id: 51, quote_id: 51, title: '100 business cards', status: 'in_production', payment_status: 'confirmed',
    assignment_status: 'in_production', requested_deadline: '2026-12-06T12:00:00+03:00', updated_at: '2026-12-04T10:00:00+03:00',
    artwork_uploaded: true, artwork_required: true, artwork_missing: false, can_dispatch: false,
    artwork_status_label: 'Artwork approved', artwork_reminder_sent: false,
    artwork_confirmation: { state: 'not_required', requested_at: null, requested_by: null, responded_at: null, responded_by: null, note: '' },
    payment_confirmed: true, pricing: { client_total: '1228.00' },
    timing: { due_date: '2026-12-06T12:00:00+03:00', is_late: false, stage_label: 'Production', current_stage: 'production', stage_owner: 'printer' },
    next_step: { stage_label: 'Assigned', owner_role: 'manager', is_mine: false },
    from_quote_ref: 'QR-20261204-0051', quote_reference: 'QR-20261204-0051', quote_request_reference: 'QR-20261204-0051',
  }
}

function managerJob() {
  return {
    id: 51, reference: 'MJ-20261204-0051', job_reference: 'MJ-20261204-0051',
    quote_request_id: 51, quote_id: 51, quote_request_reference: 'QR-20261204-0051', quote_reference: 'QR-20261204-0051',
    tracking_reference: 'MJ-20261204-0051', title: '100 business cards', status: 'in_production', payment_status: 'confirmed',
    assignment_status: 'in_production', requested_deadline: '2026-12-06T12:00:00+03:00', updated_at: '2026-12-04T10:00:00+03:00',
    artwork_uploaded: true, artwork_required: true, artwork_missing: false, can_dispatch: false,
    artwork_status_label: 'Artwork approved', artwork_reminder_sent: false,
    artwork_confirmation: { state: 'not_required', requested_at: null, requested_by: null, responded_at: null, responded_by: null, note: '' },
    payment_confirmed: true, pricing: { client_total: '1228.00', production_cost: '1000.00', gross_margin: '228.00', printy_fee: '91.00', manager_payout: '137.00' },
    client_name: 'QA Buyer', assigned_shop_name: 'QA Press', assigned_shop_id: 10,
    is_late: false, dispatched_at: '2026-12-04T09:55:00+03:00',
    timing: { due_date: '2026-12-06T12:00:00+03:00', is_late: false, stage_label: 'Assigned', current_stage: 'production', stage_owner: 'printer' },
    next_step: { stage_label: 'Assigned', owner_role: 'printer', is_mine: false },
  }
}

function assignment() {
  return {
    id: 88, assignment_reference: 'ASSIGN-88', managed_job: 51, managed_reference: 'MJ-20261204-0051',
    code: 'ASSIGN-88', tracking_url: null, job_reference: 'MJ-20261204-0051', quote_request_reference: 'QR-20261204-0051',
    quote_reference: 'QR-20261204-0051', assigned_shop: 10, shop_name: 'QA Press', status: 'in_production',
    urgency_type: 'standard', urgency_label: 'Standard', operational_priority_level: 2,
    managed_job_status: 'in_production', managed_job_payment_status: 'confirmed',
    production_stage: 'printing', production_stage_label: 'Accepted',
    production_timeline_steps: [], current_step: 'printing', next_allowed_actions: [],
    payment_confirmed: true, payout_amount: '950.00', payout_status_label: 'Payment confirmed', artwork_available: true,
    proof_status: 'none', production_order: 1, due_at: '2026-12-06T12:00:00+03:00', requested_deadline: '2026-12-06T12:00:00+03:00',
    accepted_at: '2026-12-04T09:58:00+03:00', rejected_at: null, assignment_notes: '', canonical: null,
    timing: { due_date: '2026-12-06T12:00:00+03:00', is_late: false, stage_label: 'Accepted', current_stage: 'printing', stage_owner: 'printer' },
    timeline: null,
    printer_action: { stage_key: 'printing', stage_label: 'Printing', action: 'started', label: 'Start printing', kind: 'advance' },
    printer_workflow: {
      current_stage: 'printing', current_stage_label: 'Printing', current_note: '', paid: true, finished: false, time_taken_minutes: 20,
      stages: [
        { key: 'accept', label: 'Accept job', kind: 'accept', state: 'done', started_at: '2026-12-04T09:58:00+03:00', completed_at: '2026-12-04T09:59:00+03:00', time_taken_minutes: 1, budget_minutes: 30, is_overdue: false, start_action: '', done_action: '' },
        { key: 'artwork_check', label: 'Check artwork', kind: 'check', state: 'done', started_at: '2026-12-04T09:59:00+03:00', completed_at: '2026-12-04T10:00:00+03:00', time_taken_minutes: 1, budget_minutes: 30, is_overdue: false, start_action: '', done_action: '' },
        { key: 'printing', label: 'Printing', kind: 'print', state: 'current', started_at: '2026-12-04T10:00:00+03:00', completed_at: null, time_taken_minutes: 20, budget_minutes: 120, is_overdue: false, start_action: '', done_action: '' },
        { key: 'quality_check', label: 'Quality check', kind: 'check', state: 'upcoming', started_at: null, completed_at: null, time_taken_minutes: null, budget_minutes: 30, is_overdue: false, start_action: '', done_action: '' },
        { key: 'ready_for_dispatch', label: 'Ready for dispatch', kind: 'dispatch', state: 'upcoming', started_at: null, completed_at: null, time_taken_minutes: null, budget_minutes: 30, is_overdue: false, start_action: '', done_action: '' },
      ],
    },
    can_undo: false, undo_expires_at: null,
  }
}

function trackCompletePayload() {
  return {
    code: 'QR-20261204-0051', job_status: 'Completed', raw_status: 'completed', current_stage: 'quote_accepted',
    current_stage_label: 'Quote accepted', who_has_the_ball: 'none', next_action: 'No action needed',
    due_date: '2026-12-06T12:00:00+03:00', is_late: false,
    timeline: {
      current_stage: 'quote_accepted', is_late: false,
      stages: [
        { key: 'quote_accepted', label: 'Quote accepted', state: 'current', owner: 'manager', started_at: '2026-12-01T09:00:00+03:00', completed_at: null },
        { key: 'artwork_approval', label: 'Artwork approval', state: 'pending', owner: 'buyer', started_at: null, completed_at: null },
        { key: 'production', label: 'Production', state: 'pending', owner: 'printer', started_at: null, completed_at: null },
        { key: 'qc', label: 'Quality check', state: 'pending', owner: 'printer', started_at: null, completed_at: null },
        { key: 'delivery', label: 'Delivery', state: 'pending', owner: 'buyer', started_at: null, completed_at: null },
      ],
    },
    timing: { current_stage: 'quote_accepted', stage_owner: 'manager', is_late: false },
  }
}

function trackRolePayload() {
  return {
    code: 'QR-20261204-0051', job_status: 'Completed', raw_status: 'completed', payment_status: 'confirmed',
    timeline: {
      current_stage: 'quote_accepted', is_late: false,
      stages: [
        { key: 'quote_accepted', label: 'Quote accepted', state: 'completed', owner: 'manager', started_at: '2026-12-01T09:00:00+03:00', completed_at: '2026-12-01T09:10:00+03:00' },
        { key: 'artwork_approval', label: 'Artwork approval', state: 'completed', owner: 'buyer', started_at: '2026-12-01T09:10:00+03:00', completed_at: '2026-12-01T09:30:00+03:00' },
        { key: 'production', label: 'Production', state: 'completed', owner: 'printer', started_at: '2026-12-01T09:30:00+03:00', completed_at: '2026-12-04T12:00:00+03:00' },
        { key: 'qc', label: 'Quality check', state: 'completed', owner: 'printer', started_at: '2026-12-04T12:00:00+03:00', completed_at: '2026-12-04T13:00:00+03:00' },
        { key: 'delivery', label: 'Delivery', state: 'completed', owner: 'buyer', started_at: '2026-12-04T13:00:00+03:00', completed_at: '2026-12-04T15:00:00+03:00' },
      ],
    },
    timing: { current_stage: 'quote_accepted', stage_owner: 'none', is_late: false },
    next_step: { headline: 'No action needed', owner_role: 'none', canonical_stage: 'delivery' },
  }
}

async function routesFor(page, user) {
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url())
    const p = url.pathname.replace(/^\/api/, '')
    const send = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (p === '/auth/login/') return send({ access: 'qa-access', refresh: 'qa-refresh', user })
    if (p === '/auth/me/') return send(user)
    if (p.startsWith('/me/notifications')) return send({ results: [], count: 0, unread_count: 0 })
    if (p === '/managed-jobs/51/card/') return send(cardFor(user.role === 'client' ? 'buyer' : user.role === 'partner' ? 'manager' : 'printer'))
    if (p === '/managed-jobs/51/files/') return send([])
    if (p === '/dashboard/client/jobs/51/') return send({ job: buyerJob() })
    if (p === '/dashboard/client/jobs/') return send({ results: [buyerJob()] })
    if (p === '/dashboard/client/payments/') return send({ results: [] })
    if (p === '/dashboard/partner/jobs/51/') return send({ role: 'partner', job: managerJob(), settlement: { client_total: '1228.00', production_cost: '1000.00', gross_margin: '228.00', manager_payout: '137.00', broker_payout: '137.00', printy_fee: '91.00', printer_payout: '950.00', shop_payout: '950.00' }, canonical: { manager_margin: '228.00', printer_payout: '950.00' } })
    if (p === '/dashboard/partner/jobs/') return send({ results: [managerJob()] })
    if (p === '/dashboard/partner/production-shops/') return send({ results: [] })
    if (p === '/shop/assignments/') return send({ results: [assignment()] })
    if (p.toLowerCase() === '/track/qr-20261204-0051/') return send(trackRolePayload())
    if (p.toLowerCase() === '/public/managed-jobs/track/qr-20261204-0051/') return send(trackCompletePayload())
    if (p === '/calculator/buyer-quotes/') return send({ results: [] })
    if (p === '/shops/') return send({ results: [] })
    return send({ detail: 'QA mock: not found', path: p }, 404)
  })
}

async function newPage(browser, user) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(String(error)))
  await routesFor(page, user)
  return { context, page, errors }
}

async function signIn(page, user, target) {
  await page.goto(`${BASE}/sign-in?redirect=${encodeURIComponent(target)}`, { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(1600)
  const submit = page.locator('form button[type="submit"]')
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await page.locator('input[type="email"]').fill(user.email)
    await page.locator('input[type="password"]').fill('Pass12345')
    await page.waitForTimeout(350)
    if (await submit.isEnabled()) break
  }
  console.log('login values', await page.locator('input[type="email"]').inputValue(), await page.locator('input[type="password"]').inputValue(), await submit.isEnabled())
  await submit.click()
  await page.waitForURL(`**${target}*`, { timeout: 15000 })
  await page.waitForTimeout(900)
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
  return ok
}

const browser = await chromium.launch()
try {
  const buyer = await newPage(browser, BUYER)
  await signIn(buyer.page, BUYER, '/app/buyer/orders/51')
  await shot(buyer.page, 'buyer-job-desktop.png')
  await buyer.page.setViewportSize({ width: 390, height: 844 })
  await shot(buyer.page, 'buyer-job-mobile-390.png')
  await checkOverflow(buyer.page, 'buyer 390')
  await buyer.page.reload({ waitUntil: 'domcontentloaded' })
  await buyer.page.waitForTimeout(1800)
  const refreshKeptJob = await buyer.page.getByText('100 business cards').count()
  console.log('buyer hard refresh keeps desk', refreshKeptJob > 0, buyer.page.url())
  await shot(buyer.page, 'buyer-job-after-hard-refresh.png')
  console.log('buyer errors', buyer.errors)
  await buyer.context.close()

  const manager = await newPage(browser, MANAGER)
  await signIn(manager.page, MANAGER, '/app/manager/jobs/51')
  await shot(manager.page, 'manager-job-desktop.png')
  await manager.page.setViewportSize({ width: 390, height: 844 })
  await shot(manager.page, 'manager-job-mobile-390.png')
  await checkOverflow(manager.page, 'manager 390')
  console.log('manager errors', manager.errors)
  await manager.context.close()

  const printer = await newPage(browser, PRINTER)
  await signIn(printer.page, PRINTER, '/app/printer/jobs/88')
  await shot(printer.page, 'printer-job-desktop.png')
  await printer.page.setViewportSize({ width: 390, height: 844 })
  await shot(printer.page, 'printer-job-mobile-390.png')
  await checkOverflow(printer.page, 'printer 390')
  console.log('printer errors', printer.errors)
  await printer.context.close()

  const track = await newPage(browser, BUYER)
  await signIn(track.page, BUYER, '/app/buyer')
  await track.page.goto(`${BASE}/track?code=QR-20261204-0051`, { waitUntil: 'domcontentloaded' })
  await track.page.waitForTimeout(1500)
  const phone = track.page.locator('input[type="tel"]')
  if (await phone.count()) {
    await track.page.locator('input[autocomplete="off"]').fill('QR-20261204-0051')
    await phone.fill('0712000111')
    await track.page.getByRole('button', { name: /^Track$/ }).click()
    await track.page.waitForTimeout(1200)
  }
  await shot(track.page, 'track-completed-signed-in-desktop.png')
  await track.page.setViewportSize({ width: 390, height: 844 })
  await shot(track.page, 'track-completed-signed-in-mobile-390.png')
  await checkOverflow(track.page, 'track 390')
  console.log('track errors', track.errors)
  await track.context.close()
} finally {
  await browser.close()
}
