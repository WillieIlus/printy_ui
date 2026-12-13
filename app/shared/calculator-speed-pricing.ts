import type { ServerCalculatorPreview } from '~/shared/types'
import { formatKShTotal } from '~/utils/money'

export const ESTIMATE_NOTE = 'estimate, not a guarantee'
export const PENDING_READY = 'Ready-by confirmed in your quote'

export function readyText(label?: string | null) {
  return label?.trim() || PENDING_READY
}

function finiteNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null
  }
  const numeric = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(numeric) ? numeric : null
}

/**
 * Buyer-facing speed names. The server label is authoritative, but the "+75%"
 * shorthand is hard to read; show the same server percentage as a sentence.
 */
export function speedTierLabel(label: string, surchargePercent?: number | null): string {
  const match = String(label || '').match(/\+\s*([\d.]+)\s*%/)
  const percent = finiteNumber(surchargePercent) ?? (match ? finiteNumber(match[1]) : null)
  if (percent === null || percent <= 0) return label
  const text = new Intl.NumberFormat('en-KE', { maximumFractionDigits: 1 }).format(percent)
  return `${text}% more than Standard`
}

export function speedPriceOptions(preview?: ServerCalculatorPreview | null) {
  return (preview?.speed_options ?? []).filter(option => option?.key && option.label).map(option => {
    const total = finiteNumber(option.total)
    return {
      key: option.key,
      label: speedTierLabel(option.label, option.surcharge_percent),
      text: total !== null && total > 0 ? formatKShTotal(total) : '',
      ready: readyText(option.ready_label),
    }
  })
}
