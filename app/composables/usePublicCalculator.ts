import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { buildPublicPreviewPayload, type CalculatorSpec } from '~/shared/calculator-spec'
import { configProduct, optionLabel, optionValue, type CalculatorProductConfig } from '~/shared/calculator-config'
import {
  applyCalculatorTier,
  calculatorTierChoices,
  selectedCalculatorTier,
} from '~/constants/design/calculator-tiers'
import { useCalculatorStore } from '~/stores/calculator'

/**
 * Public calculator wiring for the prototype home page.
 * The backend calculator config and preview remain the only source of pricing
 * and selectable options. Nothing here invents a product, price or turnaround.
 */
export function usePublicCalculator() {
  const store = useCalculatorStore()
  const ready = ref(false)
  let refreshTimer: ReturnType<typeof setTimeout> | null = null

  const products = computed<CalculatorProductConfig[]>(() => store.selectableProducts)
  const product = computed<CalculatorProductConfig | null>(() =>
    store.spec ? configProduct(store.config, store.spec.product_type) : null,
  )
  const sizes = computed(() => product.value?.sizes ?? product.value?.size_options ?? [])
  const tiers = computed(() => calculatorTierChoices(product.value, store.config))
  const activeTier = computed(() => selectedCalculatorTier(tiers.value, store.spec))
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
      store.restoreSelection()
      await store.refreshPreview()
    } catch {
      // The store exposes the user-facing error.
    } finally {
      ready.value = true
    }
  }

  function setProduct(key: string) {
    if (!products.value.some(p => p.key === key)) return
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
    payload,
    loading,
    error,
    setProduct,
    patchSpec,
    chooseTier,
    chooseSpeed,
    optionLabel,
    optionValue,
  }
}
