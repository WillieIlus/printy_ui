export type DashboardRole = 'super_admin' | 'client' | 'partner' | 'production'

export interface AuthUser {
  id: number
  email: string
  name: string
  role: string
  roles?: string[]
  primary_role?: DashboardRole
  active_role?: DashboardRole
  active_dashboard_role?: DashboardRole
  dashboard_role?: DashboardRole
  home_route?: string
  can_access_admin_dashboard?: boolean
  can_access_client_dashboard?: boolean
  can_access_partner_dashboard?: boolean
  can_access_production_dashboard?: boolean
  capabilities?: Record<string, unknown>
  is_email_verified?: boolean
  is_phone_verified?: boolean
  partner_profile_enabled?: boolean
  shop_name?: string
  phone?: string | null
}

export interface LoginPayload {
  email?: string
  phone?: string
  password: string
}

export interface ClientInviteClaimPayload {
  token: string
  password: string
  name?: string
}

export interface ClientInviteClaimResult {
  detail?: string
  user: AuthUser
  client_invite_id: number
}

export interface RegisterPayload {
  email: string
  password: string
  name: string
  /* Omitted for printer sign-up: /auth/register/production/ always creates a
     client-role account and rejects any role value (audit #3). */
  role?: 'client' | 'partner' | 'production'
  partner_profile_enabled?: boolean
  session_key?: string
  guest_draft_id?: number | null
  shop_name?: string
  phone?: string
}

export interface RegisterResponse {
  detail: string
  email: string
  verification_required: boolean
  resend_available: boolean
  claimed_guest_draft_id?: number | null
}

export interface ResetPasswordPayload {
  key: string
  password: string
}

export interface ApiListResponse<T> {
  results?: T[]
  count?: number
  next?: string | null
  previous?: string | null
}

export interface NotificationSegment {
  text: string
  bold?: boolean
  link?: string | null
}

export type NotificationPriority = 'action_required' | 'informational'

export interface NotificationEntity {
  type: string
  id: number
}

export interface PrintyNotification {
  id: number
  type: string
  notification_type: string
  notification_type_display: string
  template_key: string
  priority: NotificationPriority
  title: string
  body: NotificationSegment[]
  message: string
  entity: NotificationEntity | null
  object_type: string | null
  object_id: number | null
  actor: number | null
  actor_email?: string | null
  is_read: boolean
  read_at: string | null
  created_at: string
  target_url: string | null
  action_url: string | null
  action_label: string | null
}

export interface AdminMetricComparisonValue {
  label: string
  current_value: number | string | null
  previous_value: number | string | null
  absolute_change: number | string | null
  percent_change: number | string | null
  trend: 'up' | 'down' | 'flat'
  helper_text: string
  unavailable_reason?: string
}

export interface AdminMetricComparison {
  label: string
  comparisons: Record<string, AdminMetricComparisonValue>
  unavailable_reason?: string
}

export interface AdminKpiCard {
  key: string
  label: string
  value: number | string | null
  comparison_key: string
  metric_key: string
  helper_text: string
}

export interface AdminPaymentSummary {
  total_payments_initiated: number
  payments_confirmed: number
  payments_pending_callback: number
  payments_failed: number
  payments_cancelled_or_timeout: number
  mpesa_amount_collected: number | string | null
  sample_payments_collected: number | string | null
  full_job_payments_collected: number | string | null
  pending_production_payouts: number
  pending_broker_margin_payouts: number
  failed_callback_count: number
  [key: string]: unknown
}

export interface AdminJobSummary {
  total_jobs: number
  jobs_pending: number
  jobs_in_production: number
  jobs_completed: number
  jobs_cancelled: number
  jobs_ready_for_pickup_or_delivery: number
  overdue_jobs: number
  [key: string]: unknown
}

export interface AdminQuoteSummary {
  total_quote_requests: number
  pending_quote_requests: number
  accepted_quote_requests: number
  rejected_or_lost: number
  converted_to_jobs: number
  [key: string]: unknown
}

export interface AdminDashboardResponse {
  role: 'super_admin'
  generated_at: string
  timezone: string
  home_route: string
  kpis: AdminKpiCard[]
  metrics: Record<string, AdminMetricComparison>
  summaries: {
    users: Record<string, unknown>
    quotes: AdminQuoteSummary
    jobs: AdminJobSummary
    payments: AdminPaymentSummary
    revenue: Record<string, unknown>
    funnel: Array<Record<string, unknown>>
    production: Record<string, unknown>
    partners: Record<string, unknown>
    clients: Record<string, unknown>
    activity: Record<string, unknown>
  }
  payments_monitor: {
    statuses: Record<string, unknown>
    latest_transactions: Array<Record<string, unknown>>
  }
  tables: Record<string, Array<Record<string, unknown>>>
}

export interface DashboardCollectionResponse<T = Record<string, unknown>> {
  role: DashboardRole
  results: T[]
}

export interface DashboardDetailResponse<T = Record<string, unknown>> {
  role: DashboardRole
  quote?: T
  job?: T
  settlement?: Record<string, unknown> | null
}

/* ── calculator quote drafts & buyer quotes feed ── */

export interface ClientQuoteSnapshot {
  currency: string
  total: number | null
  subtotal: number | null
  vat: number | null
  unit_price: number | null
  turnaround_days: number | null
  ready_by: string
  product_name: string
  finished_size: string
  quantity: number
  paper_name: string
  color_mode: string
  sides: string
  broker_name: string
  design_option: string
  delivery_option: string
  rush_option: string
}

export interface CalculatorDraft {
  id: number
  draft_reference: string
  title: string
  status: string
  raw_status: string
  status_label: string
  calculator_context?: string
  intent?: string
  shop_name?: string | null
  selected_product?: number | null
  source_job_id?: number | null
  direct_intake_shop_id?: number | null
  intake_mode?: string
  calculator_inputs_snapshot: Record<string, unknown>
  pricing_snapshot?: Partial<ClientQuoteSnapshot> | Record<string, unknown> | null
  custom_product_snapshot?: Record<string, unknown> | null
  request_details_snapshot?: Record<string, unknown> | null
  artwork_token?: string
  artwork_filename?: string
  generated_request_ids?: number[]
  created_at: string
  updated_at: string
}

export interface ManagerTrustSignal {
  type: 'on_time' | 'jobs' | 'new' | string
  text: string
}

export interface ManagerTrustFields {
  trust_signal?: ManagerTrustSignal | null
  verification_detail?: string | null
  trust_extras?: string[] | null
}

export interface QuoteManagerPayload extends ManagerTrustFields {
  id: number
  display_name: string
  short_title: string
  verified?: boolean | null
  is_printy_fallback?: boolean
  support_email?: string
}

export interface QuoteSpeedOption {
  key: string
  label: string
  price: string | number
  turnaround_hours?: number | null
  ready_by?: string | null
  ready_label?: string | null
  surcharge_percent?: number | null
  is_estimate?: boolean
}

export interface QuoteLatestResponse {
  id: number
  quote_reference: string
  status: string
  raw_status?: string
  status_label: string
  total: number | null
  per_piece?: number | null
  turnaround_days?: number | null
  turnaround_hours?: number | null
  estimated_ready_at?: string | null
  human_ready_text?: string | null
  turnaround_label?: string | null
  speed?: {
    key?: string | null
    label?: string | null
    turnaround_hours?: number | null
    ready_label?: string | null
    surcharge_percent?: number | null
    is_estimate?: boolean
  } | null
  speed_options?: QuoteSpeedOption[]
  created_at: string
  sent_at?: string | null
  expires_at?: string | null
  is_expired?: boolean
  note?: string | null
  revision_number?: number | null
  /** Who sent the quote (the buyer's manager), QA BUG-022. */
  created_by_name?: string | null
}

export interface BuyerSpecSummaryRow {
  title: string
  product_name: string
  spec_text: string
  quantity: number
  sides: string
  color_mode: string
}

export interface BuyerDeliverySummary {
  preference: string
  address: string
  location?: string
}

/** Unified request artwork (printy_api build_request_artwork_payload). */
export interface RequestArtworkPayload {
  state: 'missing' | 'uploaded' | 'with_manager'
  reference: string
  files: Array<{ id: number; name: string; download_url: string; created_at?: string }>
  declared_at?: string | null
  message?: string
  review?: { state?: string | null; file_id?: number | null; file_name?: string | null; note?: string | null; reviewed_at?: string | null; reviewed_by?: string | null } | null
  approved?: boolean
  payment_block_reason?: string | null
}

export interface QuoteRequestSummary {
  id: number
  request_reference: string
  /* Law 10.1 — the immutable code and its code-only tracking link. */
  code?: string | null
  tracking_url?: string | null
  shop?: number | null
  created_by?: number | null
  assigned_manager?: QuoteManagerPayload | null
  manager_selection_mode?: string
  status: string
  raw_status: string
  status_label: string
  customer_name?: string
  customer_email?: string
  customer_phone?: string
  source_draft?: number | null
  source_draft_reference?: string | null
  request_snapshot?: Record<string, unknown> | null
  holder?: string
  spec_summary?: BuyerSpecSummaryRow[]
  delivery?: BuyerDeliverySummary | null
  latest_response?: QuoteLatestResponse | null
  artwork?: RequestArtworkPayload | null
  managed_job?: { id: number; managed_reference?: string; status?: string; payment_status?: string; client_total?: string | null } | null
  responses_count?: number
  attachments?: unknown[]
  created_at: string
  updated_at: string
  ticket?: JobTicketProjection | null
  attention?: AttentionProjection | null
}

export type BuyerQuoteItem =
  | ({ item_type: 'draft'; draft: CalculatorDraft } & ServerListMeta)
  | ({ item_type: 'quote_request'; quote_request: QuoteRequestSummary; next_step?: NextStep } & ServerListMeta)

/* ── quote inbox messages (client + shop) ── */

export interface InboxAttachmentSummary {
  id: number
  name: string
}

export interface InboxMessage {
  id: number
  subject: string
  body: string
  snippet: string
  message_type: string
  direction: string
  quote_request_id: number | null
  quote_response_id: number | null
  shop_name: string
  client_name: string
  read_at: string | null
  created_at: string
  sent_at: string | null
  email_status: string
  has_attachment: boolean
  attachments_summary: InboxAttachmentSummary[]
  action_url: string | null
}

/* ── client quote responses ── */

export interface ClientPaymentSummary {
  id: number
  status: string
  payer_phone: string | null
}

export interface ClientQuoteResponse extends ServerListMeta {
  id: number
  request_id: number
  price: string | null
  currency: string
  turnaround_days: number | null
  turnaround_hours: number | null
  status: string
  latest_message: string
  unread_count: number
  payment?: ClientPaymentSummary | null
  per_piece?: number | null
  spec_summary?: BuyerSpecSummaryRow[]
  delivery?: BuyerDeliverySummary | null
  ready_text?: string
  holder?: string
  price_updated?: boolean
  price_updated_old_total?: string | number | null
  price_updated_new_total?: string | number | null
  price_acknowledged_at?: string | null
  date_updated?: boolean
  date_updated_old?: string | null
  date_updated_new?: string | null
  date_acknowledged_at?: string | null
  due_date?: string | null
  created_at: string
  updated_at: string
}

/** POST /client/responses/<id>/accept/ — acceptance opens one pending payment. */
export interface ClientAcceptResult {
  id: number
  request_id: number
  status: string
  accepted_at?: string | null
  payment_id?: number | null
  payment_status?: string | null
  message?: string
}

export type ClientReplyType =
  | 'client_question'
  | 'client_counter_offer'
  | 'client_change_request'
  | 'client_file_update'

export interface ClientReplyPayload {
  message_type: ClientReplyType
  subject?: string
  message: string
  proposed_price?: number | null
}

/* ── production shop assignments ── */

export interface AssignmentTimelineStep {
  key: string
  label: string
  state: 'completed' | 'current' | 'pending' | string
  completed_at?: string | null
}

export type AssignmentAction =
  | 'accept'
  | 'reject'
  | 'mark_printing'
  | 'mark_finishing'
  | 'mark_ready'
  | 'mark_completed'
  | 'mark_delivered'
  | 'upload_proof'

export interface CanonicalLayout {
  cols?: number | null
  rows?: number | null
  orientation?: string | null
  [key: string]: unknown
}

export interface CanonicalMethod {
  machine_name?: string | null
  color_mode?: string | null
  sides?: string | null
  pricing_mode?: string | null
  material_label?: string | null
  unit?: string | null
  [key: string]: unknown
}

export interface CanonicalSpoilage {
  fixed_waste_sheets?: number | null
  variable_waste_sheets?: number | null
  waste_sheets_added?: number | null
  variable_waste_rate?: number | null
  maximum_spoilage_rate?: number | null
  maximum_spoilage_sheets?: number | null
  spoilage_capped?: boolean | null
  production_sheets?: number | null
  max_billable_sheets?: number | null
  [key: string]: unknown
}

/* One canonical job result, projected down to a role's allowlist (law 1.1-1.3).
   Fields absent here are omitted by the backend for that role; the frontend must
   render only what is present and never recompute price, sheets, margin or fee. */
export interface CanonicalJobResult {
  price?: string | null
  per_piece?: string | null
  price_range?: unknown
  currency?: string | null
  quantity?: number | null
  can_calculate?: boolean | null
  reason?: string | null
  spec_summary?: Record<string, unknown> | null
  ready_date?: string | null
  delivery?: Record<string, unknown> | null
  job_status?: string | null
  current_holder?: string | null
  press_sheet?: string | null
  layout?: CanonicalLayout | null
  ups?: number | null
  good_sheets?: number | null
  spoilage?: CanonicalSpoilage | null
  sheets_billed?: number | null
  method?: CanonicalMethod | null
  cost_breakdown?: Record<string, unknown> | null
  manager_margin?: string | null
  fee_tier?: string | number | null
  printer_payout?: string | null
  printer_side_fee?: string | null
}

export interface JobOverrideRequest {
  field: string
  new_value: string | number | boolean | Record<string, unknown>
  reason?: string
}

export interface JobOverridePriceImpact {
  old_total: string | null
  new_total: string | null
  changed: boolean
}

export interface JobOverrideResult {
  buyer_price_impact: JobOverridePriceImpact
  buyer: CanonicalJobResult
  manager: CanonicalJobResult
  printer: CanonicalJobResult
  overrides: { field: string | null; new_value: unknown }[]
}

/* Server-decided list grouping (law 7.5). The backend decides which section a
   row belongs to, whether it needs the viewer's attention and whether it is
   muted; the frontend only renders these fields and never re-sorts or regroups. */
export interface AttentionReason {
  code: string
  label: string
  target?: string | null
}

export interface AttentionProjection {
  needs_you: boolean
  primary_code?: string | null
  reasons?: AttentionReason[] | null
}

export interface AttentionCounts {
  total: number
  jobs: number
  quotes: number
}

/** One object reported changed by GET /me/changes/ (1.3). */
export interface ChangedObject {
  object_type: string
  object_id: number
  managed_job_id?: number | null
  quote_request_id?: number | null
  event?: string
  notification_id?: number
}

/** GET /me/changes/?since=<cursor> response (1.3). */
export interface ChangesPayload {
  cursor: number
  unread_count: number
  attention_total: number
  changed: ChangedObject[]
}

export interface ServerListMeta {
  section?: string | null
  section_label?: string | null
  needs_attention?: boolean | null
  muted?: boolean | null
  /* Server-computed attention projection for the viewer's active role. */
  attention?: AttentionProjection | null
  /* law 7.11 — per-viewer read state. The backend decides whether this row is
     unread for the current viewer; the frontend only renders and clears it. */
  unread?: boolean | null
  viewer_read_at?: string | null
}

export interface PrinterAction {
  stage_key: string
  stage_label: string
  action: 'started' | 'completed' | 'none' | 'accept' | string
  label: string
  kind: 'accept' | 'advance' | 'none' | string
}

export interface PrinterWorkflowStage {
  key: string
  label: string
  kind: string
  state: 'done' | 'in_progress' | 'current' | 'upcoming' | string
  started_at: string | null
  completed_at: string | null
  time_taken_minutes: number | null
  budget_minutes: number | null
  is_overdue: boolean
  start_action: string
  done_action: string
}

export interface PrinterWorkflow {
  current_stage: string
  current_stage_label: string
  current_note: string
  stages: PrinterWorkflowStage[]
  time_taken_minutes: number
  paid: boolean
  finished: boolean
}

export interface JobAssignment extends ServerListMeta {
  id: number
  assignment_reference: string
  managed_job: number
  managed_reference: string
  title?: string | null
  /* Law 10.1 — printers see the code, never a price; falls back to the managed
     reference when the backend has no job code yet. */
  code?: string | null
  tracking_url?: string | null
  job_reference: string
  quote_request_reference: string
  quote_reference: string
  assigned_shop: number | null
  shop_name: string | null
  status: string
  urgency_type: string
  urgency_label: string
  operational_priority_level: number
  managed_job_status: string
  managed_job_payment_status: string
  production_stage: string
  production_stage_label: string
  production_timeline_steps: AssignmentTimelineStep[]
  current_step: string
  next_allowed_actions: AssignmentAction[]
  payment_confirmed: boolean
  payout_amount: string | null
  payout_status_label: string
  artwork_available: boolean
  proof_status: string
  production_order: number | null
  due_at: string | null
  requested_deadline: string | null
  accepted_at: string | null
  next_step?: NextStep
  rejected_at: string | null
  assignment_notes: string
  canonical: CanonicalJobResult | null
  timing?: JobTiming | null
  timeline?: JobStageTimeline | null
  printer_action?: PrinterAction | null
  printer_workflow?: PrinterWorkflow | null
  can_undo?: boolean
  undo_expires_at?: string | null
  ticket?: JobTicketProjection | null
}

/* ── user profile (settings) ── */

export interface UserProfileRecord {
  id: number
  user: number
  bio: string
  avatar: string | null
  phone: string
  address: string
  city: string
  state: string
  country: string
  postal_code: string
  created_at: string
  updated_at: string
}

export type UserProfilePatch = Partial<
  Pick<UserProfileRecord, 'bio' | 'phone' | 'address' | 'city' | 'state' | 'country' | 'postal_code'>
>

/* ── server-side calculator preview ── */

export interface ServerMarketRange {
  min: number | string | null
  max: number | string | null
  median: number | string | null
  currency: string
  label: string
  confidence: string
  display_mode?: string | null
  source_label?: string | null
}

/** One buyer-facing speed choice priced by the server (design adoption). */
export interface ServerSpeedOption {
  ready_by?: string | null
  ready_label?: string | null
  is_estimate?: boolean
  key: string
  label: string
  multiplier: string | number | null
  surcharge_percent?: number | null
  total: string | number | null
  turnaround_hours: number | null
}

export interface ServerImpositionLayout {
  cols: number | null
  rows: number | null
  orientation: 'normal' | 'rotated' | null
}

export interface ServerPressSheet {
  label: string | null
  width_mm: number | null
  height_mm: number | null
}

export interface ServerProductionPreview {
  pieces_per_sheet: number | null
  sheets_required: number | null
  parent_sheet: string | null
  good_sheets: number | null
  waste_sheets_added: number | null
  fixed_waste_sheets: number | null
  variable_waste_sheets: number | null
  variable_waste_rate: string | number | null
  billable_sheets: number | null
  production_sheets: number | null
  max_billable_sheets: number | null
  maximum_spoilage_rate: string | number | null
  maximum_spoilage_sheets: number | null
  spoilage_capped: boolean | null
  layout: ServerImpositionLayout | null
  bleed_mm: number | null
  press_sheet: ServerPressSheet | null
  imposition_label: string | null
  size_label: string | null
  quantity: number | null
  cutting_required: boolean | null
  selected_finishings: string[]
  suggested_finishings: string[]
  warnings: string[]
  /* Server-derived sheet geometry for the manager diagram: the finished piece
     (with no bleed) and the even margin bands left around the packed grid.
     Both are optional so older payloads without them keep rendering. */
  finished_piece?: { width_mm: number | null; height_mm: number | null } | null
  margins_mm?: { horizontal: number | null; vertical: number | null } | null
}

/** One canonical cost line projected for a production desk. */
export interface ServerRolePriceLine {
  label: string
  spec?: string
  quantity?: number | string | null
  unit?: string
  /** Role-appropriate unit rate: billed for managers, production for printers. */
  rate?: string | number | null
  /** Role-appropriate line total: billed for managers, production for printers. */
  total: string | number | null
  /** Manager only: the printer's production figures behind the billed amount. */
  production_rate?: string | number | null
  production_total?: string | number | null
  markup_amount?: string | number | null
}

/**
 * The server's role projection of one canonical calculator split. Managers see
 * production + markup + the client-inclusive total; printers see production
 * lines + their own payout. Buyers never receive this object.
 */
export interface ServerRoleEconomics {
  role: 'manager' | 'printer'
  currency: string
  markup_percent?: string | number | null
  lines: ServerRolePriceLine[]
  production_total: string | number | null
  markup_total?: string | number | null
  manager_total?: string | number | null
  printy_fee?: string | number | null
  client_total_inclusive?: string | number | null
  printer_payout?: string | number | null
}

export interface ServerCalculatorPreview {
  can_calculate: boolean
  product_type: string | null
  price_mode: string | null
  matches_count: number
  display_price_text: string | null
  display_mode: string | null
  confidence_label: string | null
  source_label: string | null
  market_range?: ServerMarketRange | null
  currency?: string
  /** Server-priced Standard / Faster / Fastest choices; never computed client-side. */
  speed_options?: ServerSpeedOption[]
  missing_fields: string[]
  summary: string | null
  warnings: string[]
  suggestions: string[]
  exact_or_estimated: boolean
  production_preview?: ServerProductionPreview | null
  /** Manager/printer only: the same canonical split the buyer price came from. */
  role_economics?: ServerRoleEconomics | null
}

/* ── guest artwork upload ── */

export interface GuestArtworkUpload {
  artwork_token: string
  filename: string
  size: number
  expires_at: string | null
  preview_url: string | null
}

/* ── print manager intake ── */

export interface RecommendedPrintManager extends ManagerTrustFields {
  id: number
  display_name: string
  brand_name: string
  specializations: string[]
  avg_response_hours: number | null
  completed_jobs: number
  satisfaction_rating: number | null
  on_time_rate?: number | null
  distance_km: number | null
  is_previous_manager: boolean
  /** B1.3 — this manager is one of the client's own, so the list pins them first. */
  is_client_manager?: boolean | null
  /** B1.3 — manually verified by Printy. A different badge from "Your managers". */
  is_verified?: boolean | null
  badge: string | null
  recommendation_reason: string
}

export interface RecommendedManagerResponse {
  product_type: string | null
  summary: string
  results: RecommendedPrintManager[]
  message?: string
}

export interface IntakeSubmitPayload {
  draft_id?: number
  selected_manager_id?: number | null
  selected_manager_public_id?: string | null
  manager_selection_mode: 'client_selected' | 'printy_auto'
  artwork_token?: string
  artwork_filename?: string
}

export interface IntakeSubmitResult {
  intake_id: number
  intake_reference?: string
  manager_name: string
  expected_response_by: string | null
  already_submitted?: boolean
}

/* ── offline quote claim ── */

export interface OfflineQuoteClaimResult {
  quote_request_id: number
  quote_id: number | null
  claimed: boolean
}

/* ── shop setup: papers, finishings, machines ── */

export interface ShopRecord {
  id: number
  name: string
  slug: string
  description: string
  service_area: string
  turnaround_statement: string
  opening_hours_text: string
  public_whatsapp_number: string
  phone_number: string
  city: string
  is_public: boolean
}

export interface ShopPaperRecord {
  id: number
  name: string
  display_name: string
  available_for_quoting: boolean
  sheet_size: string
  gsm: number | null
  category: string
  paper_type: string
  use_for_flat_jobs: boolean
  use_for_booklet_covers: boolean
  use_for_booklet_inserts: boolean
  use_for_stickers_labels: boolean
  is_cover_stock: boolean
  is_insert_stock: boolean
  is_sticker_stock: boolean
  is_specialty: boolean
  width_mm: number | null
  height_mm: number | null
  buying_price: string
  selling_price: string
  quantity_in_stock: number
  reorder_level: number
  is_active: boolean
  is_default: boolean
  [key: string]: any
}

export interface ShopFinishingRateRecord {
  id: number
  name: string
  slug: string
  charge_unit: string
  billing_basis: string
  side_mode: string
  price: string
  base_price: string
  client_price: string
  double_side_price: string | null
  setup_fee: string
  min_qty: number
  minimum_charge: string
  applies_to_product_types: string[]
  display_unit_label: string
  help_text: string
  is_active: boolean
  [key: string]: any
}

export interface ShopMachineRecord {
  id: number
  name: string
  machine_type: string
  max_width_mm: number | null
  max_height_mm: number | null
  min_gsm: number | null
  max_gsm: number | null
  is_active: boolean
  [key: string]: any
}

export type ShopPaperPatch = Partial<
  Pick<
    ShopPaperRecord,
    | 'name'
    | 'sheet_size'
    | 'gsm'
    | 'category'
    | 'paper_type'
    | 'buying_price'
    | 'selling_price'
    | 'quantity_in_stock'
    | 'reorder_level'
    | 'is_active'
    | 'is_cover_stock'
    | 'is_insert_stock'
    | 'is_sticker_stock'
    | 'is_specialty'
  >
>

export type ShopFinishingRatePatch = Partial<
  Pick<
    ShopFinishingRateRecord,
    | 'name'
    | 'charge_unit'
    | 'billing_basis'
    | 'side_mode'
    | 'price'
    | 'double_side_price'
    | 'setup_fee'
    | 'min_qty'
    | 'minimum_charge'
    | 'applies_to_product_types'
    | 'is_active'
  >
>

export type ShopMachinePatch = Partial<Omit<ShopMachineRecord, 'id'>>

export type ShopPatch = Partial<Omit<ShopRecord, 'id' | 'slug'>>

/* ── manager quote-prep workspace ── */

export interface ManagerQuoteFinancials {
  client_total?: string | null
  production_cost?: string | null
  gross_margin?: string | null
  margin_percent?: string | null
  shop_payout?: string | null
  broker_payout?: string | null
  printy_fee?: string | null
}

export interface ManagerQuoteArtworkFile {
  id: number
  name: string
  download_url: string
  created_at?: string
}

export interface ManagerQuoteArtwork {
  state: 'missing' | 'uploaded' | 'with_manager'
  reference: string
  files: ManagerQuoteArtworkFile[]
  declared_at?: string | null
  message?: string
  review?: RequestArtworkPayload['review']
  approved?: boolean
  payment_block_reason?: string | null
}

export interface ManagerQuoteRow extends ServerListMeta {
  id: number
  reference: string
  quote_request_reference: string
  quote_reference: string | null
  product: string
  status: string
  raw_status: string
  status_label: string
  customer_name: string
  shop_name: string
  assigned_manager_name: string
  request_snapshot: Record<string, unknown>
  latest_response: Record<string, unknown> | null
  created_at: string
  updated_at: string
  managed_job: Record<string, unknown> | null
  artwork?: ManagerQuoteArtwork | null
  ticket?: JobTicketProjection | null
  client_name?: string
  client_email?: string
  client_phone?: string | null
  client_total?: string | null
  production_cost?: string | null
  gross_margin?: string | null
  margin_percent?: string | null
  /** True when the request belongs to a Printy client account (even if contact details stay private). */
  client_has_account?: boolean
  /** The client on this request, when one is already linked. */
  on_behalf_of_user_id?: number | null
  /** Server decision: this is the manager's own client, so the Printy fee is 0%. */
  fee_waived?: boolean | null
  /* Law 10.1 — the immutable code and its code-only tracking link. */
  code?: string | null
  tracking_url?: string | null
  next_step?: NextStep
}

export interface ManagerQuotePrefill {
  quote_request_id: number
  product_type: string
  product_variant: string
  quantity: number
  size: { width_mm?: number | null; height_mm?: number | null; label?: string | null } | Record<string, unknown>
  paper: { gsm: number | null; type: string; tier: string }
  print: { sides: string; color_mode: string }
  finishing: Array<{ type: string; slug: string; sides: string }>
  turnaround: string
  client_notes: string
  uploaded_artwork_url: string
  builder_payload: Record<string, unknown>
}

export interface ManagerPricingShop {
  id: number | null
  shop_id: number | null
  name: string
  location: string
  eligible: boolean
  production_cost: string | null
  printer_quoted_price?: string | null
  printer_quoted_price_per_piece?: string | null
  ineligible_reason: string
  production_cost_breakdown?: Record<string, unknown>
  /* law 7.4a — the backend itemises the printer's quote. The frontend renders
     these lines verbatim and never re-derives the total or the per-piece price. */
  cost_lines?: CostLine[] | null
  currency?: string | null
  /* The canonical sheet projection (outline, grid, margins, sheet counts) the
     manager renders directly below the pricing results. Built server-side by
     the single production-preview extractor. */
  production_preview?: ServerProductionPreview | null
  /* The raw engine result: full pricing + breakdown dict, NOT the sheet
     projection. Kept as opaque data -- never fed to ImpositionSheet. */
  preview_snapshot?: Record<string, unknown> | null
  missing_requirements?: string[]
  explanation?: string
  reason?: string
  capability_notes?: string[]
  shop_contact?: string
  shop_contact_label?: string
  price_status?: string
  [key: string]: unknown
}

/* law 7.4a — one itemised line of the printer's quote, decided by the backend.
   Amounts are strings (decimals) exactly as the engine produced them. */
export interface CostLine {
  component?: string
  label?: string
  spec?: string | null
  quantity?: number | string | null
  unit?: string | null
  qty?: number | string | null
  rate?: string | number | null
  unit_price_kes?: string | number | null
  total?: string | number | null
  total_kes?: string | number | null
  currency?: string | null
  source?: string | null
  [key: string]: unknown
}

export interface ManagerPricingBreakdown {
  production_cost?: string
  markup_pct?: string
  markup_amount?: string
  broker_client_price?: string
  platform_fee?: string
  client_total?: string
  /** Server decision: 0% Printy fee because the client is the manager's own. */
  fee_waived?: boolean
  [key: string]: unknown
}

/** Answer to "is this phone already a Printy client?" on the send step. */
export type PartnerClientLookupStatus = 'existing_client' | 'new_client' | 'not_a_client' | 'invalid_phone'

export interface PartnerClientLookupResult {
  phone: string
  status: PartnerClientLookupStatus
  is_client: boolean
  detail?: string
}

export interface ManagerQuotePricingPreview {
  quote_request_id: number
  selected_shop_id: number | null
  breakdown: ManagerPricingBreakdown | null
  eligible_shops: ManagerPricingShop[]
  missing_fields: string[]
}

export interface ManagerPrepareResult {
  quote_request_id: number
  quote: Record<string, unknown>
  partner_preview: Record<string, unknown>
}

export interface ManagerSendToClientResult {
  quote_request_id: number
  quote_id: number
  pricing: Record<string, unknown>
  offline_client: boolean
  /** Token for an already signed-in client to claim the offline request. */
  claim_token: string | null
  /** Token for a phone-only client to create their account first. */
  client_invite_token?: string | null
  payment: Record<string, unknown> | null
  already_sent?: boolean
}

export interface ManagerMarketRate {
  key?: string
  product_type?: string
  product_label?: string
  paper_name?: string
  gsm?: string | number | null
  sample_quantity?: number
  sample_job_label?: string
  pieces_per_sheet?: number
  sheets_needed?: number
  shops_count?: number
  data_quality?: string
  confidence_label?: string
  double_sided_enabled?: boolean
  market_single?: ManagerMarketSide | null
  market_double?: ManagerMarketSide | null
  market_median_production_cost?: string | null
  market_low_high_band?: { low?: string | null; high?: string | null }
  suggested_markup_percent?: string | null
  explanation?: string
  [key: string]: unknown
}

export interface ManagerMarketSide {
  median_per_unit?: string | null
  mean_per_unit?: string | null
  min_per_unit?: string | null
  max_per_unit?: string | null
  median_total_100?: string | null
  mean_total_100?: string | null
  min_total_100?: string | null
  max_total_100?: string | null
  [key: string]: unknown
}

export interface PartnerProfileRecord {
  markup_min_pct?: string | number
  markup_max_pct?: string | number
  default_markup_pct?: string | number
  id?: number
  default_markup_rate?: string | number | null
  manager_verified?: boolean
  verification_status?: string
  display_name?: string
  brand_name?: string
  [key: string]: unknown
}

/* ── manager production follow-up (partner jobs / clients / shops) ── */

export interface ManagerJobArtworkConfirmation {
  state?: string
  requested_at?: string | null
  requested_by?: number | string | null
  responded_at?: string | null
  responded_by?: number | string | null
  note?: string
  [key: string]: unknown
}

export interface TrackedJobStage {
  key: string
  label: string
  status: 'done' | 'current' | 'upcoming' | string
  started_at: string | null
  completed_at: string | null
}

export interface TrackedJobFinishingStep {
  key: string
  name: string
  label: string
  status: string
  started_at: string | null
  completed_at: string | null
}

export interface JobTimingStageWindow {
  stage: string
  label: string
  owner: string
  sla_hours: string
  started_at: string | null
  due_at: string | null
  is_current: boolean
}

export interface JobTimingStageTimestamps {
  anchor: string | null
  current_stage: string
  stages: JobTimingStageWindow[]
}

export interface JobTiming {
  due_date: string | null
  current_stage: string
  stage_label: string
  stage_owner: string
  next_action: string | null
  stage_sla_hours: number | string | null
  time_remaining_minutes: number | null
  is_late: boolean
  lateness_minutes: number | null
  revision_count: number
  stage_timestamps: JobTimingStageTimestamps | null
  due_date_updated: boolean
  due_date_updated_old: string | null
  due_date_updated_new: string | null
  due_date_acknowledged_at: string | null
}

export interface JobStageTimelineLine {
  key: string
  label: string
  owner: string
  next_action: string | null
  sla_hours: number | string | null
  started_at: string | null
  due_at: string | null
  completed_at: string | null
  time_taken_minutes: number | null
  time_remaining_minutes: number | null
  is_overdue: boolean
  state: 'completed' | 'current' | 'pending' | 'overdue' | string
}

export interface TrackedJobStage {
  key: string
  label: string
  status: 'done' | 'current' | 'upcoming' | string
  started_at: string | null
  completed_at: string | null
}

export interface TrackedJobFinishingStep {
  key: string
  name: string
  label: string
  status: string
  started_at: string | null
  completed_at: string | null
}

/** Law 7.12 — the buyer tracker payload. Deliberately has no shop, cost or
 * margin field, so those values cannot appear in the DOM. */
export interface NextStepAction {
  key: string
  label: string
  target: string | null
}

export interface NextStep {
  current_stage: string
  stage_label: string
  owner_role: 'buyer' | 'manager' | 'printer' | 'none' | string
  is_mine: boolean
  next_action: NextStepAction
  due_at: string | null
  waiting_since: string | null
  overdue_level: 'none' | 'warn' | 'late' | string
  payment_confirmed?: boolean
  artwork_satisfied?: boolean
  artwork_confirmation_state?: string
  headline?: string
  explanation?: string
  reassurance?: string
  waiting_label?: string | null
  phase?: string
  completed?: boolean
}

/** P10/P23: the one server-computed ticket shape for jobs and quote requests. */
export interface JobTicketStage {
  key: 'quote' | 'artwork' | 'payment' | 'production' | 'finishing' | 'qc' | 'delivery' | string
  label: string
  state: 'done' | 'current' | 'upcoming' | string
  entered_at: string | null
  exited_at: string | null
  duration_seconds: number | null
}

export interface JobTicketProjection {
  stage_count: number
  current_stage_key: JobTicketStage['key']
  stage_index: number
  stages: JobTicketStage[]
  started_at: string | null
  due_at: string | null
  server_now: string | null
  progress: {
    mode: 'time' | 'stage' | string
    percent: number
    elapsed_seconds: number | null
    remaining_seconds: number | null
    overdue_seconds: number
    paused: boolean
  }
  owner: {
    role: 'buyer' | 'manager' | 'printer' | 'admin' | 'public' | 'none' | string
    label: string
    is_mine: boolean
  }
  next_action: {
    label: string
    target: string | null
  }
  waiting_since: string | null
  overdue_level: 'on_track' | 'overdue' | 'waiting_on_buyer' | 'done' | 'cancelled' | string
  clock_rule?: string
  attention?: AttentionProjection | null
}

export interface TrackedJob {
  id: number
  job_code: string
  title: string
  current_stage: string
  current_stage_key: string
  stage_note: string
  stage_number: number
  stage_count: number
  state: 'on_track' | 'at_risk' | 'late' | 'delivered' | string
  stages: TrackedJobStage[]
  finishing_steps: TrackedJobFinishingStep[]
  finishing_substeps: TrackedJobFinishingStep[]
  due_at: string | null
  estimated_remaining_minutes: number
  is_late: boolean
  overdue_minutes: number
  lateness_minutes: number
  can_confirm_completion?: boolean
  last_updated_at: string | null
  next_step?: NextStep
  /** Buyer-safe artwork state so the timeline can offer upload + sign-off. */
  artwork_uploaded?: boolean
  artwork_required?: boolean
  artwork_missing?: boolean
  artwork_status_label?: string
  artwork_confirmation?: {
    state: 'not_required' | 'requested' | 'approved' | 'rejected' | string
    note?: string
    requested_at?: string | null
    responded_at?: string | null
  }
  artwork_workflow?: {
    source?: string | null
    claim_state?: 'none' | 'claimed' | 'accepted' | 'declined' | string
    satisfied?: boolean
    decline_reason?: string
    payment_block_reason?: string | null
    stage_owner?: string
  } | null
  ticket?: JobTicketProjection | null
}

export interface JobStageTimeline {
  due_date: string | null
  current_stage: string
  is_late: boolean
  lateness_minutes: number
  time_remaining_minutes: number | null
  total_allowed_minutes: number
  total_taken_minutes: number
  stages: JobStageTimelineLine[]
}

export interface ManagerJobRow extends ServerListMeta {
  id: number
  reference: string
  job_reference: string
  quote_request_id: number | null
  quote_id: number | null
  quote_request_reference: string | null
  quote_reference: string | null
  tracking_reference: string
  /* Law 10.1 — the job code, the quote it came from, and its code-only link. */
  code?: string | null
  from_quote_ref?: string | null
  tracking_url?: string | null
  production_assignment_reference: string | null
  title: string
  product_label?: string
  status: string
  payment_status: string
  assignment_status: string
  requested_deadline: string | null
  updated_at: string
  artwork_uploaded: boolean
  artwork_required: boolean
  artwork_missing: boolean
  can_dispatch: boolean
  artwork_status_label: string
  artwork_reminder_sent: boolean
  artwork_confirmation: ManagerJobArtworkConfirmation
  artwork_workflow?: ArtworkWorkflow | null
  payment_block_reason?: string | null
  next_step?: NextStep
  payment_confirmed: boolean
  pricing: Record<string, unknown> | null
  client_name?: string
  assigned_shop_id?: number | null
  assigned_shop_name?: string
  payout_hold?: boolean
  is_test_job?: boolean
  is_late?: boolean
  lateness_minutes?: number
  dispatched_at?: string | null
  timing?: JobTiming | null
  timeline?: JobStageTimeline | null
  ticket?: JobTicketProjection | null
  [key: string]: unknown
}

export interface ManagerJobDetailPayload {
  role: string
  job: ManagerJobRow
  settlement: Record<string, unknown> | null
  canonical: CanonicalJobResult | null
}

export interface ManagerDispatchResult {
  job_id: number
  assignment_id: number | null
  dispatched: boolean
  dispatched_at: string | null
  assignment_status: string
  shop_id?: number | null
  shop_name: string
  artwork_verified: boolean
  [key: string]: unknown
}

export interface PartnerClientRow {
  client_id?: number | null
  name: string
  phone?: string
  email?: string
  company?: string
  is_offline?: boolean
  status?: string
  invite_id?: number | null
  claim_url?: string
  claim_token?: string
  expires_at?: string | null
  is_phone_verified?: boolean
  [key: string]: unknown
}

/* ── law 10.4-10.7 — managed clients & signed client links ── */

export type ClientLinkStatus = 'none' | 'sent' | 'viewed' | 'expired' | 'revoked' | 'replaced'

export interface ClientLinkDelivery {
  id: number
  status: string
  channel: string
  provider?: string
  [key: string]: unknown
}

/** POST /client-portal/manager/quote-requests/<id>/link/ (create or replace). */
export interface ManagerClientLinkResult {
  link_id: number
  token: string
  url: string
  expires_at: string
  delivery: ClientLinkDelivery | null
}

/** GET /client-portal/manager/quote-requests/<id>/link/ (read status). */
export interface ManagerClientLinkStatus {
  quote_request_id: number
  has_link: boolean
  link_id: number | null
  token: string | null
  url: string | null
  status: ClientLinkStatus
  sent_at: string | null
  viewed_at: string | null
  view_count: number
  expires_at: string | null
  is_active: boolean
  delivery: ClientLinkDelivery | null
}

/** POST /client-portal/manager/quote-requests/ (create on behalf of a client). */
export interface ManagerClientRequestResult {
  quote_request_id: number
  request_reference?: string
  code?: string
  client_id?: number | null
  on_behalf_of?: number | null
  created_by_manager?: number | null
  client_contact_permitted?: boolean
  client_name?: string
  client_phone?: string
  status?: string
  invite?: {
    id: number
    claim_token: string
    claim_url: string
    expires_at: string | null
  } | null
  [key: string]: unknown
}

/** Buyer projection returned by GET /client-portal/links/<token>/ (law 7.9). */
export interface ClientLinkTimelineStage {
  key?: string
  label?: string
  status?: string
  [key: string]: unknown
}

export interface ClientLinkPayload {
  code: string
  quote_reference: string
  status: string
  status_label: string
  created_at?: string | null
  delivery_preference?: string
  otp_verified?: boolean
  is_job?: boolean
  payment_status?: string | null
  /** Canonical state (law 10.7): not_started | awaiting_confirmation | paid | failed | cancelled | timed_out. */
  payment_state?: PaymentState | null
  payment_state_label?: string | null
  due_date?: string | null
  timeline?: ClientLinkTimelineStage[] | null
  /** Additive role detail fields when the server provides them. */
  detail_url?: string | null
  target_url?: string | null
  quote_request_id?: number | null
  managed_job_id?: number | null
  job_id?: number | null
  [key: string]: unknown
}

export type PaymentState =
  | 'not_started'
  | 'awaiting_confirmation'
  | 'paid'
  | 'failed'
  | 'cancelled'
  | 'timed_out'

export interface ClientLinkOtpRequestResult {
  detail: string
  expires_at?: string
  /** Present only when the backend runs with CLIENT_OTP_ECHO (dev/test). */
  code?: string
  [key: string]: unknown
}

export interface ClientLinkOtpVerifyResult {
  detail: string
  otp_token: string
  expires_at?: string
  [key: string]: unknown
}

export interface ClientLinkPaymentResult {
  detail: string
  payment_id: number
  /** Provider status after the STK push — never "paid" on the push alone. */
  status: string
  /** Canonical state after the STK push (law 10.7); never "paid" on the push alone. */
  state?: string
  state_label?: string
  amount: string
  [key: string]: unknown
}

export interface PartnerProductionShopRow {
  id: number
  name: string
  slug: string
  city?: string
  service_area?: string
  location?: string
  can_receive_requests?: boolean
  can_price_requests?: boolean
  supports_custom_requests?: boolean
  supports_catalog_requests?: boolean
  pricing_source?: string
  [key: string]: unknown
}

/* ── admin dashboard ── */

export interface AdminDashboardCounts {
  users: number
  shops: number
  calculator_drafts: number
  quote_requests: number
  quotes: number
  managed_jobs: number
  job_assignments: number
  job_files: number
  payments: number
  notifications: number
}

export interface AdminDashboardPayload {
  counts: AdminDashboardCounts
  analytics: { status: string; detail: string }
}

/* ── public job tracking ── */

export interface TrackedJobRecord {
  tracking_reference: string
  job_status: string
  estimated_ready: string | null
  next_action: string
  current_stage?: string
  stage_label?: string
  stage_owner?: string
  due_date?: string | null
  is_late?: boolean
  timeline?: JobStageTimeline | null
}

/* ── client job lifecycle ── */

export interface ClientArtworkConfirmation {
  state: 'not_required' | 'requested' | 'approved' | 'rejected' | string
  requested_at: string | null
  requested_by: number | null
  responded_at: string | null
  responded_by: number | null
  note: string
}

/* Law 7.2: artwork is a workflow step supplied either by buyer upload or by the
 * buyer stating the manager/printer already hold it (which the manager accepts). */
export interface ArtworkWorkflow {
  source: 'buyer_upload' | 'manager_holds' | null
  claim_state: 'none' | 'claimed' | 'accepted' | 'declined' | string
  claimed_at: string | null
  claimed_by: number | null
  accepted_at: string | null
  accepted_by: number | null
  declined_at: string | null
  declined_by: number | null
  decline_reason: string
  printer_acknowledged_at: string | null
  printer_acknowledged_by: number | null
  satisfied: boolean
  payment_block_reason: string | null
  stage_owner: string
  [key: string]: unknown
}

/* Law 1.3: the printer-safe projection — no payment fields ever included. */
export interface PrinterArtworkWorkflow {
  source: 'buyer_upload' | 'manager_holds' | null
  claim_state: string
  printer_acknowledged_at: string | null
  printer_acknowledged_by: number | null
  acknowledgement_required: boolean
  stage_owner: string
  [key: string]: unknown
}

export interface ClientJobPricing {
  client_total?: string | null
  printy_fee?: string | null
  [key: string]: unknown
}

export interface ClientJobRecord extends ServerListMeta {
  completed_at?: string | null
  id: number
  /** Assigned manager fields on client job rows (flat server projection). */
  manager_name?: string | null
  manager_trust_signal?: ManagerTrustSignal | null
  manager_verification_detail?: string | null
  manager_trust_extras?: string[] | null
  reference: string
  job_reference: string
  quote_request_id: number | null
  quote_id: number | null
  quote_request_reference?: string
  quote_reference?: string
  title: string
  status: string
  payment_status: string
  assignment_status: string
  requested_deadline: string | null
  updated_at: string
  production_assignment_reference?: string
  tracking_reference?: string
  tracking_token?: string | null
  /* Law 10.1 — the job code, its originating quote ref, and a code-only link. */
  code?: string | null
  from_quote_ref?: string | null
  tracking_url?: string | null
  artwork_uploaded: boolean
  artwork_required: boolean
  artwork_missing: boolean
  can_dispatch: boolean
  artwork_status_label: string
  artwork_reminder_sent: boolean
  artwork_confirmation: ClientArtworkConfirmation
  artwork_workflow?: ArtworkWorkflow | null
  payment_confirmed: boolean
  pricing: ClientJobPricing
  timing?: JobTiming | null
  next_step?: NextStep
  ticket?: JobTicketProjection | null
  [key: string]: unknown
}

export interface ClientJobFileRecord {
  id: number
  managed_job: number
  assignment: number | null
  file_type: string
  visibility: string
  status: string
  version: number
  original_filename: string
  notes: string
  created_at: string
  download_url: string
  [key: string]: unknown
}

export interface ClientJobEventRecord {
  id: number
  event_type: string
  summary: string
  metadata: Record<string, unknown>
  actor_name: string
  created_at: string
}

export interface ClientPaymentRecord {
  id: number
  reference: string
  job_reference: string
  payment_reference: string
  amount: string | null
  payment_status: string
  channel: string
  created_at: string
  [key: string]: unknown
}

/** B1.3 — the homepage "Verified managers" strip row. Four fields, nothing else. */
export interface FeaturedManager {
  first_name: string
  photo: string
  speciality: string
  verified: boolean
}

export interface FeaturedManagersResponse {
  results: FeaturedManager[]
  count: number
}

/* ── homepage recommended managers (spec + speed qualified) ── */

export type ManagerAvailabilityStatus = 'available_now' | 'free_this_week' | 'in_queue'

export interface ManagerAvailability {
  status: ManagerAvailabilityStatus
  label: string
  active_jobs: number
}

export interface PublicRecommendedManagerPrice {
  total: string
  per_piece: string
  currency: string
}

export interface PublicRecommendedManager extends ManagerTrustFields {
  public_id: string
  display_name: string
  photo_url: string | null
  verified: boolean
  availability: ManagerAvailability
  ready_by: string | null
  ready_label: string
  price: PublicRecommendedManagerPrice
  on_time_pct: number | null
  completed_jobs: number
  recommended: boolean
  /** Present only on authenticated responses. */
  is_locked?: boolean
}

export interface PublicRecommendedManagerTier {
  key: string
  label: string
  not_offered: boolean
  turnaround_hours?: number | null
  managers: PublicRecommendedManager[]
}

export interface PublicRecommendedManagersMeta {
  product_type: string
  quantity: number | null
  currency: string
  generated_at: string
}

export interface PublicRecommendedManagersResponse {
  tiers: Record<string, PublicRecommendedManagerTier>
  meta: PublicRecommendedManagersMeta
}

export interface BuyerLockedManager extends ManagerTrustFields {
  public_id: string
  display_name: string
  photo_url: string | null
  verified: boolean
  availability: ManagerAvailability
  at_capacity: boolean
  on_time_pct: number | null
  completed_jobs: number
  locked_at: string
}

export interface BuyerLockedManagersResponse {
  results: BuyerLockedManager[]
  count: number
  cap: number
}

export interface ManagerLockMutationResponse {
  locked: boolean
  created: boolean
  public_id: string
  display_name: string
  count: number
  cap: number
}

/**
 * B1.3 — one of the client's derived managers ("Your managers"). Read-only:
 * the server derives the list from the origin manager plus paid work, and the
 * payload carries no money.
 */
export interface ClientManagerRow {
  id: number
  first_name: string
  name: string
  photo: string
  speciality: string
  verified: boolean
  /** The platform fallback manager, when it is the one holding the request. */
  is_printy?: boolean
  /** origin | quote_request | locked | paid_job — never money-bearing. */
  sources: string[]
  paid_jobs: number
  last_paid_job_at: string | null
  /** Quote requests currently assigned to this manager. */
  quote_requests?: number
  last_quote_request_at?: string | null
}

export interface ClientManagersResponse {
  results: ClientManagerRow[]
  count: number
}
