<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { BadgeCheck, Check, Upload } from 'lucide-vue-next'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import DesignCard from '~/components/design/Card.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import CalculatorFields from '~/components/calculator/CalculatorFields.vue'
import PricePanel from '~/components/calculator/PricePanel.vue'
import SpeedOptions from '~/components/calculator/SpeedOptions.vue'
import AuthField from '~/components/auth/Field.vue'
import { authInputClass } from '~/utils/design/auth'
import { getApiErrorMessage } from '~/shared/api'
import { useCalculatorStore } from '~/stores/calculator'
import { useIntakeStore } from '~/stores/intake'
import type { RecommendedPrintManager } from '~/shared/types'

definePageMeta({ layout: 'buyer', middleware: 'proto-role' })
useHead({ title: 'Get an instant price' })

const store = useCalculatorStore()
const intake = useIntakeStore()

const manager = ref<RecommendedPrintManager | null>(null)
const delivery = ref('')
const artwork = ref<File | null>(null)
const withManager = ref(false)
const error = ref('')
const busy = ref(false)
const created = ref<{ code: string; id: number | null; manager: string } | null>(null)

const canSubmit = computed(() => Boolean(store.spec) && Number(store.spec?.quantity) > 0 && delivery.value.trim().length > 0 && !busy.value)

let refreshTimer: ReturnType<typeof setTimeout> | null = null
function queueRefresh() {
  if (refreshTimer) clearTimeout(refreshTimer)
  refreshTimer = setTimeout(() => { store.refreshPreview().catch(() => {}) }, 250)
}

watch(() => store.spec, () => { if (store.configStatus === 'ready') queueRefresh() }, { deep: true })

async function loadManagers() {
  if (!store.spec?.product_type) return
  await intake.fetchRecommendedManagers({
    product_type: store.spec.product_type,
    quantity: store.spec.quantity,
  }).catch(() => {})
}

watch(() => [store.spec?.product_type, store.spec?.quantity], loadManagers)

onMounted(async () => {
  try {
    await store.loadConfig()
    const restored = store.restore()
    const first = store.config?.products?.[0]
    if (!restored && first) store.setProduct(first.key)
    await store.refreshPreview()
    await loadManagers()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'The live calculator could not load. Refresh to try again.')
  }
})

function chooseManager(next: RecommendedPrintManager | null) {
  manager.value = next
}

async function submit() {
  error.value = ''
  if (!store.spec) { error.value = 'Choose a product to price first.'; return }
  if (Number(store.spec.quantity) < 1) { error.value = 'Enter how many pieces you need.'; return }
  if (!delivery.value.trim()) { error.value = 'Tell us where to deliver.'; return }

  busy.value = true
  try {
    if (manager.value) {
      store.rememberManagerSelection({ publicId: '', id: manager.value.id, name: manager.value.display_name })
    }
    let artworkRef: { token: string; filename: string } | null = null
    if (artwork.value) {
      const uploaded = await store.uploadGuestArtwork(artwork.value)
      artworkRef = { token: uploaded.artwork_token, filename: uploaded.filename }
    }
    // TODO: the intake payload has no delivery-address field yet. The buyer
    // confirms delivery with their manager after the quote until it exists.
    const result = await store.requestQuote(store.spec, store.preview, artworkRef)
    const first = Array.isArray(result.quoteRequests) ? result.quoteRequests[0] ?? null : null
    created.value = {
      code: first?.code || first?.request_reference || 'Quote requested',
      id: first?.id ?? null,
      manager: manager.value?.display_name || first?.assigned_manager?.display_name || 'Your manager',
    }
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'We could not send your quote request. Try again.')
  } finally {
    busy.value = false
  }
}

function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  if (file && file.size > 50 * 1024 * 1024) {
    error.value = 'File must be 50 MB or less.'
    artwork.value = null
    input.value = ''
    return
  }
  error.value = ''
  artwork.value = file
}
</script>

<template>
  <div>
    <DesignSectionLabel>Buyer desk</DesignSectionLabel>
    <h1 class="mt-1 text-3xl font-bold tracking-tight md:text-4xl">Get an instant price</h1>

    <DesignCard v-if="created" class="mt-6 p-8 text-center">
      <p class="flex items-center justify-center gap-2 text-xl font-bold"><Check class="h-6 w-6 text-delivered" aria-hidden="true" /> Quote requested.</p>
      <p class="mt-2 text-ink-2">{{ created.manager }} will send one clear price for your review.</p>
      <p class="mt-1 text-sm font-bold tabular-nums">{{ created.code }}</p>
      <div class="mt-5 flex flex-wrap justify-center gap-3">
        <DesignButton v-if="created.id" :href="`/app/buyer/orders/${created.id}?type=request`" tone="primary">Open this quote</DesignButton>
        <DesignButton href="/app/buyer" tone="ghost">Back to orders</DesignButton>
      </div>
    </DesignCard>

    <template v-else>
      <DesignCard crop class="mt-6 p-6">
        <div v-if="!store.config?.products?.length" class="rounded-xl border border-dashed border-line-strong bg-card/60 p-5 text-sm text-ink-2">
          The live calculator is loading its product list. If this stays empty, refresh to try again.
        </div>
        <template v-else>
          <CalculatorFields />
          <div class="mt-6"><PricePanel /></div>
          <div class="mt-6"><SpeedOptions /></div>
        </template>
      </DesignCard>

      <div class="mt-8">
        <DesignSectionLabel>Choose your manager</DesignSectionLabel>
        <p class="mt-1 text-sm text-ink-2">Your managers rank first. Pick one, or let Printy assign a verified manager.</p>
        <div class="mt-4 grid gap-3 md:grid-cols-3">
          <button
            type="button"
            class="rounded-2xl border p-4 text-left transition-colors"
            :class="manager === null ? 'border-role bg-role-soft' : 'border-line bg-card hover:bg-paper-2'"
            @click="chooseManager(null)"
          >
            <p class="font-bold">Let Printy assign</p>
            <p class="mt-1 text-sm text-ink-2">We pick an available verified manager for this job.</p>
          </button>
          <button
            v-for="row in intake.managers"
            :key="row.id"
            type="button"
            class="rounded-2xl border p-4 text-left transition-colors"
            :class="manager?.id === row.id ? 'border-role bg-role-soft' : 'border-line bg-card hover:bg-paper-2'"
            @click="chooseManager(row)"
          >
            <p class="flex items-center gap-1.5 font-bold">
              {{ row.display_name }}
              <BadgeCheck v-if="row.is_verified" class="h-4 w-4 text-delivered" aria-hidden="true" />
            </p>
            <p class="mt-1 text-sm text-ink-2">{{ row.brand_name || row.recommendation_reason }}</p>
            <p v-if="row.is_client_manager" class="mt-2 text-xs font-bold uppercase tracking-wider text-role">Your manager</p>
          </button>
        </div>
        <p v-if="intake.loading" class="mt-3 text-sm text-ink-2">Loading managers…</p>
        <p v-else-if="!intake.managers.length" class="mt-3 text-sm text-ink-2">No recommended manager is available for this job yet. Printy will assign one when you submit.</p>
      </div>

      <DesignCard class="mt-8 p-6">
        <DesignSectionLabel>Artwork (optional)</DesignSectionLabel>
        <label class="mt-3 flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-line-strong bg-paper-2/50 p-8 text-center">
          <Upload class="h-5 w-5 text-ink-3" aria-hidden="true" />
          <span class="font-bold">{{ artwork ? artwork.name : 'Choose an artwork file' }}</span>
          <span class="text-xs text-ink-2">PDF, AI, PNG, JPG, up to 50 MB</span>
          <input type="file" accept=".pdf,.ai,.png,.jpg,.jpeg" class="max-w-full text-sm" @change="onFile">
        </label>
        <label class="mt-4 flex items-center gap-2 text-sm">
          <input v-model="withManager" type="checkbox">
          My manager already has the artwork
        </label>
        <p class="mt-1 text-xs text-ink-2">You can also add it after your manager sends the quote.</p>
      </DesignCard>

      <DesignCard class="mt-8 p-6">
        <DesignSectionLabel>Delivery</DesignSectionLabel>
        <div class="mt-3">
          <AuthField label="Deliver to" helper="Area, street or landmark, phone for the rider">
            <input v-model="delivery" :class="authInputClass" placeholder="Westlands, near Sarit Centre">
          </AuthField>
        </div>
      </DesignCard>

      <div v-if="error" class="mt-5"><DesignAlert kind="error">{{ error }}</DesignAlert></div>

      <div class="mt-6">
        <DesignButton tone="primary" size="lg" class="w-full sm:w-auto" :disabled="!canSubmit" @click="submit">
          {{ busy ? 'Sending…' : 'Request quote' }}
        </DesignButton>
      </div>
    </template>
  </div>
</template>
