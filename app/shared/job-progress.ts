/**
 * Shared, display-only helpers for job progress (batch 3).
 *
 * Nothing here decides a stage, a section or an order on its own: the server
 * sends `section`, `needs_attention`, `muted`, stage states and timestamps
 * (law 7.5 / 7.6 / 7.12). These helpers only format what was recorded and
 * keep the server's order stable when two server lists are merged.
 */
import { BUYER_STAGES } from '~/constants/buyer-stages'

/* ── time taken ─────────────────────────────────────────────────────────── */

/** "0 min", "45 min", "3 h 5 min", "2 d 4 h". Empty for null/invalid input. */
export function formatMinutes(value: unknown): string {
  if (value === null || value === undefined || value === '') return ''
  const minutes = Math.round(Number(value))
  if (!Number.isFinite(minutes) || minutes < 0) return ''
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours < 24) return rest ? `${hours} h ${rest} min` : `${hours} h`
  const days = Math.floor(hours / 24)
  const hourRest = hours % 24
  return hourRest ? `${days} d ${hourRest} h` : `${days} d`
}

function toTime(value: unknown): number | null {
  if (!value) return null
  const time = new Date(String(value)).getTime()
  return Number.isNaN(time) ? null : time
}

/** Whole minutes between two recorded timestamps, or null if either is missing. */
export function minutesBetween(start: unknown, end: unknown): number | null {
  const from = toTime(start)
  const to = toTime(end)
  if (from === null || to === null || to < from) return null
  return Math.floor((to - from) / 60000)
}

/**
 * A determinate percentage for a running job: the time already spent against
 * the time spent plus the time still remaining. Returns null when there is not
 * enough recorded time to draw an honest bar, so callers never fall back to a
 * guessed or indeterminate spinner.
 */
export function determinatePercent(startedMinutes: unknown, remainingMinutes: unknown): number | null {
  const started = readMinutes(startedMinutes)
  const remaining = readMinutes(remainingMinutes)
  if (started === null || remaining === null) return null
  const total = started + remaining
  if (total <= 0) return null
  return Math.max(0, Math.min(100, Math.round((started / total) * 100)))
}

function readMinutes(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const minutes = Number(value)
  return Number.isFinite(minutes) && minutes >= 0 ? minutes : null
}

/** Absolute local time for a recorded timestamp ("4 Dec, 10:40"). */
export function stampLabel(value: unknown): string {
  const time = toTime(value)
  if (time === null) return ''
  return new Date(time).toLocaleString('en-KE', { timeZone: 'Africa/Nairobi', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

/* ── 7-stage buyer timeline (law 7.12) ─────────────────────────────────── */

export interface BuyerStageInput {
  key: string
  label?: string | null
  status?: string | null
  started_at?: string | null
  completed_at?: string | null
}

export interface BuyerStageRow {
  key: string
  label: string
  status: 'done' | 'current' | 'upcoming'
  started_at: string | null
  completed_at: string | null
  /** completed_at − started_at for a finished stage; elapsed so far for the current one. */
  time_taken_minutes: number | null
}

export const BUYER_STAGE_KEYS = BUYER_STAGES.map(stage => stage.key)

/**
 * Always render the seven buyer stages in the agreed order, filling labels
 * from the API (falling back to the shared wording) and attaching the time
 * each stage took from the recorded timestamps. A completed job shows every
 * stage done.
 */
export function buyerStageRows(stages: BuyerStageInput[] | null | undefined, options: { now?: Date, completed?: boolean } = {}): BuyerStageRow[] {
  const byKey = new Map((stages ?? []).map(stage => [stage.key, stage]))
  const now = options.now ?? new Date()
  return BUYER_STAGES.map((definition) => {
    const source = byKey.get(definition.key)
    const raw = String(source?.status || '').toLowerCase()
    const status: BuyerStageRow['status'] = options.completed || raw === 'done'
      ? 'done'
      : raw === 'current' ? 'current' : 'upcoming'
    const started = source?.started_at ?? null
    const finished = source?.completed_at ?? null
    const taken = status === 'done'
      ? minutesBetween(started, finished)
      : status === 'current' ? minutesBetween(started, now.toISOString()) : null
    return {
      key: definition.key,
      label: source?.label || definition.label,
      status,
      started_at: started,
      completed_at: finished,
      time_taken_minutes: taken,
    }
  })
}

/** From the first recorded start to the last recorded finish (or now while running). */
export function buyerTotalMinutes(rows: BuyerStageRow[], now: Date = new Date()): number | null {
  const starts = rows.map(row => toTime(row.started_at)).filter((time): time is number => time !== null)
  if (!starts.length) return null
  const allDone = rows.every(row => row.status === 'done')
  const ends = rows.map(row => toTime(row.completed_at)).filter((time): time is number => time !== null)
  const end = allDone && ends.length ? Math.max(...ends) : now.getTime()
  const start = Math.min(...starts)
  return end >= start ? Math.floor((end - start) / 60000) : null
}

/* ── law 7.5 list sections ─────────────────────────────────────────────── */

export const JOB_SECTION_ORDER = ['new', 'paid', 'in_progress', 'finished', 'completed'] as const
export const JOB_SECTION_LABELS: Record<string, string> = {
  new: 'New',
  paid: 'Paid',
  in_progress: 'In progress',
  finished: 'Finished',
  completed: 'Completed and paid',
}

export interface SectionedRow {
  section?: string | null
  section_label?: string | null
  needs_attention?: boolean | null
  muted?: boolean | null
}

export function sectionRank(section: unknown): number {
  const index = (JOB_SECTION_ORDER as readonly string[]).indexOf(String(section ?? ''))
  return index === -1 ? JOB_SECTION_ORDER.length - 1.5 : index
}

/**
 * Stable sort by the law 7.5 section order. Rows keep the server's order
 * inside a section; a muted (finished) row always sinks below unmuted rows.
 */
export function orderBySection<T extends SectionedRow>(rows: readonly T[]): T[] {
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const mutedA = a.row.muted ? 1 : 0
      const mutedB = b.row.muted ? 1 : 0
      if (mutedA !== mutedB) return mutedA - mutedB
      const rank = sectionRank(a.row.section) - sectionRank(b.row.section)
      return rank !== 0 ? rank : a.index - b.index
    })
    .map(entry => entry.row)
}

export interface SectionGroup<T> {
  key: string
  label: string
  items: T[]
}

/** Groups rows by server section, in law 7.5 order, keeping server order within each. */
export function groupBySection<T extends SectionedRow>(rows: readonly T[]): SectionGroup<T>[] {
  const groups = new Map<string, SectionGroup<T>>()
  for (const key of JOB_SECTION_ORDER) groups.set(key, { key, label: JOB_SECTION_LABELS[key]!, items: [] })
  for (const row of orderBySection(rows)) {
    const key = String(row.section || '') || 'in_progress'
    if (!groups.has(key)) groups.set(key, { key, label: row.section_label || key, items: [] })
    const group = groups.get(key)!
    if (row.section_label) group.label = row.section_label
    group.items.push(row)
  }
  return [...groups.values()].sort((a, b) => sectionRank(a.key) - sectionRank(b.key))
}

/* ── job titles (QA BUG-027) ───────────────────────────────────────────── */

const BOILERPLATE = /print manager has done the pricing|review the price and delivery date/i

const PRODUCT_NAMES: Record<string, string> = {
  business_card: 'business cards',
  business_cards: 'business cards',
  flyer: 'flyers',
  flyers: 'flyers',
  poster: 'posters',
  brochure: 'brochures',
  booklet: 'booklets',
  sticker: 'stickers',
  label: 'labels',
  letterhead: 'letterheads',
  banner: 'banners',
}

export interface SpecSummaryLike {
  product_type?: string | null
  product_name?: string | null
  quantity?: number | string | null
  size_label?: string | null
  print_sides?: string | null
}

/** True when a server title is the quote note boilerplate, not a product name. */
export function isBoilerplateTitle(title: unknown): boolean {
  return BOILERPLATE.test(String(title ?? ''))
}

export function specTitle(spec: SpecSummaryLike | null | undefined): string {
  if (!spec) return ''
  const product = String(spec.product_name || '').trim()
    || PRODUCT_NAMES[String(spec.product_type || '').toLowerCase()]
    || String(spec.product_type || '').replace(/[_-]+/g, ' ').trim()
  if (!product) return ''
  const quantity = Number(spec.quantity)
  const count = Number.isFinite(quantity) && quantity > 0 ? `${quantity.toLocaleString('en-KE')} ` : ''
  const sides = String(spec.print_sides || '').toUpperCase() === 'DUPLEX' ? 'double-sided' : String(spec.print_sides || '').toUpperCase() === 'SIMPLEX' ? 'single-sided' : ''
  const extras = [spec.size_label, sides].filter(Boolean).join(', ')
  return `${count}${product}${extras ? ` · ${extras}` : ''}`
}

/**
 * The best human title for a job row: a real server title, else the spec,
 * else the fallback. Never the quote boilerplate.
 */
export function jobDisplayTitle(title: unknown, spec: SpecSummaryLike | null | undefined, fallback = 'Print job'): string {
  const text = String(title ?? '').trim()
  if (text && !isBoilerplateTitle(text)) return text
  return specTitle(spec) || fallback
}


/** True only when the server says the payout was actually released. */
export function payoutReleased(statusLabel: unknown): boolean {
  const label = String(statusLabel ?? '').trim().toLowerCase()
  if (!label) return false
  if (/not (yet )?paid|pending|held|on hold/.test(label)) return false
  return /released|paid out|paid/.test(label)
}
