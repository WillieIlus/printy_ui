<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { configProduct, optionLabel, optionValue } from '~/shared/calculator-config'
import type { CalculatorFieldOption } from '~/shared/calculator-config'
import { applyCalculatorTier, calculatorTierChoices, selectedCalculatorTier } from '~/constants/design/calculator-tiers'
import { useCalculatorStore } from '~/stores/calculator'
import DesignChip from '~/components/design/Chip.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import { checkQuantityInput, MAX_CALCULATOR_QUANTITY } from '~/shared/quantity'

const store = useCalculatorStore()
const product = computed(() => store.spec ? configProduct(store.config, store.spec.product_type) : null)
const products = computed(() => store.selectableProducts)
const sizes = computed(() => product.value?.sizes ?? product.value?.size_options ?? [])
const tiers = computed(() => calculatorTierChoices(product.value, store.config))
const activeTier = computed(() => selectedCalculatorTier(tiers.value, store.spec))
const sides = computed(() => {
  const field = product.value?.fields.find(field => field.key === 'print_sides')
  if (field?.options?.length) return field.options
  return store.config?.print_sides ?? []
})
const lamination = computed(() => product.value?.fields.find(field => field.key === 'lamination')?.options ?? [])
const paperField = computed(() => product.value?.fields.find(field => field.key === 'requested_paper_category'))
const paperOptions = computed(() => {
  const fieldOptions = paperField.value?.options ?? []
  if (fieldOptions.length) return fieldOptions.map(option => ({ value: optionValue(option), label: optionLabel(option) }))
  return (product.value?.allowed_paper_categories ?? []).map(value => ({
    value,
    label: value.replace(/[-_]+/g, ' ').replace(/\b\w/g, char => char.toUpperCase()),
  }))
})
const selectedPaper = computed(() => String((store.spec as unknown as Record<string, unknown> | null)?.requested_paper_category ?? ''))
const hasCorners = computed(() => Boolean(product.value?.fields.find(field => field.key === 'corner_rounding')))
const laminationHeading = computed(() => ['business_card', 'booklet'].includes(product.value?.key || '') ? 'Cover finish' : 'Finish')

function laminationLabel(option: CalculatorFieldOption) {
  const value = optionValue(option)
  if (value === 'gloss-lamination') return 'Shiny'
  if (value === 'matt-lamination') return 'Matte (not shiny)'
  if (value === 'none') return 'None'
  return optionLabel(option)
}

function patch(update: Record<string, unknown>) {
  if (!store.spec) return
  store.setSpec({ ...store.spec, ...update })
}

// The quantity box keeps its own text so it can be empty while the buyer
// types. Before, every keystroke was clamped to >= 1, so clearing the box
// snapped it to "1" and typing 250 produced 1250 (QA BUG-011).
const quantityText = ref(store.spec?.quantity != null ? String(store.spec.quantity) : '')
const quantityFocused = ref(false)
const retrying = ref(false)

watch(() => store.spec?.quantity, (value) => {
  // Chips, restores and product changes update the box, but never while the
  // buyer is typing in it.
  if (quantityFocused.value) return
  quantityText.value = value != null ? String(value) : ''
})

function onQuantityInput(event: Event) {
  quantityText.value = (event.target as HTMLInputElement).value
  const check = checkQuantityInput(quantityText.value)
  if (check.ok) {
    store.setQuantityError('')
    if (Number(store.spec?.quantity) !== check.value) patch({ quantity: check.value })
    return
  }
  // Empty is a normal state mid-edit: no error yet, no snapping, no request.
  store.setQuantityError(check.reason === 'empty' ? '' : check.message)
}

function onQuantityBlur() {
  quantityFocused.value = false
  const check = checkQuantityInput(quantityText.value)
  if (check.ok) return
  if (check.reason === 'empty' && store.spec?.quantity) {
    // Left empty: go back to the last quantity that was priced.
    quantityText.value = String(store.spec.quantity)
    store.setQuantityError('')
    return
  }
  store.setQuantityError(check.message)
}

function chooseQuantity(value: number) {
  quantityText.value = String(value)
  store.setQuantityError('')
  patch({ quantity: value })
}

async function retryConfig() {
  retrying.value = true
  try {
    await store.reloadConfig()
  } catch {
    // configError / previewError carry the message.
  } finally {
    retrying.value = false
  }
}

function chooseProduct(key: string) {
  store.setProduct(key)
}

function chooseTier(id: string) {
  const choice = tiers.value.find(tier => tier.id === id)
  if (!choice || !store.spec) return
  store.setSpec(applyCalculatorTier(store.spec, choice))
  store.setPaperError('')
}

function choosePaper(value: string) {
  patch({ requested_paper_category: value })
  store.setPaperError('')
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <div v-if="!products.length && store.configStatus === 'error'" role="alert" class="rounded-xl border border-red/30 bg-red-soft p-5 text-sm text-red">
      <p class="font-semibold">{{ store.configError || 'We could not load the calculator right now.' }}</p>
      <p class="mt-1 text-ink-2">Check your connection and try again.</p>
      <button
        type="button"
        class="mt-3 h-9 rounded-full border border-red/40 bg-card px-4 text-[13px] font-semibold text-red hover:border-red disabled:opacity-60"
        :disabled="retrying"
        @click="retryConfig"
      >
        {{ retrying ? 'Retrying…' : 'Try again' }}
      </button>
    </div>
    <div v-else-if="!products.length" class="rounded-xl border border-dashed border-line-strong bg-card/60 p-5 text-sm text-ink-2">
      {{ store.configStatus === 'ready' ? 'No product can be priced right now. Check back shortly.' : 'The live calculator is loading its product list…' }}
    </div>
    <template v-else>
      <div>
        <DesignSectionLabel class="mb-2">Product</DesignSectionLabel>
        <p class="mb-2 text-xs text-ink-2">Estimated buyer prices. Your manager confirms the final quote.</p>
        <div class="flex flex-wrap gap-2">
          <DesignChip v-for="item in products" :key="item.key" :selected="store.spec?.product_type === item.key" @click="chooseProduct(item.key)">
            {{ item.label }}
          </DesignChip>
        </div>
      </div>

      <div v-if="sizes.length">
        <DesignSectionLabel class="mb-2">Size</DesignSectionLabel>
        <div class="flex flex-wrap gap-2">
          <DesignChip
            v-for="size in sizes"
            :key="size.value"
            :selected="store.spec?.finished_size === size.value"
            @click="patch({ finished_size: size.value, width_mm: size.width_mm, height_mm: size.height_mm })"
          >
            {{ size.label }}
          </DesignChip>
        </div>
      </div>

      <div>
        <DesignSectionLabel class="mb-2">Quantity</DesignSectionLabel>
        <div class="flex flex-wrap items-center gap-2">
          <DesignChip v-for="value in [100, 300, 500, 1000]" :key="value" :selected="!store.quantityError && Number(store.spec?.quantity) === value" @click="chooseQuantity(value)">
            {{ value.toLocaleString('en-KE') }}
          </DesignChip>
          <input
            type="number"
            min="1"
            :max="MAX_CALCULATOR_QUANTITY"
            step="1"
            inputmode="numeric"
            :value="quantityText"
            aria-label="Custom quantity"
            :aria-invalid="store.quantityError ? 'true' : 'false'"
            aria-describedby="calculator-quantity-error"
            class="h-10 w-28 rounded-full border bg-card px-4 text-sm outline-none focus:border-role"
            :class="store.quantityError ? 'border-red' : 'border-line'"
            @focus="quantityFocused = true"
            @input="onQuantityInput"
            @blur="onQuantityBlur"
          >
        </div>
        <p v-if="store.quantityError" id="calculator-quantity-error" role="alert" class="mt-2 text-xs font-semibold text-red">{{ store.quantityError }}</p>
      </div>

      <div v-if="tiers.length">
        <DesignSectionLabel class="mb-2">Paper</DesignSectionLabel>
        <div class="flex flex-wrap gap-2">
          <DesignChip v-for="tier in tiers" :key="tier.id" :aria-label="`Paper: ${tier.label}`" :data-paper="tier.id" :selected="activeTier?.id === tier.id" @click="chooseTier(tier.id)">
            {{ tier.label }}
          </DesignChip>
        </div>
        <p v-if="activeTier" class="mt-2 text-xs text-ink-2">{{ activeTier.hint }}</p>
        <p v-if="store.paperError" class="mt-2 text-xs font-semibold text-red" role="alert">{{ store.paperError }}</p>
      </div>
      <div v-else-if="paperOptions.length">
        <DesignSectionLabel class="mb-2">Paper</DesignSectionLabel>
        <div class="flex flex-wrap gap-2">
          <DesignChip
            v-for="option in paperOptions"
            :key="option.value"
            :aria-label="`Paper: ${option.label}`"
            :selected="selectedPaper === option.value"
            @click="choosePaper(option.value)"
          >
            {{ option.label }}
          </DesignChip>
        </div>
        <p v-if="store.paperError" class="mt-2 text-xs font-semibold text-red" role="alert">{{ store.paperError }}</p>
      </div>

      <div v-if="sides.length">
        <DesignSectionLabel class="mb-2">Sides</DesignSectionLabel>
        <div class="flex flex-wrap gap-2">
          <DesignChip
            v-for="option in sides"
            :key="optionValue(option)"
            :selected="store.spec?.print_sides === optionValue(option)"
            @click="patch({ print_sides: optionValue(option) })"
          >
            {{ optionLabel(option) }}
          </DesignChip>
        </div>
      </div>

      <div v-if="lamination.length">
        <DesignSectionLabel class="mb-2">{{ laminationHeading }}</DesignSectionLabel>
        <div class="flex flex-wrap gap-2">
          <DesignChip
            v-for="option in lamination"
            :key="optionValue(option)"
            :selected="store.spec?.lamination === optionValue(option)"
            @click="patch({ lamination: optionValue(option) })"
          >
            {{ laminationLabel(option) }}
          </DesignChip>
        </div>
      </div>

      <div v-if="hasCorners">
        <DesignSectionLabel class="mb-2">Corners</DesignSectionLabel>
        <div class="flex flex-wrap gap-2">
          <DesignChip :selected="store.spec?.corner_rounding !== true" @click="patch({ corner_rounding: false })">Square</DesignChip>
          <DesignChip :selected="store.spec?.corner_rounding === true" @click="patch({ corner_rounding: true })">Round</DesignChip>
        </div>
      </div>
    </template>
  </div>
</template>
