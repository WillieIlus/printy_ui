<script setup lang="ts">
import { computed } from 'vue'
import { configProduct, optionLabel, optionValue } from '~/shared/calculator-config'
import { applyCalculatorTier, calculatorTierChoices, selectedCalculatorTier } from '~/constants/design/calculator-tiers'
import { useCalculatorStore } from '~/stores/calculator'
import DesignChip from '~/components/design/Chip.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'

const store = useCalculatorStore()
const product = computed(() => store.spec ? configProduct(store.config, store.spec.product_type) : null)
const products = computed(() => store.config?.products ?? [])
const sizes = computed(() => product.value?.sizes ?? product.value?.size_options ?? [])
const tiers = computed(() => calculatorTierChoices(product.value, store.config))
const activeTier = computed(() => selectedCalculatorTier(tiers.value, store.spec))
const sides = computed(() => {
  const field = product.value?.fields.find(field => field.key === 'print_sides')
  if (field?.options?.length) return field.options
  return store.config?.print_sides ?? []
})
const lamination = computed(() => product.value?.fields.find(field => field.key === 'lamination')?.options ?? [])
const hasCorners = computed(() => Boolean(product.value?.fields.find(field => field.key === 'corner_rounding')))

function patch(update: Record<string, unknown>) {
  if (!store.spec) return
  store.setSpec({ ...store.spec, ...update })
}

function chooseProduct(key: string) {
  store.setProduct(key)
}

function chooseTier(id: string) {
  const choice = tiers.value.find(tier => tier.id === id)
  if (!choice || !store.spec) return
  store.setSpec(applyCalculatorTier(store.spec, choice))
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <div v-if="!products.length" class="rounded-xl border border-dashed border-line-strong bg-card/60 p-5 text-sm text-ink-2">
      The live calculator is loading its product list…
    </div>
    <template v-else>
      <div>
        <DesignSectionLabel class="mb-2">Product</DesignSectionLabel>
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
          <DesignChip v-for="value in [100, 300, 500, 1000]" :key="value" :selected="Number(store.spec?.quantity) === value" @click="patch({ quantity: value })">
            {{ value.toLocaleString('en-KE') }}
          </DesignChip>
          <input
            type="number"
            min="1"
            :value="store.spec?.quantity ?? 1"
            aria-label="Custom quantity"
            class="h-10 w-28 rounded-full border border-line bg-card px-4 text-sm outline-none focus:border-role"
            @input="patch({ quantity: Math.max(1, Number(($event.target as HTMLInputElement).value) || 1) })"
          >
        </div>
      </div>

      <div v-if="tiers.length">
        <DesignSectionLabel class="mb-2">Paper</DesignSectionLabel>
        <div class="flex flex-wrap gap-2">
          <DesignChip v-for="tier in tiers" :key="tier.id" :selected="activeTier?.id === tier.id" @click="chooseTier(tier.id)">
            {{ tier.label }}
          </DesignChip>
        </div>
        <p v-if="activeTier" class="mt-2 text-xs text-ink-2">{{ activeTier.hint }}</p>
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
        <DesignSectionLabel class="mb-2">Finish</DesignSectionLabel>
        <div class="flex flex-wrap gap-2">
          <DesignChip
            v-for="option in lamination"
            :key="optionValue(option)"
            :selected="store.spec?.lamination === optionValue(option)"
            @click="patch({ lamination: optionValue(option) })"
          >
            {{ optionLabel(option) }}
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
