import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { buildPublicPreviewPayload, type CalculatorSpec } from '~/shared/calculator-spec'
import { configProduct, isPublicCalculatorProduct, optionLabel, optionValue, type CalculatorProductConfig } from '~/shared/calculator-config'
import { speedPriceOptions, usuallyReadyText } from '~/shared/calculator-speed-pricing'
import {
  applyCalculatorTier,
  calculatorTierChoices,
  selectedCalculatorTier,
} from '~/constants/design/calculator-tiers'
import { useCalculatorStore } from '~/stores/calculator'
import { formatKShPerPiece, formatKShTotal } from '~/utils/money'

/**
 * Public calculator wiring for the prototype home page.
 * The backend calculator config and preview remain the only source of pricing
 * and selectable options. Nothing here invents a product, price or turnaround.
 */
export function usePublicCalculator() {
  const store = useCalculatorStore()
  const ready = ref(false)
  let refreshTimer: ReturnType<typeof setTimeout> | null = null

  const products = computed<CalculatorProductConfig[]>(() =>
    (store.config?.products ?? []).filter(item => isPublicCalculatorProduct(item.key)),
  )
  const product = computed<CalculatorProductConfig | null>(() =>
    store.spec ? configProduct(store.config, store.spec.product_type) : null,
  )
  const sizes = computed(() => product.value?.sizes ?? product.value?.size_options ?? [])
  const tiers = computed(() => calculatorTierChoices(product.value, store.config))
  const activeTier = computed(() => selectedCalculatorTier(tiers.value, store.spec))
  const selectedSpeed = computed(() => store.spec?.speed_tier ?? 'standard')
  const speeds = computed(() => speedPriceOptions(
    store.preview,
    store.previewSpec?.speed_tier ?? selectedSpeed.value,
    store.config?.speed_tiers ?? [],
  ))
  const selectedSpeedOption = computed(() =>
    speeds.value.find(option => option.key === selectedSpeed.value) ?? speeds.value[0] ?? null,
  )

  const median = computed(() => {
    const value = store.preview?.market_range?.median
    const numeric = value === null || value === undefined || value === '' ? Number.NaN : Number(value)
    return Number.isFinite(numeric) ? numeric : null
  })
  const priceText = computed(() => {
    if (median.value !== null) return formatKShTotal(median.value)
    return store.preview?.display_price_text ?? ''
  })
  const quantity = computed(() => Number(store.spec?.quantity) || 0)
  const perPieceText = computed(() => {
    if (median.value === null || quantity.value <= 1) return ''
    return `${formatKShPerPiece(median.value / quantity.value)} each`
  })
  const turnaroundText = computed(() => {
    const hours = selectedSpeedOption.value?.turnaroundHours
    return usuallyReadyText(hours)
  })
  const payload = computed(() => buildPublicPreviewPayload(store.spec))
  const loading = computed(() => store.previewStatus === 'loading' || store.configStatus === 'loading')
  const error = computed(() => store.previewError || store.configError)

  function queueRefresh() {
    if (refreshTimer) clearTimeout(refreshTimer)
    refreshTimer = setTimeout(() => {
      store.refreshPreview().catch(() => {})
    }, 250)
  }

  async function initialize() {
    if (ready.value) return
    try {
      await store.loadConfig()
      const restored = store.restore()
      const first = products.value[0]
      if (!restored || !products.value.some(p => p.key === restored.product_type)) {
        if (first) store.setProduct(first.key)
      }
      await store.refreshPreview()
    } catch {
      // The store exposes the user-facing error.
    } finally {
      ready.value = true
    }
  }

  function setProduct(key: string) {
    store.setProduct(key)
    queueRefresh()
  }

  function patchSpec(patch: Partial<CalculatorSpec>) {
    if (!store.spec) return
    store.setSpec({ ...store.spec, ...patch })
    queueRefresh()
  }

  function chooseTier(id: string) {
    const choice = tiers.value.find(tier => tier.id === id)
    if (!choice || !store.spec) return
    store.setSpec(applyCalculatorTier(store.spec, choice))
    queueRefresh()
  }

  function chooseSpeed(key: string) {
    patchSpec({
      speed_tier: key,
      ...(key === 'standard' ? { urgency_type: 'standard' } : {}),
    })
  }

  onMounted(initialize)
  watch(() => store.spec, () => {
    if (ready.value) queueRefresh()
  }, { deep: true })
  onBeforeUnmount(() => {
    if (refreshTimer) clearTimeout(refreshTimer)
  })

  return {
    store,
    ready,
    products,
    product,
    sizes,
    tiers,
    activeTier,
    speeds,
    selectedSpeed,
    selectedSpeedOption,
    priceText,
    perPieceText,
    turnaroundText,
    payload,
    loading,
    error,
    quantity,
    setProduct,
    patchSpec,
    chooseTier,
    chooseSpeed,
    optionLabel,
    optionValue,
  }
}
