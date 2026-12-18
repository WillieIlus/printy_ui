<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { API } from '~/shared/api-paths'
import { buildPublicPreviewPayload } from '~/shared/calculator-spec'
import { useApi } from '~/composables/useApi'
import { useAuthStore } from '~/stores/auth'
import { useCalculatorStore } from '~/stores/calculator'
import ManagerCard from '~/components/manager/ManagerCard.vue'
import type { PublicRecommendedManager, PublicRecommendedManagersResponse } from '~/shared/types'
import { safeTrim } from '~/shared/text'

const props = defineProps<{ speedId: string }>()
const emit = defineEmits<{
  lock: [manager: { publicId: string; name: string; firstName: string }]
  /** Switch the calculator to a speed that does have managers. */
  speed: [key: string]
}>()

const store = useCalculatorStore()
const auth = useAuthStore()
const { api } = useApi()
const data = ref<PublicRecommendedManagersResponse | null>(null)
const loading = ref(false)
const error = ref('')
let requestId = 0

const payload = computed(() => buildPublicPreviewPayload(store.spec))
const tier = computed(() => data.value?.tiers?.[props.speedId] ?? null)
const managers = computed(() => tier.value?.managers ?? [])
const big = computed(() => managers.value.find(row => row.recommended) ?? managers.value[0] ?? null)
const others = computed(() => managers.value.filter(row => row.public_id !== big.value?.public_id))

/** QA BUG-032: a signed-in buyer is not asked to sign in. */
function lockLabelFor(manager: PublicRecommendedManager): string {
  return auth.isAuthenticated ? 'Choose this manager' : `Choose ${nameOf(manager)} as your manager`
}

/**
 * Empty state (no manager qualifies): say why and what to do next instead of
 * leaving a blank area. Another speed with managers is offered first.
 */
const otherSpeeds = computed(() => {
  const tiers = data.value?.tiers ?? {}
  return Object.entries(tiers)
    .filter(([key, row]) => key !== props.speedId && (row?.managers?.length ?? 0) > 0)
    .map(([key, row]) => ({ key, label: String(row?.label || key).replace(/\s*\+.*$/, ''), count: row?.managers?.length ?? 0 }))
})
const speedLabel = computed(() => String(tier.value?.label || props.speedId).replace(/\s*\+.*$/, ''))
const quoteHref = computed(() => (auth.isAuthenticated ? '/app/buyer/new' : '/sign-up?role=buyer'))

/** display_name can be null from the API; never call string methods on it directly. */
function nameOf(manager: PublicRecommendedManager): string {
  const full = safeTrim(manager.display_name)
  if (!full) return 'Verified manager'
  const parts = full.split(/\s+/).filter(Boolean)
  if (parts.length < 2) return full
  // Public manager cards use a short name so two managers with similar full
  // names are still distinguishable to the buyer.
  return `${parts[0]} ${parts[parts.length - 1]!.charAt(0).toUpperCase()}.`
}

function choose(manager: PublicRecommendedManager) {
  const name = nameOf(manager)
  emit('lock', {
    publicId: manager.public_id,
    name,
    firstName: name.split(' ')[0] || name,
  })
}

async function load() {
  if (!payload.value) {
    data.value = null
    return
  }
  const current = ++requestId
  loading.value = true
  error.value = ''
  try {
    const response = await api<PublicRecommendedManagersResponse>(API.managers.recommended, {
      method: 'POST',
      ...(auth.isAuthenticated ? {} : { auth: false }),
      body: payload.value,
    })
    if (current !== requestId) return
    data.value = response
  } catch {
    if (current !== requestId) return
    data.value = null
    error.value = 'Live manager recommendations are unavailable right now.'
  } finally {
    if (current === requestId) loading.value = false
  }
}

watch([payload, () => props.speedId], load, { deep: true, immediate: true })
</script>

<template>
  <div>
    <div v-if="loading && !managers.length" class="grid gap-4 md:grid-cols-3">
      <div v-for="i in 3" :key="i" class="h-[20.25rem] animate-pulse rounded-2xl border border-line bg-card" />
    </div>
    <div v-else-if="error" class="rounded-2xl border border-red/30 bg-red-soft p-5 text-sm text-red" data-testid="managers-error">
      <p class="font-semibold">{{ error }}</p>
      <button type="button" class="mt-3 rounded-full border border-red/40 px-4 py-1.5 text-xs font-bold" @click="load">Try again</button>
    </div>
    <div v-else-if="!managers.length" class="rounded-2xl border border-dashed border-line-strong bg-card p-6" data-testid="managers-empty">
      <template v-if="!payload">
        <p class="font-bold">Pick a product above to see the verified managers for it.</p>
      </template>
      <template v-else>
        <p class="text-lg font-bold tracking-tight">
          {{ otherSpeeds.length ? `No verified manager offers ${speedLabel} for this job yet.` : 'No verified manager can take this exact job yet.' }}
        </p>
        <p class="mt-1 text-sm text-ink-2">
          <template v-if="otherSpeeds.length">{{ otherSpeeds[0]!.count }} {{ otherSpeeds[0]!.count === 1 ? 'manager offers' : 'managers offer' }} {{ otherSpeeds[0]!.label }}.</template>
          <template v-else>You can still request a quote: a verified manager prices it and you only pay once you accept.</template>
        </p>
        <div class="mt-4 flex flex-wrap gap-2">
          <button
            v-for="option in otherSpeeds"
            :key="option.key"
            type="button"
            class="rounded-full bg-role px-4 py-2 text-xs font-bold text-white"
            :data-testid="`managers-try-${option.key}`"
            @click="emit('speed', option.key)"
          >See {{ option.label }} managers</button>
          <NuxtLink :to="quoteHref" class="rounded-full border border-line-strong px-4 py-2 text-xs font-bold" data-testid="managers-request-quote">Request a quote anyway</NuxtLink>
          <a href="#price" class="rounded-full px-4 py-2 text-xs font-bold text-ink-2 underline">Change the job</a>
        </div>
      </template>
    </div>
    <div v-else class="grid gap-4 md:grid-cols-3">
      <ManagerCard
        v-for="manager in [big, ...others].filter(Boolean) as PublicRecommendedManager[]"
        :key="manager.public_id"
        :manager="manager"
        :name-override="nameOf(manager)"
        :recommended="manager.public_id === big?.public_id"
        :choose-label="lockLabelFor(manager)"
        @choose="choose(manager)"
      />
    </div>
  </div>
</template>
