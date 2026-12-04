<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { BadgeCheck } from 'lucide-vue-next'
import { API } from '~/shared/api-paths'
import { buildPublicPreviewPayload } from '~/shared/calculator-spec'
import { useApi } from '~/composables/useApi'
import { useAuthStore } from '~/stores/auth'
import { useCalculatorStore } from '~/stores/calculator'
import type { PublicRecommendedManager, PublicRecommendedManagersResponse } from '~/shared/types'
import { safeTrim } from '~/shared/text'

const props = defineProps<{ speedId: string }>()
const emit = defineEmits<{ lock: [manager: { publicId: string; name: string; firstName: string }] }>()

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

/** display_name can be null from the API; never call string methods on it directly. */
function nameOf(manager: PublicRecommendedManager): string {
  return safeTrim(manager.display_name) || 'Verified manager'
}

function initials(name: unknown) {
  const parts = safeTrim(name).split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  const first = parts[0] ?? ''
  const last = parts[parts.length - 1] ?? first
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase()
}

function priceFor(row: PublicRecommendedManager) {
  return row.price?.total ? `${row.price.currency ?? 'KES'} ${Number(row.price.total).toLocaleString('en-KE')}` : 'Price with quote'
}

function readyFor(row: PublicRecommendedManager) {
  if (row.ready_label) return `Ready by ${row.ready_label}`
  const hours = tier.value?.turnaround_hours
  return typeof hours === 'number' && hours > 0 ? `Ready in about ${hours}h` : 'Timing confirmed with quote'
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
      <div v-for="i in 3" :key="i" class="h-44 animate-pulse rounded-2xl border border-line bg-card" />
    </div>
    <p v-else-if="error" class="rounded-xl border border-red/30 bg-red-soft px-4 py-3 text-sm text-red">{{ error }}</p>
    <p v-else-if="!managers.length" class="rounded-xl border border-line bg-card px-4 py-3 text-sm text-ink-2">
      No verified manager is available for this job right now.
    </p>
    <div v-else class="grid gap-4 md:grid-cols-3">
      <div
        v-for="manager in [big, ...others].filter(Boolean) as PublicRecommendedManager[]"
        :key="manager.public_id"
        class="rounded-2xl border bg-card p-5 shadow-card"
        :class="manager.public_id === big?.public_id ? 'border-role ring-2 ring-role/20' : 'border-line'"
      >
        <div class="flex items-center gap-3">
          <span class="flex h-12 w-12 items-center justify-center rounded-full bg-role-soft text-sm font-bold text-role-deep">{{ initials(nameOf(manager)) }}</span>
          <div class="min-w-0">
            <p class="truncate font-bold">{{ nameOf(manager) }}</p>
            <p class="flex items-center gap-1 text-xs font-semibold text-delivered">
              <BadgeCheck class="h-3.5 w-3.5" aria-hidden="true" /> {{ manager.verified ? 'Verified' : 'Verification pending' }}
            </p>
          </div>
          <span v-if="manager.public_id === big?.public_id" class="ml-auto rounded-full bg-role px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white">Recommended</span>
        </div>
        <p class="mt-3 text-sm text-ink-2">{{ manager.availability?.label }}</p>
        <p class="mt-1 text-sm">{{ readyFor(manager) }}</p>
        <p class="mt-2 text-2xl font-bold tabular-nums">{{ priceFor(manager) }}</p>
        <p class="text-xs text-ink-2">for this job</p>
        <div class="mt-4">
          <button type="button" class="h-9 w-full rounded-[var(--radius-btn)] bg-role px-4 text-[13px] font-semibold text-white transition-colors hover:bg-role-deep" @click="emit('lock', { publicId: manager.public_id, name: nameOf(manager), firstName: nameOf(manager).split(' ')[0] || nameOf(manager) })">
            Sign in to lock this manager
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
