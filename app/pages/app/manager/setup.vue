<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import DesignCard from '~/components/design/Card.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import DesignStatusPill from '~/components/design/StatusPill.vue'
import AuthField from '~/components/auth/Field.vue'
import { authInputClass } from '~/utils/design/auth'
import { useApi } from '~/composables/useApi'
import { getApiErrorMessage } from '~/shared/api'
import { API } from '~/shared/api-paths'
import { useManagerStore } from '~/stores/manager'
import { formatKSh } from '~/utils/money'
import { parseOptionalNumber, safeTrim } from '~/shared/text'

definePageMeta({ layout: 'manager', middleware: 'proto-role' })
useHead({ title: 'Setup' })

interface ManagerProfile {
  displayName?: string
  businessName?: string | null
  bio?: string | null
  areas?: string[]
  specialties?: string[]
  turnaroundHours?: number | null
  acceptsNewJobs?: boolean
  verificationStatus?: string
  availability?: string
  publicOptIn?: boolean
  isPublic?: boolean
  speciality?: string
  [key: string]: unknown
}

interface ManagerBundle {
  profile?: ManagerProfile
  photos?: unknown[]
  progress?: Record<string, unknown>
  publicView?: Record<string, unknown>
}

const { api } = useApi()
const route = useRoute()
const manager = useManagerStore()

const bundle = ref<ManagerBundle | null>(null)
const loading = ref(true)
const saving = ref(false)
const error = ref('')
const saved = ref('')
const marginPct = ref('75')

const displayName = ref('')
const businessName = ref('')
const bio = ref('')
const areas = ref('')
const specialties = ref('')
// <input type="number" v-model> writes a Number here once the user types.
const turnaroundHours = ref<string | number>('')
const acceptsNewJobs = ref(true)
const publicOptIn = ref(false)
const isPublic = ref(false)

const profile = computed(() => bundle.value?.profile ?? null)
const verification = computed(() => String(profile.value?.verificationStatus || '').toLowerCase())
const verified = computed(() => verification.value === 'verified' || verification.value === 'approved')

function hydrate(data: ManagerBundle) {
  bundle.value = data
  const row = data.profile ?? {}
  displayName.value = String(row.displayName || '')
  businessName.value = String(row.businessName || '')
  bio.value = String(row.bio || '')
  areas.value = Array.isArray(row.areas) ? row.areas.join(', ') : ''
  specialties.value = Array.isArray(row.specialties) ? row.specialties.join(', ') : ''
  turnaroundHours.value = row.turnaroundHours != null ? String(row.turnaroundHours) : ''
  acceptsNewJobs.value = row.acceptsNewJobs !== false
  publicOptIn.value = row.publicOptIn === true
  isPublic.value = row.isPublic === true
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const [data] = await Promise.all([
      api<ManagerBundle>(API.profile.managerProfile),
      manager.fetchProfile(),
      manager.fetchMarketRates(),
    ])
    hydrate(data)
    marginPct.value = String(manager.markupPercent)
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Your manager setup could not load right now.')
  } finally {
    loading.value = false
  }
}

function splitList(value: string): string[] {
  return safeTrim(value).split(',').map(item => item.trim()).filter(Boolean)
}

async function saveProfile() {
  if (!safeTrim(displayName.value)) { error.value = 'Enter a display name.'; return }
  saving.value = true
  error.value = ''
  saved.value = ''
  try {
    const patch: Record<string, unknown> = {
      displayName: safeTrim(displayName.value),
      businessName: safeTrim(businessName.value),
      bio: safeTrim(bio.value),
      areas: splitList(areas.value),
      specialties: splitList(specialties.value),
      acceptsNewJobs: acceptsNewJobs.value,
      publicOptIn: publicOptIn.value,
      turnaroundHours: parseOptionalNumber(turnaroundHours.value),
    }
    const updated = await api<ManagerBundle>(API.profile.managerProfile, { method: 'PATCH', body: patch })
    hydrate(updated)
    saved.value = 'Manager setup saved.'
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'We could not save your manager setup.')
  } finally {
    saving.value = false
  }
}

async function saveMargin() {
  saving.value = true
  error.value = ''
  saved.value = ''
  try {
    const result = await manager.saveDefaultMarkup(Number(marginPct.value))
    if (!result) {
      error.value = manager.error
      return
    }
    marginPct.value = String(manager.markupPercent)
    saved.value = 'Default earnings saved.'
  } finally {
    saving.value = false
  }
}

function rateLabel(value: string | null | undefined): string {
  return value ? formatKSh(value) : '—'
}

onMounted(load)
</script>

<template>
  <div>
    <DesignSectionLabel>Manager desk</DesignSectionLabel>
    <h1 class="mt-1 text-3xl font-bold tracking-tight md:text-4xl">Setup</h1>

    <div v-if="loading" class="mt-6 h-48 animate-pulse rounded-3xl border border-line bg-card" />

    <div v-else class="mt-6 flex flex-col gap-4">
      <DesignAlert v-if="error" kind="error">{{ error }}</DesignAlert>
      <DesignAlert v-if="saved" kind="success">{{ saved }}</DesignAlert>

      <details open class="rounded-2xl border border-line bg-card">
        <summary class="cursor-pointer px-5 py-4 font-bold">Profile</summary>
        <div class="border-t border-line px-5 py-4">
          <div class="flex items-center gap-4">
            <span class="flex h-16 w-16 items-center justify-center rounded-full bg-role-soft text-lg font-bold text-role-deep">
              {{ (displayName || 'MP').split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase() }}
            </span>
            <span class="text-sm text-ink-2">Manager profile</span>
          </div>
          <div class="mt-4 grid gap-4 sm:grid-cols-2">
            <AuthField label="Display name"><input v-model="displayName" :class="authInputClass"></AuthField>
            <AuthField label="Business name"><input v-model="businessName" :class="authInputClass"></AuthField>
            <AuthField label="Short bio"><input v-model="bio" :class="authInputClass"></AuthField>
            <AuthField label="Areas served" helper="Comma separated"><input v-model="areas" :class="authInputClass"></AuthField>
            <AuthField label="Specialties" helper="Comma separated"><input v-model="specialties" :class="authInputClass"></AuthField>
            <AuthField label="Turnaround (hours)"><input v-model="turnaroundHours" type="number" min="1" :class="authInputClass"></AuthField>
          </div>
          <label class="mt-4 flex items-center gap-2 text-sm">
            <input v-model="acceptsNewJobs" type="checkbox">
            I'm taking new jobs
          </label>
          <label class="mt-3 flex items-start gap-2 text-sm">
            <input v-model="publicOptIn" type="checkbox" class="mt-1">
            <span>
              Show me to buyers on Printy
              <span class="mt-0.5 block text-xs text-ink-2">Your profile appears in the public manager list only after Printy verifies you.</span>
            </span>
          </label>
          <p v-if="publicOptIn && !verified" class="mt-2 text-xs text-amber-deep">You're opted in. Printy still has to verify your account before buyers can see you.</p>
          <p v-else-if="isPublic" class="mt-2 text-xs text-brand-deep">Your public manager card is live.</p>
          <div class="mt-4"><DesignButton tone="primary" size="sm" :disabled="saving" @click="saveProfile">{{ saving ? 'Saving…' : 'Save' }}</DesignButton></div>
        </div>
      </details>

      <details id="default-earnings" class="scroll-mt-24 rounded-2xl border border-line bg-card" :open="route.hash === '#default-earnings' || undefined">
        <summary class="cursor-pointer px-5 py-4 font-bold">Default earnings</summary>
        <div class="border-t border-line px-5 py-4">
          <div class="flex flex-wrap items-center gap-3">
            <input v-model="marginPct" type="range" :min="manager.profile?.markup_min_pct" :max="manager.profile?.markup_max_pct" step="0.01" aria-label="Default earnings" class="w-56">
            <span class="font-bold tabular-nums">{{ marginPct }}%</span>
          </div>
          <p class="mt-2 text-sm">Applied to the printer’s price. Your quote preview shows the final amount.</p>
          <p class="text-xs text-ink-2">You can change it on each quote.</p>
          <div class="mt-3"><DesignButton tone="primary" size="sm" :disabled="saving" @click="saveMargin">Save earnings</DesignButton></div>
        </div>
      </details>

      <details class="rounded-2xl border border-line bg-card">
        <summary class="cursor-pointer px-5 py-4 font-bold">Verification</summary>
        <div class="border-t border-line px-5 py-4">
          <DesignStatusPill :kind="verified ? 'delivered' : 'amber'" :icon="verified ? 'check' : 'clock'">
            {{ verified ? 'Verified' : (profile?.verificationStatus || 'Pending') }}
          </DesignStatusPill>
          <p class="mt-3 text-sm text-ink-2">Printy verifies every manager by hand. Verification status is set by our team.</p>
        </div>
      </details>

      <details class="rounded-2xl border border-line bg-card">
        <summary class="cursor-pointer px-5 py-4 font-bold">Payout details</summary>
        <div class="border-t border-line px-5 py-4 text-sm text-ink-2">
          <!-- TODO: payout phone/account fields are not part of the manager profile bundle yet. -->
          <p>Payout details are managed securely by Printy. Contact support to change the M-Pesa number that receives your earnings.</p>
        </div>
      </details>

      <details class="rounded-2xl border border-line bg-card">
        <summary class="cursor-pointer px-5 py-4 font-bold">Pricing guidance</summary>
        <div class="border-t border-line px-5 py-4">
          <div v-if="manager.marketRates.length" class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead><tr class="text-left text-ink-2"><th class="py-2">Product</th><th>Market printer's cost</th><th>Suggested earnings</th></tr></thead>
              <tbody>
                <tr v-for="(rate, index) in manager.marketRates" :key="index" class="border-t border-line">
                  <td class="py-2">{{ rate.product_label || rate.product_type || 'Print job' }}</td>
                  <td class="tabular-nums">{{ rateLabel(rate.market_median_production_cost) }}</td>
                  <td class="tabular-nums">{{ rate.suggested_markup_percent ? `${rate.suggested_markup_percent}%` : '—' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else class="text-sm text-ink-2">Market guidance is not available yet. It appears when Printy has enough live rates for your products.</p>
        </div>
      </details>
    </div>
  </div>
</template>
