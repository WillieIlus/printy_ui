/**
 * Batch 3 fixtures, shaped from live printy_api responses captured on
 * 2026-12-04 (GET /shop/assignments/, /managed-jobs/1/card/,
 * /dashboard/client/tracked-jobs/1/, /managed-jobs/1/settlement/). The
 * assignment id (11) and managed job id (7) differ on purpose so a page that
 * mixes them up hits the wrong URL.
 */

export const ASSIGNMENT_ID = 11
export const MANAGED_JOB_ID = 7

export const BOILERPLATE_TITLE = 'Your Print Manager has done the pricing for you. Review the price and delivery date, then accept when you are ready - your money stays safe in escrow until you confirm delivery.'

type Stage = Record<string, unknown>

function stage(key: string, label: string, kind: string, state: string, extra: Stage = {}): Stage {
  return {
    key,
    label,
    kind,
    state,
    started_at: null,
    completed_at: null,
    time_taken_minutes: null,
    budget_minutes: { artwork_check: 60, printing: 180, quality_check: 30, ready_for_dispatch: 30 }[key] ?? 45,
    is_overdue: false,
    start_action: kind === 'start_done' ? 'Start printing' : '',
    done_action: label,
    ...extra,
  }
}

/** Printer workflow at a given point. */
export function printerWorkflow(at: 'artwork_check' | 'quality_check' | 'done' | 'printing') {
  const done = (key: string, minutes: number, completed: string, started: string | null = null) => ({ state: 'done', time_taken_minutes: minutes, completed_at: completed, started_at: started })
  const order = ['artwork_check', 'printing', 'quality_check', 'ready_for_dispatch']
  const index = at === 'done' ? order.length : order.indexOf(at)
  const stages = [
    stage('artwork_check', 'Artwork check', 'single', 'upcoming', index > 0 ? done('artwork_check', 11, '2026-12-04T07:54:57Z') : index === 0 ? { state: 'current' } : {}),
    stage('printing', 'Printing', 'start_done', 'upcoming', index > 1 ? done('printing', 4, '2026-12-04T07:59:45Z', '2026-12-04T07:55:17Z') : index === 1 ? { state: 'in_progress', started_at: '2026-12-04T07:55:17Z', time_taken_minutes: 20 } : {}),
    stage('quality_check', 'Quality check', 'single', 'upcoming', index > 2 ? done('quality_check', 0, '2026-12-04T07:59:53Z') : index === 2 ? { state: 'current' } : {}),
    stage('ready_for_dispatch', 'Ready for dispatch', 'single', 'upcoming', index > 3 ? done('ready_for_dispatch', 0, '2026-12-04T08:00:01Z') : index === 3 ? { state: 'current' } : {}),
  ]
  const taken = stages.reduce((sum, row) => sum + (Number(row.time_taken_minutes) || 0), 0)
  const current = stages.find(row => row.state === 'current' || row.state === 'in_progress')
  return {
    current_stage: current?.key ?? '',
    current_stage_label: current?.label ?? '',
    current_note: '',
    stages,
    time_taken_minutes: taken,
    paid: true,
    finished: false,
  }
}

const ACTIONS: Record<string, Record<string, string>> = {
  artwork_check: { stage_key: 'artwork_check', stage_label: 'Artwork check', action: 'completed', label: 'Artwork checked', kind: 'advance' },
  printing: { stage_key: 'printing', stage_label: 'Printing', action: 'completed', label: 'Printing done', kind: 'advance' },
  quality_check: { stage_key: 'quality_check', stage_label: 'Quality check', action: 'completed', label: 'QC passed', kind: 'advance' },
  done: { stage_key: '', stage_label: 'All steps complete', action: 'none', label: 'All steps complete', kind: 'none' },
}

export function assignment(overrides: Record<string, unknown> = {}, at: 'artwork_check' | 'quality_check' | 'done' | 'printing' = 'done') {
  return {
    id: ASSIGNMENT_ID,
    assignment_reference: 'JA-11',
    managed_job: MANAGED_JOB_ID,
    managed_reference: 'MJ-20261204-0007',
    job_reference: 'MJ-20261204-0007',
    quote_request_reference: 'QR-20261204-0007',
    quote_reference: 'Q-7',
    code: 'QR-20261204-0007',
    title: null,
    assigned_shop: 1,
    shop_name: 'Kamau Quick Prints',
    status: 'accepted',
    urgency_type: 'standard',
    urgency_label: 'Standard',
    operational_priority_level: 1,
    managed_job_status: at === 'done' ? 'ready' : 'in_production',
    managed_job_payment_status: 'confirmed',
    production_stage: 'printing',
    production_stage_label: 'Printing',
    production_timeline_steps: [],
    current_step: 'printing',
    next_allowed_actions: [],
    payment_confirmed: true,
    payout_amount: '570.00',
    payout_status_label: 'Pending completion',
    artwork_available: true,
    proof_status: '',
    production_order: null,
    due_at: '2026-12-17T13:00:00Z',
    requested_deadline: null,
    accepted_at: '2026-12-04T07:43:03Z',
    rejected_at: null,
    assignment_notes: '',
    canonical: { spec_summary: { product_type: 'business_card', quantity: 100, size_label: '90x55mm', print_sides: 'DUPLEX', color_mode: 'COLOR', finishing: 'none' } },
    timing: { due_date: '2026-12-17T13:00:00Z', is_late: false },
    printer_action: ACTIONS[at],
    printer_workflow: printerWorkflow(at),
    can_undo: false,
    undo_expires_at: null,
    section: 'in_progress',
    section_label: 'In progress',
    needs_attention: at !== 'done',
    muted: false,
    ...overrides,
  }
}

export function completedAssignment(overrides: Record<string, unknown> = {}) {
  return assignment({
    status: 'completed',
    managed_job_status: 'completed',
    section: 'completed',
    section_label: 'Completed and paid',
    needs_attention: false,
    muted: true,
    printer_action: null,
    ...overrides,
  }, 'done')
}

export function card(nextCode = 'none', overrides: Record<string, unknown> = {}) {
  const next = { code: nextCode, label: nextCode === 'none' ? 'No action needed' : ({ coordinate_delivery: 'Coordinate delivery', mark_dispatched: 'Mark dispatched', confirm_delivery: 'I received it', pass_qc: 'QC passed' } as Record<string, string>)[nextCode] || nextCode, actor: 'manager', params: { job_id: MANAGED_JOB_ID, requires_handover_code: ['coordinate_delivery', 'mark_dispatched', 'confirm_delivery'].includes(nextCode) } }
  return {
    id: `job-card-${MANAGED_JOB_ID}`,
    viewer: { role: 'manager' },
    jobs: [{
      id: MANAGED_JOB_ID,
      code: 'QR-20261204-0007',
      title: BOILERPLATE_TITLE,
      stage: { key: 'delivery', label: 'Delivery' },
      owner: { role: 'manager', label: 'You' },
      next_action: next,
      thread: [],
      workflow: {
        stages: ['quote', 'artwork', 'payment', 'production', 'finishing', 'qc', 'delivery'].map((key, index) => ({ key, label: key, index: index + 1, state: index < 6 ? 'done' : 'current', is_current: index === 6, is_done: index < 6, is_action_needed: index === 6 })),
        current: { key: 'delivery', label: 'Delivery' },
        next_action: next,
        is_action_needed: nextCode !== 'none',
        completed: false,
        owner: { role: 'manager', label: 'You' },
      },
      ...overrides,
    }],
  }
}

export function managerJob(overrides: Record<string, unknown> = {}) {
  return {
    id: MANAGED_JOB_ID,
    reference: 'MJ-20261204-0007',
    job_reference: 'MJ-20261204-0007',
    code: 'QR-20261204-0007',
    title: BOILERPLATE_TITLE,
    status: 'ready',
    payment_status: 'confirmed',
    payment_confirmed: true,
    assignment_status: 'assigned',
    dispatched_at: '2026-12-04T07:42:17Z',
    artwork_uploaded: true,
    artwork_required: false,
    artwork_missing: false,
    artwork_status_label: 'Artwork approved',
    artwork_confirmation: { state: 'not_required' },
    artwork_workflow: { source: 'buyer_upload', claim_state: 'none', stage_owner: 'buyer' },
    pricing: { client_total: '798.00', production_cost: '570.00', gross_margin: '228.00' },
    client_name: 'Wanjiku',
    assigned_shop_name: 'Kamau Quick Prints',
    section: 'in_progress',
    section_label: 'In progress',
    needs_attention: true,
    muted: false,
    ...overrides,
  }
}

export const MANAGER_SPLIT = { production_cost: 570.0, shop_payout: 570.0, broker_payout: 137.0, printy_fee: 91.0, client_total: 798.0, source: 'quote_financial_split' }

export const PRINTER_SETTLEMENT = {
  managed_job_id: MANAGED_JOB_ID,
  status: 'manual_payout_pending',
  payout_status: 'manual_payout_pending',
  payout_status_label: 'Manual payout pending',
  disbursement: 'manual',
  automatic_disbursement_available: false,
  requires_manual_transfer: true,
  payout_failures: [],
  disbursed: false,
  payout_disbursed: false,
  role: 'shop',
  expected_production_payout: '570.00',
  shop_payout: '570.00',
  message: 'Expected production payout. This amount is not yet disbursed and still requires a manual transfer (Printy has no automatic payout provider).',
}

export const MANAGER_SETTLEMENT = {
  managed_job_id: MANAGED_JOB_ID,
  status: 'manual_payout_pending',
  payout_status: 'manual_payout_pending',
  payout_status_label: 'Manual payout pending',
  disbursement: 'manual',
  automatic_disbursement_available: false,
  requires_manual_transfer: true,
  payout_failures: [],
  disbursed: false,
  payout_disbursed: false,
  role: 'manager',
  expected_manager_payout: '137.00',
  broker_payout: '137.00',
  printy_fee: '91.00',
  message: 'Expected payout. This amount is not yet disbursed and still requires a manual transfer (Printy has no automatic payout provider).',
}

const BUYER_STAGE_DEFS: Array<[string, string]> = [
  ['payment_received', 'Payment received'],
  ['artwork_check', 'Artwork check'],
  ['printing', 'Printing'],
  ['finishing', 'Finishing'],
  ['quality_check', 'Quality check'],
  ['out_for_delivery', 'Out for delivery'],
  ['delivered', 'Delivered'],
]

const BUYER_TIMES: Array<[string, string]> = [
  ['2026-12-04T07:40:55Z', '2026-12-04T07:40:55Z'],
  ['2026-12-04T07:40:55Z', '2026-12-04T07:55:17Z'],
  ['2026-12-04T07:55:17Z', '2026-12-04T08:00:01Z'],
  ['2026-12-04T08:00:01Z', '2026-12-04T08:00:01Z'],
  ['2026-12-04T08:00:01Z', '2026-12-04T08:00:01Z'],
  ['2026-12-04T08:00:01Z', '2026-12-04T08:02:28Z'],
  ['2026-12-04T08:02:28Z', '2026-12-04T08:02:28Z'],
]

/** The buyer tracker payload with stages before `currentKey` done. */
export function trackedJob(currentKey = 'printing', overrides: Record<string, unknown> = {}) {
  const currentIndex = BUYER_STAGE_DEFS.findIndex(([key]) => key === currentKey)
  const stages = BUYER_STAGE_DEFS.map(([key, label], index) => ({
    key,
    label,
    status: currentIndex === -1 || index < currentIndex ? 'done' : index === currentIndex ? 'current' : 'upcoming',
    started_at: currentIndex === -1 || index <= currentIndex ? BUYER_TIMES[index]![0] : null,
    completed_at: currentIndex === -1 || index < currentIndex ? BUYER_TIMES[index]![1] : null,
  }))
  return {
    role: 'client',
    job: {
      id: MANAGED_JOB_ID,
      job_code: 'QR-20261204-0007',
      title: '100 business cards, 90×55 mm, double-sided',
      current_stage: BUYER_STAGE_DEFS[Math.max(currentIndex, 0)]![1],
      current_stage_key: currentKey,
      stage_note: currentKey === 'printing' ? 'Printing' : 'Out for delivery',
      stage_number: currentIndex + 1,
      stage_count: 7,
      state: 'on_track',
      stages,
      due_at: '2026-12-17T13:00:00Z',
      is_late: false,
      can_confirm_completion: false,
      ...overrides,
    },
    timeline: { due_date: '2026-12-17T13:00:00Z', current_stage: 'production', is_late: false, lateness_minutes: 0, time_remaining_minutes: 100, total_allowed_minutes: 4800, total_taken_minutes: 21, stages: [] },
  }
}

export function clientJob(overrides: Record<string, unknown> = {}) {
  return {
    id: MANAGED_JOB_ID,
    reference: 'MJ-20261204-0007',
    job_reference: 'MJ-20261204-0007',
    code: 'QR-20261204-0007',
    title: '100 business cards, 90×55 mm, double-sided',
    status: 'in_production',
    payment_status: 'confirmed',
    payment_confirmed: true,
    artwork_required: false,
    artwork_missing: false,
    artwork_confirmation: { state: 'not_required' },
    pricing: { client_total: '798.00' },
    quote_request_id: null,
    ...overrides,
  }
}

/** Server-side 400 the way ofetch surfaces it. */
export function apiError(status: number, data: Record<string, unknown>) {
  return Object.assign(new Error(String(data.detail || 'error')), { statusCode: status, status, data })
}
