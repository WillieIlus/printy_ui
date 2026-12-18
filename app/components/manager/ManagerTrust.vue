<script setup lang="ts">
import { computed } from 'vue'
import { MANAGER_ESCROW_REASSURANCE, MANAGER_TRUST_MAX_EXTRAS } from '~/shared/manager-trust'
import type { ManagerTrustFields, ManagerTrustSignal } from '~/shared/types'

const props = withDefaults(defineProps<{
  manager?: ManagerTrustFields | null
  escrowProtected?: boolean
  // Direct-field aliases for standalone use outside a manager object.
  signal?: ManagerTrustSignal | null
  verificationDetail?: string | null
  extras?: string[] | null
  escrowHeld?: boolean
}>(), {
  manager: null,
  escrowProtected: true,
  signal: null,
  verificationDetail: null,
  extras: null,
  escrowHeld: false,
})

const source = computed(() => {
  if (props.manager) return props.manager
  return {
    trust_signal: props.signal,
    verification_detail: props.verificationDetail,
    trust_extras: props.extras,
  }
})

const signalType = computed(() => String(source.value.trust_signal?.type || '').trim().toLowerCase())
const signalText = computed(() => String(source.value.trust_signal?.text || '').trim())
const isNew = computed(() => Boolean(signalText.value) && signalType.value === 'new')

const signalClass = computed(() => {
  if (isNew.value) return 'font-medium text-ink-2'
  if (signalType.value === 'on_time' || signalType.value === 'jobs') return 'font-semibold text-ink'
  return 'font-medium text-ink-2'
})

const detailText = computed(() => (isNew.value ? String(source.value.verification_detail || '').trim() : ''))
const extraLine = computed(() => (Array.isArray(source.value.trust_extras) ? source.value.trust_extras : [])
  .map(value => String(value || '').trim())
  .filter(Boolean)
  .slice(0, MANAGER_TRUST_MAX_EXTRAS)
  .join(' · '))
const showEscrow = computed(() => {
  if (!isNew.value) return false
  if (props.manager) return props.escrowProtected
  return props.escrowHeld || props.escrowProtected
})
const hasContent = computed(() => Boolean(signalText.value || detailText.value || extraLine.value || showEscrow.value))
</script>

<template>
  <span v-if="hasContent" class="block min-w-0" data-testid="manager-trust">
    <span
      v-if="signalText"
      class="block truncate text-xs leading-5"
      :class="signalClass"
      :data-trust-type="signalType"
      :title="signalText"
      data-testid="manager-trust-signal"
    >{{ signalText }}</span>
    <span
      v-if="detailText"
      class="block truncate text-[11px] leading-4 text-ink-2"
      :title="detailText"
      data-testid="manager-verification-detail"
    >{{ detailText }}</span>
    <span
      v-if="extraLine"
      class="block truncate text-[11px] leading-4 text-ink-2"
      :title="extraLine"
      data-testid="manager-trust-extras"
    >{{ extraLine }}</span>
    <span
      v-if="showEscrow"
      class="block truncate text-[11px] leading-4 text-ink-2"
      :title="MANAGER_ESCROW_REASSURANCE"
      data-testid="manager-trust-reassurance"
    >{{ MANAGER_ESCROW_REASSURANCE }}</span>
  </span>
</template>
