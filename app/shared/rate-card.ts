/**
 * Printer price list helpers (batch 3 item 3: QA BUG-016, BUG-030 and the
 * "What a job will cost" live-recalculation bug).
 *
 * Root cause of "entering only the print price does not recalculate":
 * the page sent every paper row back exactly as the server resolved it,
 * including the resolved `single_print_base`, `double_print_base`,
 * `heavy_paper_surcharge` and the derived totals. The server's resolver
 * (services/pricing/rate_card_resolver.py `_legacy_override`) treats a row
 * value that differs from the preset AND from the new master price as a
 * per-row legacy override, so the old 20.00 / 40.00 stayed locked in and
 * a new master price of 15 changed nothing. We now send only the inputs a
 * row really owns (identity, paper cost, explicit `override_*`, active) and
 * let the server derive the rest from the master settings.
 */

/** Resolved/derived row fields the server computes; never send them back. */
export const RESOLVED_PAPER_FIELDS = [
  'single_print_base',
  'double_print_base',
  'heavy_paper_surcharge',
  'single_side_price',
  'double_side_price',
  'paper_cost',
  'surcharge_rate',
  'surcharge_applies',
  'total_one_side',
  'total_both_sides',
  'printing_alone_one_side',
  'printing_alone_both_sides',
  'manager_visible_single_total',
  'manager_visible_double_total',
  'formula_shop_visible',
  'capability_preview',
  'warnings',
  'sample_job_previews',
  'double_sided_available',
  'surcharge_threshold_gsm',
] as const

const PAPER_INPUT_FIELDS = [
  'key',
  'id',
  'label',
  'paper_name',
  'gsm',
  'paper_type',
  'category',
  'size',
  'paper_base_price',
  'override_single_print',
  'override_double_print',
  'override_surcharge',
  'supports_double_side',
  'is_sticker_stock',
  'active',
] as const

const FINISHING_INPUT_FIELDS = [
  'key',
  'id',
  'label',
  'name',
  'pricing_mode',
  'unit',
  'price',
  'minimum_charge',
  'override_rate',
  'override_minimum',
  'active',
] as const

type Row = Record<string, unknown>

function pick(row: Row, fields: readonly string[]): Row {
  const out: Row = {}
  for (const field of fields) {
    if (row[field] !== undefined) out[field] = row[field]
  }
  return out
}

/** Only the inputs a paper row owns; the server re-derives every price. */
export function paperRowInput(row: Row): Row {
  return pick(row, PAPER_INPUT_FIELDS)
}

/** Only the inputs a finishing row owns. */
export function finishingRowInput(row: Row): Row {
  return pick(row, FINISHING_INPUT_FIELDS)
}

/* ── strict money parsing (QA BUG-030) ──────────────────────────────────── */

export interface ParsedPrice {
  /** Canonical decimal string ("15", "15.5"), or '' when empty/invalid. */
  value: string
  error: string
}

const MONEY = /^\d{1,9}(\.\d{1,2})?$/

/**
 * "15", "15.5", "1,500" are fine. "1e3", "abc", "-5", "1.234" are rejected
 * with a sentence instead of silently becoming 1000, 0 or a negative total.
 */
export function parsePrice(raw: unknown, options: { required?: boolean, label?: string } = {}): ParsedPrice {
  const label = options.label || 'This price'
  const text = String(raw ?? '').trim().replace(/,/g, '')
  if (!text) return { value: '', error: options.required ? `${label} is required.` : '' }
  if (text.startsWith('-')) return { value: '', error: `${label} cannot be negative.` }
  if (!MONEY.test(text)) return { value: '', error: `${label} must be a number like 15 or 15.50.` }
  const value = String(Number(text))
  return { value, error: '' }
}

export interface MasterInput {
  single_print?: unknown
  double_print?: unknown
  surcharge?: unknown
  [key: string]: unknown
}

export interface PriceErrors {
  single_print?: string
  double_print?: string
  surcharge?: string
  finishing: Record<string, string>
}

export function priceErrors(master: MasterInput, finishings: Row[]): PriceErrors {
  const errors: PriceErrors = { finishing: {} }
  const single = parsePrice(master.single_print, { required: true, label: 'The one-side price' })
  if (single.error) errors.single_print = single.error
  else if (!(Number(single.value) > 0)) errors.single_print = 'The one-side price must be more than 0.'
  const double = parsePrice(master.double_print, { label: 'The both-sides price' })
  if (double.error) errors.double_print = double.error
  const surcharge = parsePrice(master.surcharge, { label: 'The thick paper extra' })
  if (surcharge.error) errors.surcharge = surcharge.error
  for (const row of finishings) {
    if (!row.active) continue
    const parsed = parsePrice(row.price, { label: `${String(row.label || row.name || 'This finishing')} price` })
    if (parsed.error) errors.finishing[String(row.key)] = parsed.error
  }
  return errors
}

export function hasPriceErrors(errors: PriceErrors): boolean {
  return Boolean(errors.single_print || errors.double_print || errors.surcharge || Object.keys(errors.finishing).length)
}

/** Master settings with clean decimal strings (null for an empty both-sides price). */
export function masterInput(master: MasterInput): Record<string, unknown> {
  const single = parsePrice(master.single_print).value
  const double = parsePrice(master.double_print).value
  const surcharge = parsePrice(master.surcharge).value
  return {
    ...master,
    single_print: single,
    double_print: double || null,
    surcharge: surcharge || '0',
  }
}

/** Body for the AllowAny server preview: same inputs a save would send. */
export function previewBody(papers: Row[], finishings: Row[], master: MasterInput) {
  return {
    paper_rows: papers.map(paperRowInput),
    finishing_rows: finishings.map(row => ({ ...finishingRowInput(row), price: parsePrice(row.price).value || row.price })),
    master_settings: masterInput(master),
  }
}

/** Body for PATCH /shops/rate-card/setup/. */
export function saveBody(papers: Row[], finishings: Row[], master: MasterInput, shopDetails: Row, turnaroundHours: number | null, version: string) {
  return {
    ...previewBody(papers, finishings, master),
    shop_details: {
      ...shopDetails,
      standard_turnaround_hours: turnaroundHours ? String(turnaroundHours) : '',
    },
    expected_version: version,
  }
}

export const RATE_CARD_VERSION_CONFLICT = 'rate_card_version_conflict'
