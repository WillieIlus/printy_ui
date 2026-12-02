/**
 * Printer onboarding phases — shared by the stepper, the shop page and the
 * price-list wizard so every surface agrees on what "done" means.
 *
 * Derived from the backend's shop setup-status payload
 * (`/api/shops/<slug>/setup-status/` → `setup_status.steps`), which reports
 * five granular steps (machine, paper, printing_rate, standard_turnaround,
 * confirm). The UI collapses them into three plain phases a new printer can
 * follow: shop → prices → live.
 */

export interface PrinterSetupStep {
  code: string
  title?: string
  hint?: string
  done?: boolean
  route?: string
}

export interface PrinterSetupStatus {
  is_confirmed?: boolean
  is_ready_to_confirm?: boolean
  completed_steps?: number
  total_steps?: number
  next_step?: PrinterSetupStep | null
  steps?: PrinterSetupStep[]
  missing_steps?: PrinterSetupStep[]
}

export type OnboardingPhaseKey = 'shop' | 'prices' | 'live'

export interface OnboardingPhase {
  key: OnboardingPhaseKey
  label: string
  hint: string
  done: boolean
  href: string
}

/**
 * Where each backend step sends you. `paper` deliberately points at the
 * price-list wizard: papers only get a selling price there, even though the
 * backend's generic route says /app/printer/shop.
 */
const STEP_ROUTES: Record<string, string> = {
  machine: '/app/printer/shop',
  paper: '/app/printer/rates',
  printing_rate: '/app/printer/rates',
  standard_turnaround: '/app/printer/rates#shop-profile',
  confirm: '/app/printer/rates',
}

/** Route for a setup-status step, normalised for this frontend. */
export function stepRoute(step: PrinterSetupStep): string {
  return STEP_ROUTES[step.code] || step.route || '/app/printer/rates'
}

/**
 * Collapse the five backend steps into three onboarding phases.
 * `hasShop=false` (or a missing status) keeps everything pending.
 */
export function deriveOnboardingPhases(
  status: PrinterSetupStatus | null | undefined,
  hasShop: boolean,
): OnboardingPhase[] {
  const steps = status?.steps ?? []
  const stepDone = (code: string) => Boolean(steps.find((step) => step.code === code)?.done)

  const shopDone = hasShop && (steps.length ? stepDone('machine') : true)
  const pricesDone = hasShop
    && steps.length > 0
    && stepDone('paper')
    && stepDone('printing_rate')
    && stepDone('standard_turnaround')
  const liveDone = Boolean(status?.is_confirmed)

  return [
    {
      key: 'shop',
      label: 'Your shop',
      hint: 'Name, area & machines',
      done: shopDone,
      href: '/app/printer/shop',
    },
    {
      key: 'prices',
      label: 'Your prices',
      hint: 'Papers, print & finishing',
      done: pricesDone,
      href: '/app/printer/rates',
    },
    {
      key: 'live',
      label: 'Go live',
      hint: 'Confirm & get found',
      done: liveDone,
      href: '/app/printer/rates',
    },
  ]
}

/** Key of the first phase that is not done yet (all done → 'live'). */
export function activePhaseKey(phases: OnboardingPhase[]): OnboardingPhaseKey {
  return phases.find((phase) => !phase.done)?.key ?? 'live'
}
