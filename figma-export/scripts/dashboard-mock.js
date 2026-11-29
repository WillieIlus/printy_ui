// In-browser API mock for dashboard captures.
// The repo is frontend-only (no Django backend running), so dashboards are
// captured by intercepting /api/** requests and returning realistic sample data
// that matches the real response shapes in app/shared/types + app/stores.
//
// Every GET returns 200 JSON so stores populate their state and render designed
// UI (cards, tables, empty states) instead of error banners.

const now = new Date()
const iso = (d) => new Date(d).toISOString()
const daysFromNow = (n) => iso(now.getTime() + n * 86400000)

// ── role users ──────────────────────────────────────────────────────────────
const ROLE_USERS = {
  admin: {
    id: 1,
    email: 'admin@printy.ke',
    name: 'Amani Owino',
    role: 'super_admin',
    primary_role: 'super_admin',
    can_access_admin_dashboard: true,
    is_email_verified: true,
  },
  buyer: {
    id: 2,
    email: 'buyer@printy.ke',
    name: 'Wanjiru Kamau',
    role: 'client',
    primary_role: 'client',
    can_access_client_dashboard: true,
    is_email_verified: true,
  },
  manager: {
    id: 3,
    email: 'manager@printy.ke',
    name: 'Kipchumba Levis',
    role: 'partner',
    primary_role: 'partner',
    can_access_partner_dashboard: true,
    partner_profile_enabled: true,
    shop_name: 'Kenya Print Partners',
    capabilities: { can_manage_clients: true, can_source_jobs: true },
    is_email_verified: true,
  },
  printer: {
    id: 4,
    email: 'printer@printy.ke',
    name: 'Mwende Faith',
    role: 'production',
    primary_role: 'production',
    can_access_production_dashboard: true,
    shop_name: 'Nairobi Press Works',
    is_email_verified: true,
  },
}

// ── sample records ───────────────────────────────────────────────────────────
const PRODUCTS = ['Business cards', 'Flyers', 'Brochures', 'Swing tags', 'Booklets', 'Labels']

const jobs = [
  {
    id: 101, reference: 'JOB-KE-1001', job_reference: 'JOB-KE-1001',
    quote_request_id: 51, quote_id: 41, title: 'Business cards — 500 units',
    status: 'in_production', payment_status: 'paid', assignment_status: 'assigned',
    requested_deadline: daysFromNow(3), updated_at: daysFromNow(0),
    code: 'KE1001', tracking_url: '/track/KE1001',
    artwork_uploaded: true, artwork_required: true, artwork_missing: false,
    can_dispatch: false, artwork_status_label: 'Approved',
    artwork_confirmation: { state: 'approved', requested_at: daysFromNow(-2) },
    payment_confirmed: true,
    pricing: { total: 'KES 2,400', currency: 'KES', per_piece: 4.8 },
    next_step: { label: 'In production', tone: 'green' },
  },
  {
    id: 102, reference: 'JOB-KE-1002', job_reference: 'JOB-KE-1002',
    quote_request_id: 52, quote_id: 42, title: 'Flyers — A5, 1000 units',
    status: 'awaiting_payment', payment_status: 'payment_pending', assignment_status: 'unassigned',
    requested_deadline: daysFromNow(6), updated_at: daysFromNow(-1),
    code: 'KE1002', tracking_url: '/track/KE1002',
    artwork_uploaded: true, artwork_required: true, artwork_missing: false,
    can_dispatch: false, artwork_status_label: 'Awaiting payment',
    artwork_confirmation: { state: 'requested', requested_at: daysFromNow(-1) },
    payment_confirmed: false,
    pricing: { total: 'KES 6,500', currency: 'KES', per_piece: 6.5 },
    next_step: { label: 'Awaiting payment', tone: 'amber' },
  },
  {
    id: 103, reference: 'JOB-KE-1003', job_reference: 'JOB-KE-1003',
    quote_request_id: 53, quote_id: 43, title: 'Brochures — tri-fold, 500',
    status: 'artwork', payment_status: 'paid', assignment_status: 'assigned',
    requested_deadline: daysFromNow(9), updated_at: daysFromNow(0),
    code: 'KE1003', tracking_url: '/track/KE1003',
    artwork_uploaded: true, artwork_required: true, artwork_missing: false,
    can_dispatch: false, artwork_status_label: 'Review requested',
    artwork_confirmation: { state: 'requested', requested_at: daysFromNow(0) },
    payment_confirmed: true,
    pricing: { total: 'KES 12,000', currency: 'KES', per_piece: 24 },
    next_step: { label: 'Confirm artwork', tone: 'amber' },
  },
  {
    id: 104, reference: 'JOB-KE-1004', job_reference: 'JOB-KE-1004',
    quote_request_id: 54, quote_id: 44, title: 'Swing tags — 2000 units',
    status: 'delivered', payment_status: 'paid', assignment_status: 'completed',
    requested_deadline: daysFromNow(-2), updated_at: daysFromNow(-1),
    code: 'KE1004', tracking_url: '/track/KE1004',
    artwork_uploaded: true, artwork_required: true, artwork_missing: false,
    can_dispatch: false, artwork_status_label: 'Approved',
    artwork_confirmation: { state: 'approved', requested_at: daysFromNow(-6) },
    payment_confirmed: true,
    pricing: { total: 'KES 8,800', currency: 'KES', per_piece: 4.4 },
    next_step: { label: 'Delivered', tone: 'ontrack' },
  },
]

const quotes = [
  {
    id: 41, reference: 'Q-2001', quote_request_reference: 'QR-2001', quote_reference: 'Q-2001',
    product: 'Business cards', status: 'accepted', raw_status: 'accepted', status_label: 'Accepted',
    customer_name: 'Wanjiru Kamau', shop_name: 'Nairobi Press Works', assigned_manager_name: 'Kipchumba Levis',
    client_name: 'Wanjiru Kamau', client_email: 'buyer@printy.ke',
    client_total: 'KES 2,400', production_cost: 'KES 1,600', gross_margin: 'KES 800', margin_percent: '33',
    created_at: daysFromNow(-5), updated_at: daysFromNow(-3),
    code: 'KE1001', tracking_url: '/track/KE1001',
  },
  {
    id: 42, reference: 'Q-2002', quote_request_reference: 'QR-2002', quote_reference: 'Q-2002',
    product: 'Flyers', status: 'draft', raw_status: 'draft', status_label: 'Draft',
    customer_name: 'Brian Odhiambo', shop_name: 'Nairobi Press Works', assigned_manager_name: 'Kipchumba Levis',
    client_name: 'Brian Odhiambo', client_email: 'brian@example.ke',
    created_at: daysFromNow(-2), updated_at: daysFromNow(-1),
  },
  {
    id: 43, reference: 'Q-2003', quote_request_reference: 'QR-2003', quote_reference: 'Q-2003',
    product: 'Brochures', status: 'sent', raw_status: 'sent', status_label: 'Sent to client',
    customer_name: 'Amani Owino', shop_name: 'Nairobi Press Works', assigned_manager_name: 'Kipchumba Levis',
    client_name: 'Amani Owino', client_email: 'amani@example.ke',
    client_total: 'KES 12,000', production_cost: 'KES 8,200', gross_margin: 'KES 3,800', margin_percent: '32',
    created_at: daysFromNow(-7), updated_at: daysFromNow(-4),
    code: 'KE1003', tracking_url: '/track/KE1003',
  },
]

const assignments = [
  {
    id: 901, assignment_reference: 'AS-901', managed_job: 101, managed_reference: 'JOB-KE-1001',
    code: 'KE1001', job_reference: 'JOB-KE-1001', quote_reference: 'Q-2001',
    shop_name: 'Nairobi Press Works', status: 'in_production',
    urgency_type: 'standard', urgency_label: 'Standard', operational_priority_level: 3,
    managed_job_status: 'in_production', managed_job_payment_status: 'paid',
    production_stage: 'printing', production_stage_label: 'Printing',
    production_timeline_steps: [
      { key: 'artwork', label: 'Artwork', state: 'done' },
      { key: 'printing', label: 'Printing', state: 'current' },
      { key: 'finishing', label: 'Finishing', state: 'pending' },
      { key: 'delivery', label: 'Delivery', state: 'pending' },
    ],
    current_step: 'printing',
    next_allowed_actions: [{ key: 'mark_finishing', label: 'Mark finishing' }],
    payment_confirmed: true, payout_amount: 'KES 1,600', payout_status_label: 'Held for release',
    artwork_available: true, proof_status: 'pending', production_order: 1,
    due_at: daysFromNow(3), requested_deadline: daysFromNow(3), accepted_at: daysFromNow(-2),
    assignment_notes: '',
  },
  {
    id: 902, assignment_reference: 'AS-902', managed_job: 103, managed_reference: 'JOB-KE-1003',
    code: 'KE1003', job_reference: 'JOB-KE-1003', quote_reference: 'Q-2003',
    shop_name: 'Nairobi Press Works', status: 'artwork',
    urgency_type: 'standard', urgency_label: 'Standard', operational_priority_level: 4,
    managed_job_status: 'artwork', managed_job_payment_status: 'paid',
    production_stage: 'artwork', production_stage_label: 'Artwork review',
    production_timeline_steps: [
      { key: 'artwork', label: 'Artwork', state: 'current' },
      { key: 'printing', label: 'Printing', state: 'pending' },
      { key: 'finishing', label: 'Finishing', state: 'pending' },
      { key: 'delivery', label: 'Delivery', state: 'pending' },
    ],
    current_step: 'artwork',
    next_allowed_actions: [{ key: 'mark_in_production', label: 'Approve artwork' }],
    payment_confirmed: true, payout_amount: 'KES 8,200', payout_status_label: 'Held for release',
    artwork_available: true, proof_status: 'pending', production_order: 2,
    due_at: daysFromNow(9), requested_deadline: daysFromNow(9), accepted_at: daysFromNow(-1),
    assignment_notes: '',
  },
]

const clients = [
  { id: 2, name: 'Wanjiru Kamau', email: 'buyer@printy.ke', phone: '+254700000001', created_at: daysFromNow(-30) },
  { id: 7, name: 'Brian Odhiambo', email: 'brian@example.ke', phone: '+254700000002', created_at: daysFromNow(-20) },
  { id: 9, name: 'Amani Owino', email: 'amani@example.ke', phone: '+254700000003', created_at: daysFromNow(-15) },
]

const shops = [
  { id: 1, name: 'Nairobi Press Works', slug: 'nairobi-press-works', city: 'Nairobi', is_public: true, service_area: 'Nairobi & surrounds', turnaround_statement: '3–5 working days' },
  { id: 2, name: 'Mombasa Print Hub', slug: 'mombasa-print-hub', city: 'Mombasa', is_public: true, service_area: 'Mombasa & coast', turnaround_statement: '5–7 working days' },
]

const managersVerification = [
  { id: 3, name: 'Kipchumba Levis', email: 'manager@printy.ke', status: 'pending', shop_name: 'Kenya Print Partners', created_at: daysFromNow(-4) },
  { id: 12, name: 'Njuguna Peter', email: 'njuguna@example.ke', status: 'pending', shop_name: 'Rift Print Co', created_at: daysFromNow(-1) },
]
const printersVerification = [
  { id: 4, name: 'Mwende Faith', email: 'printer@printy.ke', status: 'pending', shop_name: 'Nairobi Press Works', created_at: daysFromNow(-3) },
  { id: 8, name: 'Owino David', email: 'owino@example.ke', status: 'pending', shop_name: 'Coast Litho', created_at: daysFromNow(-2) },
]

const custodyJobs = [
  { id: 101, reference: 'JOB-KE-1001', customer: 'Wanjiru Kamau', amount: 'KES 2,400', held_amount: 'KES 2,400', status: 'held', created_at: daysFromNow(-5) },
  { id: 104, reference: 'JOB-KE-1004', customer: 'Wanjiru Kamau', amount: 'KES 8,800', held_amount: 'KES 8,800', status: 'held', created_at: daysFromNow(-8) },
]
const disputes = [
  { id: 1, reference: 'JOB-KE-1002', customer: 'Brian Odhiambo', amount: 'KES 6,500', reason: 'Late delivery', status: 'open', created_at: daysFromNow(-2) },
]

const payments = [
  { id: 501, reference: 'PAY-501', job_reference: 'JOB-KE-1001', payment_reference: 'MPESA-501', amount: 'KES 2,400', payment_status: 'confirmed', channel: 'M-Pesa', created_at: daysFromNow(-5) },
  { id: 502, reference: 'PAY-502', job_reference: 'JOB-KE-1004', payment_reference: 'MPESA-502', amount: 'KES 8,800', payment_status: 'confirmed', channel: 'M-Pesa', created_at: daysFromNow(-8) },
]

const notifications = [
  { id: 1, type: 'job', notification_type: 'job_status', notification_type_display: 'Job update', title: 'Your job is now in production', body: [{ text: 'JOB-KE-1001 moved to printing.' }], message: 'JOB-KE-1001 moved to printing.', is_read: false, created_at: daysFromNow(0), target_url: '/app/buyer/jobs/101' },
  { id: 2, type: 'payment', notification_type: 'payment', notification_type_display: 'Payment', title: 'Payment received', body: [{ text: 'KES 2,400 received for JOB-KE-1001.' }], message: 'KES 2,400 received.', is_read: false, created_at: daysFromNow(-1), target_url: '/app/buyer/jobs/101' },
  { id: 3, type: 'quote', notification_type: 'quote', notification_type_display: 'Quote', title: 'New quote ready', body: [{ text: 'Your quote Q-2003 is ready to review.' }], message: 'Quote Q-2003 is ready.', is_read: true, created_at: daysFromNow(-3), target_url: '/app/buyer/jobs' },
]

const messages = [
  { id: 1, job_reference: 'JOB-KE-1001', sender_name: 'Mwende Faith', body: 'Proofs are ready for your approval.', is_read: false, created_at: daysFromNow(0) },
  { id: 2, job_reference: 'JOB-KE-1001', sender_name: 'Wanjiru Kamau', body: 'Looks great, please proceed with printing.', is_read: true, created_at: daysFromNow(-1) },
]

const buyerQuotes = [
  { id: 41, request_id: 51, price: 'KES 2,400', currency: 'KES', turnaround_days: 3, status: 'accepted', latest_message: 'Quote accepted', unread_count: 0, per_piece: 4.8, created_at: daysFromNow(-5), updated_at: daysFromNow(-3) },
  { id: 43, request_id: 53, price: 'KES 12,000', currency: 'KES', turnaround_days: 5, status: 'sent', latest_message: 'Sent to client', unread_count: 1, per_piece: 24, created_at: daysFromNow(-7), updated_at: daysFromNow(-4) },
]

const profile = {
  id: 2, user: 2, bio: 'Print buyer based in Nairobi.', avatar: null,
  phone: '+254700000001', address: '12 Westlands Way', city: 'Nairobi', state: 'Nairobi', country: 'Kenya', postal_code: '00100',
}

// ── helpers ───────────────────────────────────────────────────────────────────
const list = (items) => ({ results: items, count: items.length })
const json = (body, status = 200) => ({ status, body })

function mockApi(method, fullUrl, role) {
  const u = new URL(fullUrl)
  const p = u.pathname.replace(/\/+$/, '') || '/'
  const base = p.startsWith('/api') ? p : `/api${p}`

  // auth
  if (base === '/api/auth/me') return json(ROLE_USERS[role])

  // ── admin ──
  if (base === '/api/dashboard/admin') {
    return json({
      counts: { users: 128, shops: 24, calculator_drafts: 36, quote_requests: 84, quotes: 61, managed_jobs: 47, job_assignments: 40, job_files: 96, payments: 58, notifications: 12 },
      analytics: { status: 'ok', detail: 'Updated just now' },
    })
  }
  if (base === '/api/admin/reporting') {
    return json({
      custody: {
        held_jobs: 2,
        held_amounts: { client_total: 'KES 11,200', manager_payout: 'KES 9,800' },
        released_amounts: { client_total: 'KES 42,000' },
      },
      managers: { pending: 2, total: 18 },
      printers: { pending: 2, total: 24 },
      jobs: { total: 47, active: 12, completed: 31, disputed: 1 },
      payouts: { released_amount: 'KES 51,000', pending: 9 },
      payments: { paid_amount: 'KES 63,200', count: 58 },
    })
  }
  if (base === '/api/admin/verifications/managers') return json(list(managersVerification))
  if (base === '/api/admin/verifications/printers') return json(list(printersVerification))
  if (base === '/api/admin/custody') return json(list(custodyJobs))
  if (base === '/api/admin/disputes') return json(list(disputes))

  // ── client / buyer ──
  if (base === '/api/dashboard/client-home') {
    return json({ counts: { jobs: 4, pending_payments: 1, needs_action: 2, quotes: 2 }, recent: jobs.slice(0, 3) })
  }
  if (base === '/api/dashboard/counts') return json({ jobs: 4, pending_payments: 1, needs_action: 2, quotes: 2 })
  if (base === '/api/dashboard/client/quotes') return json(list(buyerQuotes))
  if (base === '/api/dashboard/client/jobs') return json(list(jobs))
  if (base === '/api/dashboard/client/tracked-jobs') return json(list(jobs.slice(0, 2)))
  if (base === '/api/dashboard/client/payments') return json(list(payments))
  if (base === '/api/client/responses') return json(list([]))
  if (/^\/api\/client\/requests\/\d+$/.test(base)) return json({ id: 51, reference: 'QR-2001', product: PRODUCTS[0], status: 'accepted', client_name: 'Wanjiru Kamau' })

  // ── partner / manager ──
  if (base === '/api/dashboard/partner-home') {
    return json({ counts: { quotes: 3, active_jobs: 2, clients: 3, shops: 2 }, recent_quotes: quotes.slice(0, 3) })
  }
  if (base === '/api/dashboard/partner/quotes') return json(list(quotes))
  if (base === '/api/dashboard/partner/jobs') return json(list(jobs.slice(0, 3)))
  if (base === '/api/dashboard/partner/clients') return json(list(clients))
  if (base === '/api/dashboard/partner/production-shops') return json(list(shops))
  if (base === '/api/dashboard/partner/market-rates') {
    return json({ base_rate: 'KES 150', tiers: [{ label: 'Up to 500', rate: 'KES 150' }, { label: '500–2000', rate: 'KES 120' }, { label: '2000+', rate: 'KES 95' }] })
  }
  if (base === '/api/dashboard/partner/profile') return json({ display_name: 'Kipchumba Levis', brand_name: 'Kenya Print Partners', default_markup_rate: '20%' })
  if (base === '/api/dashboard/partner/payments') return json(list(payments))
  if (/^\/api\/dashboard\/partner\/quotes\/\d+$/.test(base)) return json(quotes[0])

  // ── production / printer ──
  if (base === '/api/shop/assignments') return json(list(assignments))
  if (base === '/api/shops/rate-card/setup') return json({ setup_status: { complete: true, steps_done: 5, steps_total: 5, shop_name: 'Nairobi Press Works' } })
  if (base === '/api/shops') return json(list(shops))
  if (/^\/api\/shops\/\d+\/papers$/.test(base)) return json(list([
    { id: 1, name: 'Coated 170gsm', gsm: 170, category: 'coated' },
    { id: 2, name: 'Bond 100gsm', gsm: 100, category: 'bond' },
  ]))
  if (/^\/api\/shops\/\d+\/finishing-rates$/.test(base)) return json(list([
    { id: 1, name: 'Folding', price: 'KES 30' },
    { id: 2, name: 'Lamination', price: 'KES 80' },
  ]))
  if (/^\/api\/shops\/\d+\/machines$/.test(base)) return json(list([
    { id: 1, name: 'Heidelberg XL 102', type: 'offset', speed: '15,000/h' },
  ]))

  // ── shared ──
  if (base === '/api/me/notifications' || base === '/api/me/notifications/feed') return json(list(notifications))
  if (base === '/api/me/notifications/unread-count') return json({ count: 2 })
  if (base === '/api/profiles/me') return json(profile)
  if (base === '/api/client/messages') return json(list(messages))
  if (base === '/api/client/messages/unread-count') return json({ count: 1 })
  if (base === '/api/shop/messages') return json(list(messages))
  if (base === '/api/shop/messages/unread-count') return json({ count: 1 })

  // ── calculator (buyer new-job) ──
  if (base === '/api/calculator/config') {
    return json({ products: PRODUCTS.map((name, i) => ({ id: i + 1, name })), sizes: ['A4', 'A5', 'A6'], gsm_options: [100, 120, 150, 170, 200, 300], finishing: ['Folding', 'Lamination', 'Embossing'] })
  }
  if (base === '/api/calculator/preview') {
    return json({ total: 'KES 2,400', currency: 'KES', lines: [{ label: 'Printing', amount: 'KES 1,800' }, { label: 'Finishing', amount: 'KES 600' }] })
  }

  // ── detail endpoints for [id] dashboard pages ──
  if (/^\/api\/dashboard\/client\/jobs\/\d+$/.test(base)) return json(jobs[0])
  if (/^\/api\/dashboard\/client\/quotes\/\d+$/.test(base)) return json(buyerQuotes[0])
  if (/^\/api\/dashboard\/client\/tracked-jobs\/\d+$/.test(base)) return json(jobs[0])
  if (/^\/api\/dashboard\/partner\/jobs\/\d+$/.test(base)) return json(jobs[0])
  if (/^\/api\/dashboard\/partner\/quotes\/\d+\/shop-options$/.test(base)) return json(list(shops))
  if (/^\/api\/dashboard\/partner\/quotes\/\d+\/prepare$/.test(base)) return json({ ok: true, quote: quotes[0] })

  // managed-job card + nested resources (printer/manager/buyer job detail)
  if (/^\/api\/managed-jobs\/\d+\/card$/.test(base)) return json({
    id: 101, reference: 'JOB-KE-1001', title: 'Business cards — 500 units', status: 'in_production',
    payment_status: 'paid', code: 'KE1001', tracking_url: '/track/KE1001',
    shop_name: 'Nairobi Press Works', production_stage_label: 'Printing',
    due_at: daysFromNow(3), pricing: { total: 'KES 2,400', currency: 'KES' },
  })
  if (/^\/api\/managed-jobs\/\d+\/files$/.test(base)) return json(list([
    { id: 1, managed_job: 101, file_type: 'proof', visibility: 'client', status: 'pending', version: 1, original_filename: 'proof.pdf', notes: '', created_at: daysFromNow(-1), download_url: '/media/proof.pdf' },
    { id: 2, managed_job: 101, file_type: 'artwork', visibility: 'shop', status: 'approved', version: 1, original_filename: 'artwork.pdf', notes: '', created_at: daysFromNow(-2), download_url: '/media/artwork.pdf' },
  ]))
  if (/^\/api\/managed-jobs\/\d+\/files\/proofs$/.test(base)) return json(list([{ id: 1, managed_job: 101, file_type: 'proof', status: 'pending', original_filename: 'proof.pdf', created_at: daysFromNow(-1), download_url: '/media/proof.pdf' }]))
  if (/^\/api\/managed-jobs\/\d+\/files\/artwork$/.test(base)) return json(list([{ id: 2, managed_job: 101, file_type: 'artwork', status: 'approved', original_filename: 'artwork.pdf', created_at: daysFromNow(-2), download_url: '/media/artwork.pdf' }]))
  if (/^\/api\/managed-jobs\/\d+\/events$/.test(base)) return json(list([
    { id: 1, event_type: 'status', summary: 'Moved to printing', metadata: {}, actor_name: 'Mwende Faith', created_at: daysFromNow(0) },
    { id: 2, event_type: 'payment', summary: 'Payment received', metadata: {}, actor_name: 'Wanjiru Kamau', created_at: daysFromNow(-5) },
  ]))
  if (/^\/api\/managed-jobs\/\d+\/payments$/.test(base)) return json(list(payments))
  if (/^\/api\/managed-jobs\/\d+\/settlement$/.test(base)) return json({ payout_amount: 'KES 1,600', status: 'held', shop_name: 'Nairobi Press Works' })
  if (/^\/api\/managed-jobs\/\d+\/messages$/.test(base)) return json(list(messages))
  if (/^\/api\/quote-requests\/\d+\/responses$/.test(base)) return json(list([]))
  if (/^\/api\/quote-requests\/\d+\/attachments$/.test(base)) return json(list([]))
  if (/^\/api\/quote-cards\/[^/]+\/\d+$/.test(base)) return json({ id: 41, reference: 'Q-2001', product: 'Business cards', status: 'accepted', status_label: 'Accepted', customer_name: 'Wanjiru Kamau', client_total: 'KES 2,400' })

  // ── fallbacks: safe empty defaults, never an error ──
  if (method === 'GET') {
    // detail-ish (has a trailing id) → empty object; list-ish → empty list
    if (/\/\d+$/.test(base)) return json({})
    return json({ results: [], count: 0 })
  }
  return json({ ok: true })
}

export { mockApi, ROLE_USERS }
