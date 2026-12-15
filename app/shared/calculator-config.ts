/**
 * Types mirroring the backend `GET /calculator/config/` serializer
 * (printy_api.workflow_serializers.CalculatorConfigSerializer).
 *
 * The backend config is the single source of truth for the buyer calculator:
 * which products exist, what fields each product exposes, which sizes, paper
 * categories, print sides, color modes and finishings are selectable, and what
 * the default values are. The UI never hard-codes any of this.
 */

import { safeTrim } from '~/shared/text'

export interface CalculatorSizeOption {
  value: string
  label: string
  width_mm: number
  height_mm: number
}

/** Select options are heterogeneous across products (sizes, categories, enums). */
export interface CalculatorFieldOption {
  value?: string | number
  key?: string
  label?: string
  display_name?: string
  description?: string | null
  help_text?: string | null
  gsm?: number
  recommended?: boolean
  [additional: string]: unknown
}

export interface CalculatorConfigField {
  key: string
  label: string
  type: 'number' | 'select' | 'boolean'
  required: boolean
  help_text?: string | null
  options?: CalculatorFieldOption[] | null
}

export interface CalculatorProductConfig {
  key: string
  label: string
  required_fields: string[]
  optional_fields: string[]
  defaults: Record<string, unknown>
  allowed_paper_categories?: string[] | null
  allowed_cover_categories?: string[] | null
  allowed_insert_categories?: string[] | null
  allowed_finishings?: string[] | null
  allowed_print_sides?: string[] | null
  allow_custom_size: boolean
  allow_custom_paper_request: boolean
  sizes?: CalculatorSizeOption[] | null
  size_options?: CalculatorSizeOption[] | null
  fields: CalculatorConfigField[]
  color_mode_options?: CalculatorFieldOption[] | null
  /** Server capability: false when no active printer can price this product. */
  available?: boolean
  muted?: boolean
  unavailable_reason?: string
}

export interface CalculatorSpeedTierConfig {
  key: string
  label: string
  multiplier: string | number
  surcharge_percent?: number | null
  turnaround_hours?: number | null
}

export interface CalculatorConfig {
  products: CalculatorProductConfig[]
  paper_categories: CalculatorFieldOption[]
  finishings: Array<{ key: string; label: string; slug: string; category: string; help_text?: string }>
  sizes: Record<string, CalculatorSizeOption[]>
  print_sides: CalculatorFieldOption[]
  color_modes: CalculatorFieldOption[]
  /** Server-owned speed labels/multipliers; used until the first preview loads. */
  speed_tiers?: CalculatorSpeedTierConfig[]
  preview_endpoint?: string
}

/** Normalized select option ready for the UI (value + label + metadata). */
export interface NormalizedOption {
  value: string
  label: string
  sub?: string
  meta: CalculatorFieldOption
}

/** A field option's payload key — `value` for enums, `key` as a fallback. */
export function optionValue(option: CalculatorFieldOption): string {
  if (option.value !== undefined && option.value !== null) {
    return String(option.value)
  }
  if (option.key !== undefined && option.key !== null) {
    return String(option.key)
  }
  return ''
}

export function optionLabel(option: CalculatorFieldOption): string {
  return safeTrim(option.label ?? option.display_name) || optionValue(option)
}

export function configProduct(config: CalculatorConfig | null, productKey: string | undefined | null): CalculatorProductConfig | null {
  // A config that arrived without products (an error payload, an older server) is
  // treated exactly like no config: the calculator shows its empty state instead of
  // throwing while it reads the product list.
  return config?.products?.find((p) => p.key === productKey) ?? null
}

export function configProductFirst(config: CalculatorConfig | null): CalculatorProductConfig | null {
  return config?.products?.[0] ?? null
}

/**
 * Batch 4 (BUG-008 follow-up): a product key such as "business_card" is never
 * shown raw. The calculator config label wins; otherwise the key is turned
 * into words ("Business cards").
 */
export function humanProductLabel(productKey: string | undefined | null): string {
  const key = String(productKey ?? '').trim()
  if (!key) return 'Print job'
  if (!/[_-]/.test(key) && /[A-Z ]/.test(key)) return key
  const words = key.replace(/[_-]+/g, ' ').trim().toLowerCase()
  const plural = /(s|ing|wear|work)$/.test(words) ? words : `${words}s`
  return plural.charAt(0).toUpperCase() + plural.slice(1)
}

export function configProductLabel(config: CalculatorConfig | null, productKey: string | undefined | null): string {
  return configProduct(config, productKey)?.label ?? humanProductLabel(productKey)
}

export function configProductField(product: CalculatorProductConfig | null, fieldKey: string): CalculatorConfigField | null {
  return product?.fields.find((f) => f.key === fieldKey) ?? null
}

export function formatSizeMm(widthMm: number | undefined | null, heightMm: number | undefined | null): string {
  if (!widthMm || !heightMm) {
    return ''
  }
  return `${widthMm} x ${heightMm} mm`
}

/** Human-facing microcopy for a selectable size (mirrors the old rate-card helper). */
export function sizeSupportCopy(size: CalculatorSizeOption): string | undefined {
  const raw = String(size.value ?? '').toLowerCase()
  if (raw.includes('90x55')) {
    return 'Standard card'
  }
  if (raw.includes('85x55')) {
    return 'Euro card'
  }
  const w = Number(size.width_mm)
  const h = Number(size.height_mm)
  if (raw.includes('square') || (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0 && w === h)) {
    return 'Square format'
  }
  return undefined
}

/** Ink-coverage microcopy for a color mode (mirrors the old helper). */
export function colorModeCopy(option: CalculatorFieldOption): string | undefined {
  const value = String(option.value ?? option.key ?? '').toUpperCase()
  if (value.includes('BW') || value.includes('BLACK')) {
    return 'Lower ink coverage'
  }
  if (value.includes('COVER_COLOR')) {
    return 'Mixed inside pages'
  }
  return undefined
}

/** Support line for product cards: how many sizes are configured. */
export function productSupportCopy(product: CalculatorProductConfig): string {
  const sizes = product.size_options && product.size_options.length > 0 ? product.size_options : (product.sizes ?? [])
  if (sizes.length > 0) {
    return `${sizes.length} configured size${sizes.length === 1 ? '' : 's'}`
  }
  return 'Live product'
}

/**
 * The options a select field offers, resolved from every source the backend
 * exposes (field options, product size presets, and the config-level
 * print-sides/color-mode lists), normalized to `{ value, label, sub, meta }`.
 */
export function selectFieldOptions(
  product: CalculatorProductConfig | null,
  field: CalculatorConfigField | null,
  config: CalculatorConfig | null,
): NormalizedOption[] {
  if (!product || !field) {
    return []
  }
  if (field.options && field.options.length > 0) {
    return field.options.map((o) => {
      const value = optionValue(o)
      let sub: string | undefined
      if (typeof o.width_mm === 'number' && typeof o.height_mm === 'number') {
        sub = formatSizeMm(o.width_mm, o.height_mm)
      } else if (typeof o.gsm === 'number') {
        sub = `${o.gsm}gsm`
      }
      return { value, label: optionLabel(o), sub, meta: o }
    })
  }

  if (field.key === 'finished_size') {
    const sizes = product.sizes && product.sizes.length > 0
      ? product.sizes
      : (config?.sizes[product.key] ?? [])
    return sizes.map((s) => ({
      value: s.value,
      label: s.label,
      sub: sizeSupportCopy(s) ?? formatSizeMm(s.width_mm, s.height_mm),
      meta: s as unknown as CalculatorFieldOption,
    }))
  }

  if (field.key === 'color_mode') {
    const source = product.color_mode_options && product.color_mode_options.length > 0
      ? product.color_mode_options
      : (config?.color_modes ?? [])
    return source.map((o) => ({ value: optionValue(o), label: optionLabel(o), sub: colorModeCopy(o), meta: o }))
  }

  if (field.key === 'print_sides') {
    if (product.allowed_print_sides && product.allowed_print_sides.length > 0) {
      return product.allowed_print_sides.map((value) => ({
        value,
        label: value === 'DUPLEX' ? 'Double sided' : 'Single sided',
        meta: { value } as CalculatorFieldOption,
      }))
    }
    return (config?.print_sides ?? []).map((o) => ({ value: optionValue(o), label: optionLabel(o), meta: o }))
  }

  return []
}

/** Fields the UI should actually render for a product (drops empty selects). */
export function visibleFields(product: CalculatorProductConfig | null, config: CalculatorConfig | null): CalculatorConfigField[] {
  if (!product) {
    return []
  }
  return product.fields.filter((field) => {
    if (field.type !== 'select') {
      return true
    }
    return selectFieldOptions(product, field, config).length > 0
  })
}

/**
 * Law 4.5 — the public landing calculator is deliberately narrow. Large Format
 * and Booklets are temporarily hidden for 90 days because they have no usable
 * public price flow: Large Format has no instant price and Booklets lacks page
 * count/binding. Remove a key to resume it across all new-quote calculators.
 * Existing quotes remain available.
 */
export const PUBLIC_CALCULATOR_HIDDEN_PRODUCTS = ['booklet', 'large_format'] as const

export const PUBLIC_CALCULATOR_PRODUCT_KEYS = ['business_card', 'flyer', 'sticker', 'letterhead'] as const

export const PUBLIC_CALCULATOR_PRODUCT_LABELS: Record<string, string> = {
  booklet: 'Brochures',
}

/** The only finishing controls the public calculator may show. */
export const PUBLIC_CALCULATOR_FINISHING_KEYS = [
  'lamination',
  'folding',
  'binding_type',
  'cover_lamination',
  'corner_rounding',
] as const

/**
 * Finishing fields the production (manager/printer) calculator exposes.
 * Buyers keep the limited public list above; this adds the industrial finishing
 * controls a production desk needs to price a real job.
 */
export const PRODUCTION_FINISHING_FIELD_KEYS = [
  ...PUBLIC_CALCULATOR_FINISHING_KEYS,
  'cutting',
  'stitching',
] as const

/**
 * Known finishing-style field keys. Anything in this set that is not in
 * `PUBLIC_CALCULATOR_FINISHING_KEYS` is industrial finishing (spot UV, foiling,
 * die-cutting, stitching…) and must never leak into the public calculator.
 */
export const KNOWN_FINISHING_FIELD_KEYS = [
  ...PUBLIC_CALCULATOR_FINISHING_KEYS,
  'stitching',
  'cutting',
  'binding',
  'spot_uv',
  'uv_varnish',
  'foiling',
  'foil',
  'embossing',
  'debossing',
  'die_cut',
  'creasing',
  'perforation',
  'drilling',
] as const

export function isPublicCalculatorProduct(productKey: string): boolean {
  return !(PUBLIC_CALCULATOR_HIDDEN_PRODUCTS as readonly string[]).includes(productKey)
}

/**
 * A product is offered in the calculator only when it is not paused AND the
 * server says at least one printer can price it. The server sets available /
 * muted per product in /calculator/config/; older payloads without those fields
 * stay available.
 */
export function isCalculatorProductAvailable(
  product: Pick<CalculatorProductConfig, 'key' | 'available' | 'muted'>,
): boolean {
  return isPublicCalculatorProduct(product.key) && product.available !== false && product.muted !== true
}

/** True when a field is finishing that the public calculator must hide. */
export function isRestrictedPublicFinishingField(fieldKey: string): boolean {
  const known = KNOWN_FINISHING_FIELD_KEYS as readonly string[]
  const allowed = PUBLIC_CALCULATOR_FINISHING_KEYS as readonly string[]
  return known.includes(fieldKey) && !allowed.includes(fieldKey)
}

/** Drop industrial finishing fields while keeping every non-finishing field. */
export function publicCalculatorFields(fields: CalculatorConfigField[]): CalculatorConfigField[] {
  return fields.filter((field) => !isRestrictedPublicFinishingField(field.key))
}